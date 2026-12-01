const { test, expect } = require("@playwright/test");
const { entrar, vigiarErros, DEV, ADMIN } = require("./apoio");

test("admin não vê Configuração e a tela fica restrita", async ({ page }) => {
  await entrar(page, ADMIN);
  await expect(page.locator(".menu-itens a:visible")).toHaveText([/Painel/, /Agenda/, /Consultas/, /Usuários/]);
  await page.goto("/configuracao.html");
  await expect(page.locator("#restrito")).toBeVisible();
  await expect(page.locator("#conteudo")).toBeHidden();
  expect((await page.request.get("/api/v1/configuracao")).status()).toBe(403);
});

test("desenvolvedor configura com senha e o segredo nunca aparece", async ({ page }) => {
  const erros = vigiarErros(page);
  await entrar(page, DEV);
  await expect(page.locator(".menu-itens a:visible")).toHaveText([/Painel/, /Agenda/, /Consultas/, /Usuários/, /Configuração/]);
  await page.click('.menu-itens a[title="Configuração"]');
  await expect(page.locator(".cfg-cartao[data-secao]")).toHaveCount(5);

  const braincube = page.locator('[data-secao="braincube"]');
  await braincube.locator('[data-campo="braincube"]').fill("filial-sul");
  await braincube.locator('[data-segredo="braincube_api_key"] button[data-acao="trocar"]').click();
  await braincube.locator('[data-novo="braincube_api_key"]').fill("chave-secreta-e2e-0000abcd");
  await braincube.locator('button[data-acao="salvar"]').click();

  // senha errada: fica no diálogo com o motivo, nada muda
  await page.fill("#confirmar-senha", "errada");
  await page.click('#form-confirmar button[type="submit"]');
  await expect(page.locator("#confirmar-erro")).toHaveText("senha incorreta");
  await expect(page).toHaveURL(/configuracao\.html$/);

  await page.fill("#confirmar-senha", DEV.senha);
  await page.click('#form-confirmar button[type="submit"]');
  await expect(page.locator("#dlg-confirmar")).toBeHidden();
  await expect(braincube.locator(".cfg-resultado")).toContainText("salvo");
  await expect(braincube.locator('[data-campo="braincube"]')).toHaveValue("filial-sul");
  await expect(braincube.locator('[data-segredo="braincube_api_key"]')).toContainText("termina em …abcd");
  await expect(page.locator("#auditoria li").first()).toContainText("braincube");

  // o valor do segredo não volta: nem na tela, nem na API
  expect(await page.content()).not.toContain("chave-secreta-e2e");
  const api = await (await page.request.get("/api/v1/configuracao")).json();
  expect(JSON.stringify(api)).not.toContain("chave-secreta-e2e");
  expect(erros).toEqual([]);
});

test("testar SMTP informa a falha sem salvar nada", async ({ page }) => {
  await entrar(page, DEV);
  await page.goto("/configuracao.html");
  const smtp = page.locator('[data-secao="smtp"]');
  await smtp.locator('[data-campo="host"]').fill("127.0.0.1");
  await smtp.locator('[data-campo="porta"]').fill("1");
  await smtp.locator('button[data-acao="testar"]').click();
  await expect(smtp.locator(".cfg-resultado")).toContainText("✕", { timeout: 20_000 });
  const api = await (await page.request.get("/api/v1/configuracao")).json();
  expect(api.parametros.smtp.host).not.toBe("127.0.0.1");
});

test("tela de usuários protege a conta do desenvolvedor", async ({ page }) => {
  await entrar(page, ADMIN);
  await page.goto("/usuarios.html");
  const linha = page.locator("#lista tr", { hasText: "dev" });
  await expect(linha).toContainText("desenvolvedor");
  await expect(linha).toContainText("gerenciado no servidor");
  await expect(linha.locator("button")).toHaveCount(0);
});

test("servidor e pastas: edita o settings.yaml e avisa o que precisa de reinício", async ({ page }) => {
  await entrar(page, DEV);
  await page.goto("/configuracao.html");
  const servidor = page.locator('[data-secao="servidor"]');
  await expect(servidor).toBeVisible();
  await expect(servidor.locator('[data-campo="api.porta"]')).not.toHaveValue("");
  await expect(servidor.locator(".cfg-reinicio").first()).toBeVisible();

  // valor que trancaria o acesso é recusado com o motivo
  await servidor.locator('[data-campo="consultas_dir"]').fill("/nao/existe");
  await servidor.locator('button[data-acao="salvar"]').click();
  await page.fill("#confirmar-senha", DEV.senha);
  await page.click('#form-confirmar button[type="submit"]');
  await expect(page.locator("#confirmar-erro")).toContainText("consultas_dir");
  await page.click("#confirmar-cancelar");

  // consultas em paralelo vale na hora; origens viram lista; sessão fica pendente
  await page.reload();
  await servidor.locator('[data-campo="max_workers"]').fill("3");
  await servidor.locator('[data-campo="api.sessao_horas"]').fill("8");
  await servidor.locator('[data-campo="api.origens_cors"]').fill("http://estacao:5500\nhttps://bi.exemplo");
  await servidor.locator('button[data-acao="salvar"]').click();
  await page.fill("#confirmar-senha", DEV.senha);
  await page.click('#form-confirmar button[type="submit"]');
  await expect(page.locator("#dlg-confirmar")).toBeHidden();
  await expect(page.locator("#aviso-reinicio")).toContainText("api.sessao_horas");
  await expect(page.locator("#aviso-reinicio")).not.toContainText("max_workers");

  const api = await (await page.request.get("/api/v1/configuracao")).json();
  expect(api.servidor.valores.max_workers).toBe(3);
  expect(api.servidor.valores["api.origens_cors"]).toEqual(["http://estacao:5500", "https://bi.exemplo"]);
});

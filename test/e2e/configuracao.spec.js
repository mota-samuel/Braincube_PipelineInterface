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
  await expect(page.locator(".cfg-cartao[data-secao]")).toHaveCount(7);  // Braincube, E-mail, Ambiente, Identificação, Acesso, Pastas e Servidor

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
  await expect(linha).toContainText("Desenvolvedor");
  await expect(linha).toContainText("gerenciado no servidor");
  await expect(linha.locator("button")).toHaveCount(0);
});

test("pastas e servidor: edita o settings.yaml e avisa o que precisa de reinício", async ({ page }) => {
  await entrar(page, DEV);
  await page.goto("/configuracao.html");
  const servidor = page.locator('[data-secao="servidor"]');
  const pastas = page.locator('[data-secao="pastas"]');
  await expect(servidor).toBeVisible();
  await expect(servidor.locator('[data-campo="api.porta"]')).not.toHaveValue("");
  await expect(servidor.locator(".cfg-reinicio").first()).toBeVisible();
  await expect(pastas.locator('[data-campo="saida_dir"]')).toBeVisible();
  await expect(pastas.locator('[data-campo="estado_dir"]')).toBeVisible();
  await expect(pastas.locator('[data-campo="saida_dir"]')).toHaveAttribute("placeholder", /^padrão: .*\/dados\/output$/);
  await expect(pastas.locator('[data-campo="api.porta"]')).toHaveCount(0);

  // valor que trancaria o acesso é recusado com o motivo
  await pastas.locator('[data-campo="consultas_dir"]').fill("/nao/existe");
  await pastas.locator('button[data-acao="salvar"]').click();
  await page.fill("#confirmar-senha", DEV.senha);
  await page.click('#form-confirmar button[type="submit"]');
  await expect(page.locator("#confirmar-erro")).toContainText("consultas_dir");
  await page.click("#confirmar-cancelar");

  // consultas em paralelo vale na hora; origens viram lista; sessão fica pendente
  await page.reload();
  await pastas.locator('[data-campo="max_workers"]').fill("3");
  await pastas.locator('button[data-acao="salvar"]').click();
  await page.fill("#confirmar-senha", DEV.senha);
  await page.click('#form-confirmar button[type="submit"]');
  await expect(page.locator("#dlg-confirmar")).toBeHidden();
  await expect(pastas.locator(".cfg-resultado")).toContainText("salvo");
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

test("Dev executa os testes e vê as falhas", async ({ page }) => {
  let estado = { situacao: "nunca" };
  let consultas = 0;
  await page.route(/\/api\/v1\/configuracao\/testes$/, (rota) => {
    if (rota.request().method() === "POST") {
      estado = { situacao: "executando", usuario: "dev", inicio: "2026-12-02T13:00:00" };
      return rota.fulfill({ status: 202, json: estado });
    }
    if (estado.situacao === "executando" && ++consultas >= 2) {
      estado = {
        situacao: "falhou", usuario: "dev", inicio: "2026-12-02T13:00:00", fim: "2026-12-02T13:01:40",
        total: 10, passaram: 7, falhas: 1, erros: 1, pulados: 1, duracao_s: 100,
        lista_falhas: [
          { teste: "test_quebra", arquivo: "test/test_x.py", tipo: "falha", mensagem: "AssertionError: valor errado", detalhe: "assert 'a' == 'b'" },
          { teste: "test_fixture", arquivo: "test/test_x.py", tipo: "erro", mensagem: "fixture 'y' not found", detalhe: "" },
        ],
      };
    }
    return rota.fulfill({ json: estado });
  });
  await entrar(page, DEV);
  await page.goto("/configuracao.html");
  await expect(page.locator("#testes-estado")).toContainText("Nenhuma execução");
  await page.click("#btn-testes");
  await expect(page.locator("#btn-testes")).toHaveText("Executando…");
  await expect(page.locator("#testes-estado")).toContainText("1 falha e 1 erro", { timeout: 10000 });
  await expect(page.locator("#testes-estado")).toContainText("7 de 10 passaram");
  await expect(page.locator(".testes-falha")).toHaveCount(2);
  await expect(page.locator(".testes-falha").first()).toContainText("valor errado");
  await expect(page.locator("#btn-testes")).toBeEnabled();
});

test("HTTPS: estado na seção Servidor e certificado inválido é recusado", async ({ page }) => {
  await entrar(page, DEV);
  await page.goto("/configuracao.html");
  const servidor = page.locator('[data-secao="servidor"]');
  await expect(servidor.locator(".cfg-https")).toHaveText("Sem certificado: o painel está em HTTP.");
  await expect(servidor.locator('[data-segredo="tls_senha"]')).toContainText("Senha do certificado HTTPS");
  await servidor.locator('[data-campo="api.tls_certificado"]').fill("C:/nao-existe/painel.pfx");
  await servidor.locator('button[data-acao="salvar"]').click();
  await page.fill("#confirmar-senha", DEV.senha);
  await page.click('#form-confirmar button[type="submit"]');
  await expect(page.locator("#confirmar-erro")).toContainText("certificado não encontrado: painel.pfx");
});


test("Acesso e senhas: senha inicial fraca é recusada e o Microsoft 365 sem dados avisa", async ({ page }) => {
  await entrar(page, DEV);
  await page.goto("/configuracao.html");
  const acesso = page.locator('[data-secao="acesso"]');
  await expect(acesso.locator('[data-campo="validade_senha_dias"]')).toHaveValue("90");
  await expect(acesso.locator('[data-segredo="senha_inicial"]')).toContainText("Senha inicial padrão");
  await acesso.locator('[data-segredo="senha_inicial"] button[data-acao="trocar"]').click();
  await acesso.locator('[data-novo="senha_inicial"]').fill("123456789");
  await acesso.locator('button[data-acao="salvar"]').click();
  await page.fill("#confirmar-senha", DEV.senha);
  await page.click('#form-confirmar button[type="submit"]');
  await expect(page.locator("#confirmar-erro")).toContainText("maiúscula");
  await page.click("#confirmar-cancelar");
  await acesso.locator("[data-email-teste]").fill("ana@exemplo.com");
  await acesso.locator('button[data-acao="testar"]').click();
  await expect(acesso.locator(".cfg-resultado")).toContainText("não configurado");
});

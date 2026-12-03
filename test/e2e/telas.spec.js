const { test, expect } = require("@playwright/test");
const { entrar, vigiarErros } = require("./apoio");

test.beforeEach(async ({ page }) => entrar(page));

test("painel carrega sem erros", async ({ page }) => {
  const erros = vigiarErros(page);
  await page.goto("/index.html");
  await expect(page.locator(".indicador")).toHaveCount(5);
  await expect(page.locator("#status-conexao")).toHaveText("Scheduler ativo");
  expect(erros).toEqual([]);
});

test("agenda lista os jobs do schedule.yaml", async ({ page }) => {
  const erros = vigiarErros(page);
  const jobs = (await (await page.request.get("/api/v1/jobs")).json()).jobs;
  await page.goto("/agenda.html");
  await expect(page.locator("#corpo-jobs tr")).toHaveCount(jobs.length);
  await expect(page.locator("#corpo-jobs")).toContainText(jobs[0].name);
  expect(erros).toEqual([]);
});

test("usuários lista admin e leitor", async ({ page }) => {
  const erros = vigiarErros(page);
  await page.goto("/usuarios.html");
  await expect(page.locator("#lista")).toContainText("admin");
  await expect(page.locator("#lista")).toContainText("leitor");
  expect(erros).toEqual([]);
});

test("ícones e cache dos arquivos do front", async ({ request }) => {
  const svg = await request.get("/img/icone.svg");
  expect(svg.headers()["content-type"]).toBe("image/svg+xml");
  const js = await request.get("/js/telas/consultas/main.js");
  expect(js.headers()["cache-control"]).toBe("no-cache");
  expect((await request.get("/favicon.ico")).headers()["content-type"]).toBe("image/x-icon");
});

test("agenda e consultas mostram descrição, não caminhos do servidor", async ({ page }) => {
  await page.goto("/agenda.html");
  await expect(page.locator(".topo-pagina .fraco")).toHaveText("jobs, horários e execução manual");
  await page.goto("/consultas.html");
  await expect(page.locator(".topo-pagina .fraco")).toHaveText("extrações do Braincube, etapas e publicação");
  await expect(page.locator("#lista-publicadas button").first()).toBeVisible();
  expect(await page.locator("main").innerText()).not.toMatch(/config[\\/]queries|schedule\.yaml/);
});

test("admin cadastra por e-mail e a pessoa troca a senha no primeiro acesso", async ({ page, browser }) => {
  // Usuário próprio do teste: o servidor é compartilhado com os outros testes.
  await page.goto("/usuarios.html");
  await page.fill('#forma input[name="email"]', "Temp.Orario@exemplo.com");
  await expect(page.locator("#login-previsto")).toHaveText("login: temp.orario");
  await page.click('#forma button[type="submit"]');
  await expect(page.locator("#aviso")).toContainText("Login: temp.orario");
  const linha = page.locator("#lista tr", { hasText: "temp.orario" });
  await expect(linha).toContainText("temp.orario@exemplo.com");
  await expect(linha).toContainText("troca pendente");

  // primeiro acesso: o login leva à troca de senha e o resto fica bloqueado
  const ctx = await browser.newContext();
  const nova = await ctx.newPage();
  await nova.goto("/login.html");
  await nova.fill('input[name="usuario"]', "temp.orario");
  await nova.fill('input[name="senha"]', "Inicial@2026");
  await nova.click("#botao");
  await expect(nova).toHaveURL(/senha\.html$/);
  await expect(nova.locator("#motivo")).toContainText("Primeiro acesso");
  await expect(nova.locator("#voltar")).toBeHidden();
  await nova.goto("/index.html");
  await expect(nova).toHaveURL(/senha\.html$/);

  await nova.fill('input[name="atual"]', "Inicial@2026");
  await nova.fill('input[name="nova"]', "fraca");
  await expect(nova.locator('#regras li[data-regra="maiuscula"]')).not.toHaveClass(/ok/);
  await nova.fill('input[name="nova"]', "Nova@2026x");
  await nova.fill('input[name="confirma"]', "Nova@2026x");
  await expect(nova.locator("#regras li.ok")).toHaveCount(6);
  await nova.click("#botao");
  await expect(nova).toHaveURL(/login\.html$/, { timeout: 5000 });
  await nova.fill('input[name="usuario"]', "temp.orario");
  await nova.fill('input[name="senha"]', "Nova@2026x");
  await nova.click("#botao");
  await expect(nova).toHaveURL(/index\.html$/);
  await ctx.close();

  // o admin redefine: a senha volta para a inicial e a troca é obrigatória de novo
  page.once("dialog", (d) => d.accept(""));
  await page.reload();
  await page.locator('#lista button[data-acao="senha"][data-usuario="temp.orario"]').click();
  await expect(page.locator("#aviso")).toContainText("redefinida");
  await expect(page.locator("#lista tr", { hasText: "temp.orario" })).toContainText("troca pendente");
  page.once("dialog", (d) => d.accept());
  await page.locator('#lista button[data-acao="remover"][data-usuario="temp.orario"]').click();
});

test("conta antiga ganha e-mail sem mudar o login", async ({ page }) => {
  await page.goto("/usuarios.html");
  page.once("dialog", (d) => d.accept("leitor.teste@exemplo.com"));
  await page.locator('#lista button[data-acao="email"][data-usuario="leitor"]').click();
  await expect(page.locator("#lista tr", { hasText: "leitor" }).first()).toContainText("leitor.teste@exemplo.com");
  page.once("dialog", (d) => d.accept("alguem@gmail.com"));
  await page.locator('#lista button[data-acao="email"][data-usuario="leitor"]').click();
  await expect(page.locator("#aviso")).toContainText("@exemplo.com");
  page.once("dialog", (d) => d.accept(""));
  await page.locator('#lista button[data-acao="email"][data-usuario="leitor"]').click();
  await expect(page.locator("#aviso")).toContainText("removido");
});

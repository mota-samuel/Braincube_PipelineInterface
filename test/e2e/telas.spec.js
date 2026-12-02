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

test("admin troca a senha de um usuário pela tela", async ({ page, browser }) => {
  // Usuário próprio do teste: o servidor é compartilhado com os outros testes.
  await page.request.post("/api/v1/usuarios", { data: { usuario: "temporario", senha: "senha-antiga-1", papel: "usuario" } });
  await page.goto("/usuarios.html");
  page.once("dialog", (d) => d.accept("senha-nova-123"));
  await page.locator('#lista button[data-acao="senha"][data-usuario="temporario"]').click();
  await expect(page.locator("#aviso")).toContainText("Senha de temporario alterada");

  const outra = await browser.newPage();
  const login = await outra.request.post("/api/v1/login", { data: { usuario: "temporario", senha: "senha-nova-123" } });
  expect(login.status()).toBe(200);
  await outra.close();
  await page.request.delete("/api/v1/usuarios/temporario");
});

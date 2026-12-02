const { test, expect } = require("@playwright/test");
const { ADMIN, LEITOR, OPERADOR, entrar, vigiarErros } = require("./apoio");

test("senha errada mostra o aviso e não entra", async ({ page }) => {
  await page.goto("/login.html");
  await page.fill("input[name=usuario]", ADMIN.usuario);
  await page.fill("input[name=senha]", "errada");
  await page.click("#botao");
  await expect(page.locator("#aviso")).toContainText(/inv[aá]lidos/);
  await expect(page).toHaveURL(/login\.html$/);
  await expect(page.locator("#botao")).toBeEnabled();
});

test("página protegida sem sessão volta para o login", async ({ page }) => {
  await page.goto("/index.html");
  await expect(page).toHaveURL(/login\.html$/);
});

test("admin entra, vê o menu completo com o ícone e sai", async ({ page }) => {
  const erros = vigiarErros(page);
  await entrar(page, ADMIN);
  const itens = page.locator(".menu-itens a:visible");
  await expect(itens).toHaveText([/Painel/, /Agenda/, /Consultas/, /Usuários/]);
  await expect(page.locator(".menu-marca img")).toHaveAttribute("src", "img/icone.svg");
  await page.click("#menu-sair");
  await expect(page).toHaveURL(/login\.html$/);
  await page.goto("/index.html");
  await expect(page).toHaveURL(/login\.html$/);
  expect(erros).toEqual([]);
});

test("nível User: Painel e Agenda, onde só roda consultas", async ({ page }) => {
  const erros = vigiarErros(page);
  await entrar(page, LEITOR);
  await expect(page.locator(".menu-itens a:visible")).toHaveText([/Painel/, /Agenda/]);
  await expect(page.locator("#menu-usuario")).toHaveText("leitor (User)");
  expect((await page.request.get("/api/v1/queries")).status()).toBe(403);

  await page.goto("/agenda.html");
  await expect(page.locator("#corpo-jobs tr").first()).toBeVisible();
  await expect(page.locator("#btn-novo")).toBeHidden();
  await expect(page.locator('#corpo-jobs [data-acao="executar"]').first()).toBeVisible();
  await expect(page.locator('#corpo-jobs [data-acao="editar"]')).toHaveCount(0);
  await expect(page.locator('#corpo-jobs [data-acao="excluir"]')).toHaveCount(0);
  await page.locator('#corpo-jobs [data-acao="executar"]').first().click();
  await expect(page.locator("#dlg-executar")).toBeVisible();
  await page.click("#btn-exec-cancelar");

  await page.goto("/consultas.html");
  await expect(page.locator(".acesso-negado")).toContainText("Seu nível (User) não tem acesso");
  expect(erros).toEqual([]);
});

test("nível Operador: Agenda e Consultas completas, sem Usuários", async ({ page }) => {
  await entrar(page, OPERADOR);
  await expect(page.locator(".menu-itens a:visible")).toHaveText([/Painel/, /Agenda/, /Consultas/]);
  await page.goto("/agenda.html");
  await expect(page.locator("#btn-novo")).toBeVisible();
  await expect(page.locator('#corpo-jobs [data-acao="editar"]').first()).toBeVisible();
  await page.goto("/consultas.html");
  await expect(page.locator("#lista-publicadas li").first()).toBeVisible();
  expect((await page.request.get("/api/v1/usuarios")).status()).toBe(403);
  await page.goto("/usuarios.html");
  await expect(page.locator("#restrito")).toBeVisible();
});

test("galeria do login: gira sozinha, troca pelos pontos e pausa", async ({ page }) => {
  await page.clock.install();
  const erros = vigiarErros(page);
  await page.goto("/login.html");
  const ativo = page.locator(".galeria-slide.ativo");
  await expect(page.locator(".galeria-slide")).toHaveCount(6);
  await expect(ativo).toHaveAttribute("data-nome", "Atual");

  await page.clock.runFor(8100);                       // gira sozinha
  await expect(ativo).toHaveAttribute("data-nome", "Esteira de formatos");

  await page.click('[data-ir="3"]');                    // escolhe pelo ponto
  await expect(ativo).toHaveAttribute("data-nome", "Relógio da agenda");
  await expect(page.locator('[data-ir="3"]')).toHaveAttribute("aria-current", "true");
  await expect(page.locator(".galeria-slide:not(.ativo)").first()).toHaveAttribute("aria-hidden", "true");

  await page.click(".galeria-pausa");                   // pausa
  await expect(page.locator(".galeria-pausa")).toHaveText("Continuar");
  await page.mouse.move(900, 10);
  await page.locator("#forma input[name=usuario]").focus();
  await page.clock.runFor(20000);
  await expect(ativo).toHaveAttribute("data-nome", "Relógio da agenda");
  expect(erros).toEqual([]);
});

test("galeria do login respeita reduzir animações", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.clock.install();
  await page.goto("/login.html");
  await expect(page.locator(".galeria-pausa")).toHaveText("Continuar");
  await page.clock.runFor(20000);
  await expect(page.locator(".galeria-slide.ativo")).toHaveAttribute("data-nome", "Atual");
  await ctx.close();
});

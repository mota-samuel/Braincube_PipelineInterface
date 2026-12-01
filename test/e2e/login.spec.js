const { test, expect } = require("@playwright/test");
const { ADMIN, LEITOR, entrar, vigiarErros } = require("./apoio");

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

test("usuário comum não vê as telas de admin e a API recusa", async ({ page }) => {
  await entrar(page, LEITOR);
  await expect(page.locator(".menu-itens a:visible")).toHaveText([/Painel/]);
  const resposta = await page.request.get("/api/v1/queries");
  expect(resposta.status()).toBe(403);
});

const { test, expect } = require("@playwright/test");
const { entrar, abrirConsulta } = require("./apoio");

const semRolagemLateral = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

test("login no celular cabe na tela", async ({ page }) => {
  await page.goto("/login.html");
  await expect(page.locator(".login-form")).toBeVisible();
  expect(await semRolagemLateral(page)).toBe(true);
});

test("configurações avançadas abrem no celular", async ({ page }) => {
  await entrar(page);
  await abrirConsulta(page, "oee_dia_mb15");
  await page.click('[data-abrir-aba="filter"]');
  await expect(page.locator("#dlg-avancado")).toBeVisible();
  await expect(page.locator(".fv-cond").first()).toBeVisible();
});

test("painel cabe na largura do celular", async ({ page }) => {
  await entrar(page);
  await page.goto("/index.html");
  await expect(page.locator(".indicador")).toHaveCount(5);
  expect(await semRolagemLateral(page)).toBe(true);
});

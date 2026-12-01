const { test, expect } = require("@playwright/test");
const { entrar, abrirConsulta } = require("./apoio");

/** Junta bloqueios da política de conteúdo (CSP) e erros de JavaScript. */
function vigiarBloqueios(page) {
  const problemas = [];
  page.on("console", (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) problemas.push(m.text());
  });
  page.on("pageerror", (e) => problemas.push(e.message));
  return problemas;
}

test("nenhuma tela é bloqueada pela política de segurança de conteúdo", async ({ page }) => {
  const problemas = vigiarBloqueios(page);
  await page.goto("/login.html");
  await expect(page.locator(".login-arte")).toBeVisible();
  await entrar(page);
  for (const tela of ["/index.html", "/agenda.html", "/usuarios.html"]) {
    await page.goto(tela);
    await page.waitForLoadState("networkidle");
  }
  await abrirConsulta(page, "oee_dia_mb15");
  await page.click('[data-abrir-aba="filter"]');
  await expect(page.locator(".fv-cond").first()).toBeVisible();
  await page.click('[data-aba="definitions"]');
  await page.click("#btn-avancado-ok");
  await page.click('[data-ir-regra="0"]');
  await expect(page.locator("#dlg-etapa")).toBeVisible();
  expect(problemas).toEqual([]);
});

test("o painel não pode ser embutido em outro site", async ({ request }) => {
  const resposta = await request.get("/consultas.html");
  expect(resposta.headers()["x-frame-options"]).toBe("DENY");
  expect(resposta.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
});

test("login avisa o bloqueio por excesso de tentativas", async ({ page }) => {
  await page.goto("/login.html");
  for (let i = 0; i < 6; i++) {
    await page.fill("input[name=usuario]", "teste_bloqueio");
    await page.fill("input[name=senha]", "errada" + i);
    await page.click("#botao");
    await expect(page.locator("#botao")).toBeEnabled();
  }
  await expect(page.locator("#aviso")).toHaveText(/Muitas tentativas de login\. Tente de novo em \d+ s\./);
});

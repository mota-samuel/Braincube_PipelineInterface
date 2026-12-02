const { test, expect } = require("@playwright/test");
const { entrar, vigiarErros, descartarRascunho } = require("./apoio");

test.beforeEach(async ({ page }) => entrar(page));

const pasta = (page, caminho) => page.locator(`#lista-publicadas .no-pasta[data-pasta="${caminho}"]`);
const linha = (page, caminho) => page.locator(`#lista-publicadas .pasta-linha[data-alvo-pasta="${caminho}"]`);

async function limpar(page) {
  // Devolve as consultas à raiz e apaga as pastas do teste (o servidor é compartilhado).
  const lista = await (await page.request.get("/api/v1/queries")).json();
  for (const c of lista.publicadas.filter((c) => c.pasta)) {
    await page.request.post(`/api/v1/queries/${c.nome}/mover`, { data: { pasta: "" } });
  }
  for (const p of [...lista.pastas].sort((a, b) => b.length - a.length)) {
    await page.request.delete(`/api/v1/queries/-/pastas?caminho=${encodeURIComponent(p)}`);
  }
}

test("organiza consultas em pastas de até 3 níveis", async ({ page }) => {
  const erros = vigiarErros(page);
  await limpar(page);
  await page.goto("/consultas.html");
  await expect(page.locator('#lista-publicadas button[data-nome="oee_dia_mb15"]')).toBeVisible();

  // cria Mensal > OEE > Linha J (o 3º nível não oferece subpasta)
  await page.click("#btn-nova-pasta");
  await page.fill("#pasta-nome", "Mensal");
  await page.click('#form-pasta button[type="submit"]');
  await expect(pasta(page, "Mensal")).toBeVisible();
  await linha(page, "Mensal").hover();
  await linha(page, "Mensal").locator('[data-acao-pasta="subpasta"]').click();
  await page.fill("#pasta-nome", "OEE");
  await page.click('#form-pasta button[type="submit"]');
  await linha(page, "Mensal/OEE").hover();
  await linha(page, "Mensal/OEE").locator('[data-acao-pasta="subpasta"]').click();
  await page.fill("#pasta-nome", "Linha J");
  await page.click('#form-pasta button[type="submit"]');
  await expect(linha(page, "Mensal/OEE/Linha J")).toBeVisible();
  await expect(linha(page, "Mensal/OEE/Linha J").locator('[data-acao-pasta="subpasta"]')).toHaveCount(0);

  // move uma consulta pelo diálogo
  const item = page.locator('#lista-publicadas .no-consulta', { has: page.locator('button[data-nome="oee_mes_mb15"]') });
  await item.hover();
  await item.locator("[data-mover]").click();
  await page.selectOption("#mover-pasta", "Mensal/OEE");
  await page.click('#form-mover button[type="submit"]');
  await expect(pasta(page, "Mensal/OEE").locator('button[data-nome="oee_mes_mb15"]')).toBeVisible();
  await expect(linha(page, "Mensal").locator(".pasta-cont")).toHaveText("1");

  // fecha e abre a pasta (lembrado após recarregar)
  await linha(page, "Mensal").locator("[data-alternar]").click();
  await expect(pasta(page, "Mensal").locator("> ul")).toBeHidden();
  await page.reload();
  await expect(pasta(page, "Mensal").locator("> ul")).toBeHidden();
  await linha(page, "Mensal").locator("[data-alternar]").click();

  // busca acha a consulta dentro da pasta
  await page.fill("#busca-consulta", "oee_mes");
  await expect(page.locator('#lista-publicadas button[data-nome="oee_mes_mb15"]')).toBeVisible();
  await expect(page.locator('#lista-publicadas button[data-nome="oee_dia_mb15"]')).toHaveCount(0);
  await page.fill("#busca-consulta", "");

  // pasta com conteúdo não é excluída; vazia é
  page.once("dialog", (d) => d.accept());
  await linha(page, "Mensal").hover();
  await linha(page, "Mensal").locator('[data-acao-pasta="excluir"]').click();
  await expect(page.locator("#erro-geral")).toContainText("não está vazia");
  page.once("dialog", (d) => d.accept());
  await linha(page, "Mensal/OEE/Linha J").hover();
  await linha(page, "Mensal/OEE/Linha J").locator('[data-acao-pasta="excluir"]').click();
  await expect(linha(page, "Mensal/OEE/Linha J")).toHaveCount(0);

  // renomeia a pasta e a consulta vai junto
  await linha(page, "Mensal").hover();
  await linha(page, "Mensal").locator('[data-acao-pasta="renomear"]').click();
  await page.fill("#pasta-nome", "Fechamento");
  await page.click('#form-pasta button[type="submit"]');
  await expect(pasta(page, "Fechamento/OEE").locator('button[data-nome="oee_mes_mb15"]')).toBeVisible();

  // a agenda continua achando a consulta pelo nome
  const nomes = (await (await page.request.get("/api/v1/jobs")).json()).consultas.nomes;
  expect(nomes).toContain("oee_mes_mb15");

  // arrastar de volta para a raiz
  await page.locator('#lista-publicadas button[data-nome="oee_mes_mb15"]').dragTo(page.locator("#alvo-raiz"));
  await expect(page.locator('#lista-publicadas > .no-consulta button[data-nome="oee_mes_mb15"]')).toBeVisible();
  expect(erros).toEqual([]);
  await limpar(page);
});

test("consulta nova é criada na pasta escolhida", async ({ page }) => {
  await limpar(page);
  await page.request.post("/api/v1/queries/-/pastas", { data: { caminho: "Diário" } });
  await page.goto("/consultas.html");
  await page.click("#btn-nova");
  await page.fill("#nova-nome", "e2e_na_pasta");
  await page.selectOption("#nova-pasta", "Diário");
  await page.click('#form-nova button[type="submit"]');
  await expect(page.locator("#form-nome")).toHaveText("e2e_na_pasta");
  await expect(page.locator("#lista-rascunhos")).toContainText("Diário");
  await descartarRascunho(page, "e2e_na_pasta");
  await limpar(page);
});

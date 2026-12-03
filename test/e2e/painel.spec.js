const { test, expect } = require("@playwright/test");
const { entrar, vigiarErros } = require("./apoio");
const { gerar } = require("./dados_painel");

// O servidor de teste não tem histórico: as leituras do painel recebem
// dados de exemplo (14 dias, 5 jobs, execuções com uma falha).
async function comDados(page) {
  const d = gerar();
  const respostas = { estado: d.estado, historico: d.historico, serie: d.serie, duracoes: d.duracoes, eventos: d.eventos };
  await page.route(/\/api\/v1\/(estado|historico|serie|duracoes|eventos)(\?|$)/, (rota) => {
    const nome = new URL(rota.request().url()).pathname.split("/").pop();
    rota.fulfill({ json: respostas[nome] });
  });
  return d;
}

test.beforeEach(async ({ page }) => entrar(page));

test("painel mostra indicadores, gráficos e tabelas", async ({ page }) => {
  const erros = vigiarErros(page);
  const d = await comDados(page);
  await page.goto("/index.html");

  await expect(page.locator("#kpi-total")).toHaveText(String(d.historico.total));
  await expect(page.locator("#kpi-falha")).toHaveText(String(d.historico.falhas));
  await expect(page.locator("#kpi-linhas")).toHaveText(/^[0-9][0-9.,]*( mil| mi)?$/);
  await expect(page.locator("#kpi-linhas-nota")).toContainText("linhas em");
  await expect(page.locator(".indicador-rotulo", { hasText: "Linhas por segundo" })).toBeVisible();
  await expect(page.locator(".graf-coluna")).toHaveCount(14);
  await expect(page.locator(".graf-ponto")).toHaveCount(d.historico.registros.length);
  await expect(page.locator(".graf-barra")).toHaveCount(d.duracoes.jobs.length);
  await expect(page.locator("#jobs tr")).toHaveCount(d.estado.jobs.length);
  await expect(page.locator("#vivo-titulo")).toHaveText("Executando 4 de 6 consultas");
  expect(erros).toEqual([]);
});

test("tooltip aparece ao passar o mouse e ao focar pelo teclado", async ({ page }) => {
  await comDados(page);
  await page.goto("/index.html");
  const coluna = page.locator(".graf-coluna").nth(3);
  // Rola antes: o tooltip some ao rolar (de propósito), e o hover do
  // Playwright rola e move o mouse no mesmo passo.
  await coluna.scrollIntoViewIfNeeded();
  await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  await coluna.hover();
  await expect(page.locator("#tooltip")).toBeVisible();
  await expect(page.locator("#tooltip")).toContainText("Execuções");
  await page.mouse.move(5, 5);
  await expect(page.locator("#tooltip")).toBeHidden();
  await page.locator(".graf-barra").first().focus();
  await expect(page.locator("#tooltip")).toContainText("Média");
});

test("clicar numa coluna escolhe o dia de todo o painel", async ({ page }) => {
  const d = await comDados(page);
  await page.goto("/index.html");
  const alvo = d.serie.dias[10].data;
  const pedido = page.waitForRequest((r) => r.url().includes("/historico?dia=" + alvo));
  await page.locator('.graf-coluna[data-dia="' + alvo + '"]').click();
  await pedido;
  await expect(page.locator("#filtro-data")).toHaveValue(alvo);
});

test("filtro de execuções e busca nos eventos", async ({ page }) => {
  const d = await comDados(page);
  await page.goto("/index.html");
  await expect(page.locator("#execucoes tr")).toHaveCount(d.historico.registros.length);
  await page.click('.segmento button[data-status="falha"]');
  await expect(page.locator("#execucoes tr")).toHaveCount(d.historico.falhas);
  await page.fill("#busca-evento", "502");
  await expect(page.locator("#eventos .evento")).toHaveCount(1);
});

test("menu lateral recolhe, lembra a escolha e expande de novo", async ({ page }) => {
  await page.goto("/index.html");
  const largura = () => page.locator(".menu-lateral").evaluate((el) => el.getBoundingClientRect().width);
  expect(await largura()).toBeGreaterThan(150);

  await page.click(".menu-recolher");
  await expect(page.locator("body")).toHaveClass(/menu-recolhido/);
  await expect.poll(largura).toBeLessThan(80);
  await expect(page.locator(".menu-itens a .rotulo").first()).toBeHidden();
  await expect(page.locator('.menu-itens a[title="Agenda"]')).toBeVisible();

  await page.goto("/agenda.html");  // vale para as outras telas
  await expect(page.locator("body")).toHaveClass(/menu-recolhido/);

  await page.click(".menu-recolher");
  await expect(page.locator("body")).not.toHaveClass(/menu-recolhido/);
  await expect.poll(largura).toBeGreaterThan(150);
});

test("cartão de recursos mostra CPU e memória do serviço", async ({ page }) => {
  const erros = vigiarErros(page);
  await page.goto("/index.html");
  const bloco = page.locator("#bloco-recursos");
  await expect(bloco).toBeVisible();
  await expect(page.locator("#rec-cpu")).toHaveText(/^\d+(,\d)?%$/);
  await expect(page.locator("#rec-mem")).toHaveText(/^\d+(,\d+)? (KB|MB|GB)$/);
  await expect(page.locator("#rec-mem-nota")).toContainText("máquina em");
  await expect(page.locator("#rec-rodape")).toContainText("No ar desde");
  expect(erros).toEqual([]);
});

test("cartão de recursos some quando o back não mede", async ({ page }) => {
  await page.route(/\/api\/v1\/recursos$/, (rota) => rota.fulfill({ status: 404, json: { erro: "indisponível" } }));
  await page.goto("/index.html");
  await expect(page.locator("#kpi-total")).toBeVisible();
  await expect(page.locator("#bloco-recursos")).toBeHidden();
});

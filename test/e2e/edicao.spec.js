const { test, expect } = require("@playwright/test");
const { ADMIN, DEV, entrar, abrirConsulta, esperarSalvar, descartarRascunho, vigiarErros } = require("./apoio");

const NOME = "time_running_dia_mb15";

test("só uma pessoa edita: a outra visualiza, duplica e exporta, e vê o histórico", async ({ browser }) => {
  const ctxAna = await browser.newContext();
  const ctxDev = await browser.newContext({ acceptDownloads: true });
  const ana = await ctxAna.newPage();
  const dev = await ctxDev.newPage();
  const erros = vigiarErros(ana);
  // Sem a janela "Salvar como" na automação: o exportar cai no download.
  await dev.addInitScript(() => { delete window.showSaveFilePicker; });

  await entrar(ana, ADMIN);
  await descartarRascunho(ana, NOME);
  await abrirConsulta(ana, NOME);
  await expect(ana.locator("#aviso-edicao")).toBeHidden();
  await expect(ana.locator("#historico")).toContainText("Criada");

  // Ana edita: o histórico registra o campo
  await ana.click("#btn-avancado");
  await ana.click('[data-aba="window"]');
  await ana.fill("#c-window-lookback", "21");
  await ana.click("#btn-avancado-ok");
  expect(await esperarSalvar(ana)).toMatch(/rascunho salvo/);
  await expect(ana.locator("#historico")).toContainText("admin");
  // histórico: chip no topo e aba nas Configurações avançadas
  await expect(ana.locator(".resumo-historico")).toContainText("admin");
  await ana.click(".resumo-historico");
  await expect(ana.locator("#avancado-historico")).toBeVisible();
  await expect(ana.locator("#campos-avancados")).toBeHidden();
  await expect(ana.locator("#historico .hist-oque")).toHaveText("editou: Quantidade para trás");
  await ana.click('[data-aba="window"]');
  await expect(ana.locator("#campos-avancados")).toBeVisible();
  await ana.click("#btn-avancado-ok");

  // Dev abre a mesma consulta: modo leitura
  await entrar(dev, DEV);
  await dev.goto("/consultas.html");
  await expect(dev.locator(`#lista-rascunhos button[data-nome="${NOME}"] .cadeado`)).toBeVisible();
  await expect(dev.locator("#lista-rascunhos")).toContainText("de admin");
  await dev.click(`#lista-publicadas button[data-nome="${NOME}"]`);
  await expect(dev.locator("#aviso-edicao")).toContainText("Em edição por admin");
  await expect(dev.locator("#btn-publicar")).toBeDisabled();
  await expect(dev.locator("#btn-descartar")).toBeDisabled();
  await expect(dev.locator("#btn-duplicar")).toBeEnabled();
  await expect(dev.locator("#btn-exportar")).toBeEnabled();
  await expect(dev.locator('[data-add-regra]').first()).toBeDisabled();
  await expect(dev.locator("#btn-faixa-executar")).toBeEnabled();   // pré-visualizar vale

  // o servidor também recusa a gravação de quem não está editando
  const form = await (await dev.request.get(`/api/v1/queries/${NOME}/form`)).json();
  const recusa = await dev.request.put(`/api/v1/queries/${NOME}/form`, { data: { valores: form.valores, regras: form.regras, filtro: form.filtro } });
  expect(recusa.status()).toBe(423);

  // exportar dados: tipo do arquivo e origem (última execução)
  await dev.click("#btn-exportar");
  await expect(dev.locator("#dlg-exportar")).toBeVisible();
  await expect(dev.locator("#exportar-formato")).toHaveValue("csv");
  await expect(dev.locator("#exportar-formato option")).toHaveCount(7);
  await expect(dev.locator("#exportar-ultima")).toContainText(".csv");
  await dev.selectOption("#exportar-formato", "json");
  const [download] = await Promise.all([dev.waitForEvent("download"), dev.click("#btn-exportar-ok")]);
  expect(download.suggestedFilename()).toBe(`${NOME}.json`);
  const registros = JSON.parse(require("fs").readFileSync(await download.path(), "utf8"));
  expect(registros).toHaveLength(3);
  await expect(dev.locator("#dlg-exportar")).toBeHidden();

  // Ana sai da consulta: a edição fica livre e o Dev assume ao reabrir
  await ana.click('#lista-publicadas button[data-nome="oee_dia_mb15"]');
  await expect(ana.locator("#form-nome")).toHaveText("oee_dia_mb15");
  await dev.reload();
  await dev.click(`#lista-rascunhos button[data-nome="${NOME}"]`);
  await expect(dev.locator("#aviso-edicao")).toBeHidden();
  await expect(dev.locator("#btn-descartar")).toBeEnabled();

  expect(erros).toEqual([]);
  await descartarRascunho(dev, NOME);
  await ctxAna.close();
  await ctxDev.close();
});

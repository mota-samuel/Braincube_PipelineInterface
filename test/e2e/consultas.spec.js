const { test, expect } = require("@playwright/test");
const { entrar, abrirConsulta, esperarSalvar, descartarRascunho, vigiarErros } = require("./apoio");

test.beforeEach(async ({ page }) => {
  await entrar(page);
});

test("tela principal: pré-visualização ocupa a coluna central e etapas ficam à direita", async ({ page }) => {
  const erros = vigiarErros(page);
  await abrirConsulta(page, "oee_dia_mb15");
  await expect(page.locator("#campos")).toBeHidden();
  await expect(page.locator("#preview-tabela")).toBeVisible();
  await expect(page.locator("#etapas .etapa-item .nome")).toHaveText(["Despivotar", "Interpretar atributo", "Preencher vazios"]);
  await expect(page.locator('[data-abrir-aba="filter"]')).toContainText("2 condições");
  await expect(page.locator('[data-add-regra]')).toHaveCount(9);
  expect(erros).toEqual([]);
});

test("configurações avançadas: abas, janela em dias e publicação com resumo das alterações", async ({ page }) => {
  const nome = "qualidade_dia_mb15";
  await descartarRascunho(page, nome);
  await abrirConsulta(page, nome);

  await page.click("#btn-avancado");
  // 8 abas de configuração + Histórico
  await expect(page.locator("#avancado-abas [data-aba]")).toHaveCount(9);
  await page.click('[data-aba="window"]');
  await page.fill("#c-window-lookback", "45");
  await page.selectOption("#c-window-unit", "days");
  await page.click("#btn-avancado-ok");
  expect(await esperarSalvar(page)).toMatch(/rascunho salvo/);
  await expect(page.locator('[data-abrir-aba="window"]')).toContainText("45 dias");

  await page.click("#btn-publicar");
  const dialogo = page.locator("#dlg-publicar");
  await expect(dialogo).toBeVisible();
  await expect(dialogo.locator("#lista-alteracoes")).toContainText("Quantidade para trás");
  await expect(dialogo.locator("#lista-alteracoes")).toContainText("Unidade");
  await dialogo.locator("button[type=submit]").click();
  await expect(page.locator("#form-estado")).toHaveText("publicado");

  const form = await (await page.request.get(`/api/v1/queries/${nome}/form`)).json();
  expect(form.valores["window.unit"]).toBe("days");
  expect(form.tem_rascunho).toBe(false);
});

test("filtro visual: condição incompleta bloqueia o salvamento e o modo JSON mostra o filtro", async ({ page }) => {
  const nome = "oee_dia_mb15";
  await descartarRascunho(page, nome);
  await abrirConsulta(page, nome);
  await page.click('[data-abrir-aba="filter"]');
  await expect(page.locator(".fv-cond")).toHaveCount(2);
  await expect(page.locator(".fv-resumo")).toContainText("Timestamp");

  await page.click('.fv-raiz > .fv-acoes [data-fv="add-cond"]');
  await expect(page.locator(".fv-erro:visible")).toHaveText(["escolha a variável"]);
  await expect(page.locator("#form-estado")).toHaveText(/filtro inválido|alterações não salvas/);
  let form = await (await page.request.get(`/api/v1/queries/${nome}/form`)).json();
  expect(Object.keys(form.filtro)).toEqual(["AND"]);  // o rascunho não recebeu filtro pela metade

  const nova = page.locator(".fv-raiz > .fv-itens > .fv-cond").nth(2);
  await nova.locator(".fv-var").fill("mb15/d1500191");
  await nova.locator(".fv-op").selectOption("GT");
  await nova.locator(".fv-valor").fill("0,5");
  expect(await esperarSalvar(page)).toMatch(/rascunho salvo/);
  form = await (await page.request.get(`/api/v1/queries/${nome}/form`)).json();
  expect(JSON.stringify(form.filtro)).toContain('{"GREAT":["mb15/d1500191",0.5]}');

  await page.click('[data-fv="modo"][data-modo="json"]');
  await expect(page.locator("[data-filtro]")).toBeVisible();
  await expect(page.locator("[data-filtro]")).toHaveValue(/GREAT/);
  await page.click("#btn-avancado-ok");
  await descartarRascunho(page, nome);
});

test("etapas: pop-up com navegação, edição salva e descarte volta ao publicado", async ({ page }) => {
  const nome = "oee_dia_mb15";
  await descartarRascunho(page, nome);
  await abrirConsulta(page, nome);
  page.on("dialog", (d) => d.accept());

  await page.click('[data-ir-regra="1"]');
  await expect(page.locator("#etapa-titulo")).toHaveText("Etapa 2 de 3: Interpretar atributo");
  await expect(page.locator("#campos-etapas .regra:not([hidden])")).toHaveCount(1);
  await page.click("#btn-etapa-proxima");
  await expect(page.locator("#etapa-titulo")).toHaveText("Etapa 3 de 3: Preencher vazios");
  await page.locator('#campos-etapas .regra:not([hidden]) input[data-regra-campo="value"]').fill("-1");
  await page.click("#btn-etapa-ok");
  expect(await esperarSalvar(page)).toMatch(/rascunho salvo/);
  let form = await (await page.request.get(`/api/v1/queries/${nome}/form`)).json();
  expect(form.regras[2].value).toBe(-1);
  // separador " - " continua com espaços depois de salvar pelo formulário
  expect(form.regras[0].separator).toBe(" - ");

  await page.click("#btn-descartar");
  await expect(page.locator("#form-estado")).toHaveText("versão publicada");
  form = await (await page.request.get(`/api/v1/queries/${nome}/form`)).json();
  expect(form.regras[2].value).toBe(0);
});

test("adicionar etapa pela faixa abre o pop-up; excluir etapa fecha e remove", async ({ page }) => {
  const nome = "oee_dia_mb15";
  await descartarRascunho(page, nome);
  await abrirConsulta(page, nome);
  page.on("dialog", (d) => d.accept());

  await page.click('[data-add-regra="trim"]');
  await expect(page.locator("#dlg-etapa")).toBeVisible();
  await expect(page.locator("#etapa-titulo")).toHaveText("Etapa 4 de 4: Remover espaços");
  await page.click("#btn-etapa-excluir");
  await expect(page.locator("#dlg-etapa")).toBeHidden();
  await expect(page.locator("#etapas .etapa-item")).toHaveCount(3);
  await descartarRascunho(page, nome);
});

test("excluir consulta em uso pede confirmação e remove com backup", async ({ page }) => {
  const nome = "time_running_semanal_mb15";  // usada pelo job "semanal"
  await abrirConsulta(page, nome);
  const mensagens = [];
  page.on("dialog", (d) => { mensagens.push(d.message()); d.accept(); });
  await page.click("#btn-excluir");
  await expect(page.locator(`#lista-publicadas button[data-nome="${nome}"]`)).toHaveCount(0);
  expect(mensagens.join(" ")).toContain("em uso");
});

test("duplicar cria rascunho com arquivo de saída próprio e abre a cópia", async ({ page }) => {
  const origem = "perdas_mb16";
  await abrirConsulta(page, origem);
  await expect(page.locator("#btn-duplicar")).toBeEnabled();
  await page.click("#btn-duplicar");
  await expect(page.locator("#duplicar-nome")).toHaveValue(`${origem}_copia`);

  // nome repetido é recusado com mensagem, sem fechar o diálogo
  await page.fill("#duplicar-nome", "oee_dia_mb15");
  await page.locator("#form-duplicar button[type=submit]").click();
  await expect(page.locator("#duplicar-erro")).toContainText("ja existe");

  await page.fill("#duplicar-nome", "perdas_teste");
  await page.locator("#form-duplicar button[type=submit]").click();
  await expect(page.locator("#form-nome")).toHaveText("perdas_teste");
  await expect(page.locator("#lista-rascunhos")).toContainText("perdas_teste");
  await expect(page.locator('[data-abrir-aba="output"]').first()).toContainText("perdas_teste.csv");

  const form = await (await page.request.get("/api/v1/queries/perdas_teste/form")).json();
  const original = await (await page.request.get(`/api/v1/queries/${origem}/form`)).json();
  expect(form.valores["output.file"]).toBe("perdas_teste.csv");
  expect(form.filtro).toEqual(original.filtro);
  expect(form.regras).toEqual(original.regras);
  await descartarRascunho(page, "perdas_teste");
});

test("definitions: passar do arquivo para a lista, buscar, marcar e remover", async ({ page }) => {
  const nome = "oee_dia_mb15";  // lê as variáveis de um CSV em config/inputs
  await descartarRascunho(page, nome);
  page.on("dialog", (d) => d.accept());
  const doArquivo = (await (await page.request.get(`/api/v1/queries/${nome}/definicoes`)).json()).variaveis;
  expect(doArquivo.length).toBeGreaterThan(10);

  await abrirConsulta(page, nome);
  await page.click("#btn-avancado");
  await page.click('[data-aba="definitions"]');
  await expect(page.locator('[data-dv-raiz]')).toBeHidden();            // origem file: seletor escondido
  await page.click("[data-importar-definicoes]");
  await expect(page.locator("#c-definitions-source")).toHaveValue("list");
  await expect(page.locator('[data-dv="cont-sel"]')).toHaveText(String(doArquivo.length));
  await expect(page.locator(".dv-selecionadas li").first()).toContainText(doArquivo[0].nome);
  expect(await esperarSalvar(page)).toMatch(/rascunho salvo/);

  // busca e marcação
  await expect(page.locator('[data-dv="disponiveis"] li').first()).not.toContainText("carregando");
  await page.fill('[data-dv="busca"]', "teste pressao");
  await expect(page.locator('[data-dv="disponiveis"] li')).toHaveCount(1);
  await page.locator('[data-dv="disponiveis"] input[type=checkbox]').check();
  await expect(page.locator('[data-dv="cont-sel"]')).toHaveText(String(doArquivo.length + 1));
  expect(await esperarSalvar(page)).toMatch(/rascunho salvo/);

  // remover a primeira
  await page.locator('.dv-selecionadas [data-dv="remover"]').first().click();
  expect(await esperarSalvar(page)).toMatch(/rascunho salvo/);

  const form = await (await page.request.get(`/api/v1/queries/${nome}/form`)).json();
  expect(form.valores["definitions.source"]).toBe("list");
  const valores = form.valores["definitions.values"];
  expect(valores).toContain("mb15/d999001");
  expect(valores).not.toContain(doArquivo[0].codigo);
  expect(valores.length).toBe(doArquivo.length);
  await page.click("#btn-avancado-ok");
  await descartarRascunho(page, nome);
});

test("avisa quando o publicado mudou depois do rascunho e volta ao publicado", async ({ page }) => {
  const nome = "oee_mes_mb15";
  // Cria um rascunho de verdade e simula, na resposta do formulário, que o
  // YAML publicado foi alterado por fora (git pull) depois dele.
  const form = await (await page.request.get(`/api/v1/queries/${nome}/form`)).json();
  const salvo = await page.request.put(`/api/v1/queries/${nome}/form`, {
    data: { valores: form.valores, regras: form.regras, filtro: form.filtro },
  });
  expect(salvo.ok()).toBe(true);
  await page.route(new RegExp(`/api/v1/queries/${nome}/form$`), async (rota) => {
    if (rota.request().method() !== "GET") return rota.continue();
    const resposta = await rota.fetch();
    const dados = await resposta.json();
    if (dados.tem_rascunho) {
      dados.rascunho_desatualizado = {
        desatualizado: true, publicado_alterado_em: "2026-12-01T09:00:00", rascunho_criado_em: "2026-11-20T10:00:00",
      };
    }
    await rota.fulfill({ response: resposta, json: dados });
  });

  await page.goto("/consultas.html");
  await page.click(`#lista-publicadas button[data-nome="${nome}"]`);
  await expect(page.locator("#aviso-rascunho")).toBeVisible();
  await expect(page.locator("#aviso-rascunho")).toContainText("A versão publicada desta consulta mudou");

  page.once("dialog", (d) => d.accept());
  await page.click("#btn-usar-publicado");
  await expect(page.locator("#form-estado")).toHaveText("versão publicada");
  await expect(page.locator("#aviso-rascunho")).toBeHidden();
});

test("executar fica só na faixa de opções; a pré-visualização mantém o limite de linhas", async ({ page }) => {
  await abrirConsulta(page, "oee_mes_mb15");
  await expect(page.locator(".preview-acoes button")).toHaveCount(0);
  await expect(page.locator("#limite")).toBeVisible();
  await expect(page.locator("#btn-faixa-executar")).toBeEnabled();
});

test("rodapé da pré-visualização mostra tamanho, tempo e processamento", async ({ page }) => {
  // O servidor de teste não acessa o Braincube: a resposta do preview é simulada.
  await page.route(/\/api\/v1\/queries\/oee_mes_mb15\/preview$/, (rota) => rota.fulfill({ json: {
    colunas: ["Timestamp", "Linha", "Maquina", "OEE - Mensal"],
    linhas: [["30/11/2026 23:59:00", "Linha J", "Embaladora", "72,1"]],
    linhas_totais: 688, parcial: true, duracao_s: 2.8, estrutura: null,
    metricas: { total_s: 2.6, cpu_s: 0.65, etapas_s: { braincube: 2.1, processamento: 0.4, gravacao: 0.1 },
      bytes_recebidos: 1258291, registros_origem: 16, linhas: 688, colunas: 4, memoria_bytes: 215040, csv_bytes: 46080 },
  } }));
  await abrirConsulta(page, "oee_mes_mb15");
  await expect(page.locator("#preview-metricas")).toBeHidden();
  await page.click("#btn-faixa-executar");
  const rodape = page.locator("#preview-metricas");
  await expect(rodape).toBeVisible();
  await expect(rodape).toContainText("688 linhas × 4 colunas");
  await expect(rodape).toContainText("1,2 MB recebidos do Braincube");
  await expect(rodape).toContainText("Braincube 2,1 s");
  await expect(rodape).toContainText("CPU 650 ms");
  await expect(page.locator("#preview-tabela td").first()).toHaveText("30/11/2026 23:59:00");
  await expect(page.locator("#btn-faixa-executar")).toBeEnabled();
  await descartarRascunho(page, "oee_mes_mb15");
});

test("tipo do arquivo de saída troca a extensão do arquivo", async ({ page }) => {
  const nome = "oee_dia_mb15";
  await descartarRascunho(page, nome);
  await abrirConsulta(page, nome);
  await page.click("#btn-avancado");
  await page.click('[data-aba="output"]');
  await expect(page.locator("#c-output-format")).toHaveValue("csv");
  await page.selectOption("#c-output-format", "xlsx");
  await expect(page.locator("#c-output-file")).toHaveValue(/\.xlsx$/);
  await page.click("#btn-avancado-ok");
  expect(await esperarSalvar(page)).toMatch(/rascunho salvo/);
  await expect(page.locator("#resumo-avancado")).toContainText(".xlsx");
  await descartarRascunho(page, nome);
});

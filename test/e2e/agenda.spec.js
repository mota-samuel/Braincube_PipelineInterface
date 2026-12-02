const { test, expect } = require("@playwright/test");
const { entrar, vigiarErros } = require("./apoio");

test.beforeEach(async ({ page }) => entrar(page));

const linha = (page, nome) => page.locator("#corpo-jobs tr", { hasText: nome });

test("cria, edita, pausa e exclui um job pela tela", async ({ page }) => {
  const erros = vigiarErros(page);
  const nome = "e2e_job_temporario";
  await page.request.delete(`/api/v1/jobs/${nome}`);  // sobra de execução anterior
  await page.goto("/agenda.html");
  await expect(page.locator("#corpo-jobs tr").first()).toBeVisible();

  // criar: semanal, terça 06:30, com a primeira consulta da lista
  await page.click("#btn-novo");
  await expect(page.locator("#dlg-job")).toBeVisible();
  await page.fill("#f-nome", nome);
  await page.selectOption("#f-tipo", "weekly");
  await page.selectOption("#f-dia-semana", "tue");
  await page.fill("#f-hora", "06:30");
  await page.locator("#f-consultas input[type=checkbox]").first().check();
  await page.click("#btn-salvar");
  await expect(page.locator("#dlg-job")).toBeHidden();
  await expect(linha(page, nome)).toBeVisible();
  let job = (await (await page.request.get("/api/v1/jobs")).json()).jobs.find((j) => j.name === nome);
  expect(job.schedule).toBe("weekly tue 06:30");
  expect(job.queries.length).toBe(1);

  // editar: vira diário 07:15
  await linha(page, nome).locator('button[data-acao="editar"]').click();
  await expect(page.locator("#f-nome")).toBeDisabled();
  await page.selectOption("#f-tipo", "daily");
  await page.fill("#f-hora", "07:15");
  await page.click("#btn-salvar");
  await expect(page.locator("#dlg-job")).toBeHidden();
  job = (await (await page.request.get("/api/v1/jobs")).json()).jobs.find((j) => j.name === nome);
  expect(job.schedule).toBe("daily 07:15");

  // pausar
  await linha(page, nome).locator('button[data-acao="pausar"]').click();
  await expect(linha(page, nome).locator('button[data-acao="pausar"]')).toHaveText("ativar");

  // excluir
  page.once("dialog", (d) => d.accept());
  await linha(page, nome).locator('button[data-acao="excluir"]').click();
  await expect(linha(page, nome)).toHaveCount(0);
  expect(erros).toEqual([]);
});

test("formulário recusa job sem nome sem chamar a API", async ({ page }) => {
  await page.goto("/agenda.html");
  await page.click("#btn-novo");
  await page.click("#btn-salvar");
  await expect(page.locator("#dlg-erro")).toContainText("informe o nome do job");
});

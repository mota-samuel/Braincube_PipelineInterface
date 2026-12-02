const { expect } = require("@playwright/test");

const ADMIN = { usuario: "admin", senha: "senha-admin-e2e" };
const LEITOR = { usuario: "leitor", senha: "senha-leitor-e2e" };
const OPERADOR = { usuario: "opera", senha: "senha-opera-e2e" };
const DEV = { usuario: "dev", senha: "senha-dev-e2e" };

async function entrar(page, { usuario, senha } = ADMIN) {
  await page.goto("/login.html");
  await page.fill("input[name=usuario]", usuario);
  await page.fill("input[name=senha]", senha);
  await page.click("#botao");
  await expect(page).toHaveURL(/index\.html$/);
}

/** Abre uma consulta na tela de Consultas e espera o formulário carregar. */
async function abrirConsulta(page, nome) {
  await page.goto("/consultas.html");
  await page.click(`#lista-publicadas button[data-nome="${nome}"]`);
  await expect(page.locator("#form-nome")).toHaveText(nome);
  await expect(page.locator("#resumo-avancado")).toBeVisible();
}

/** Espera o salvamento automático terminar e devolve o texto do estado. */
async function esperarSalvar(page) {
  await expect(page.locator("#form-estado")).not.toHaveText(/não salvas/, { timeout: 10_000 });
  return page.locator("#form-estado").textContent();
}

/** Descarta o rascunho de uma consulta pela API, para isolar os testes. */
async function descartarRascunho(page, nome) {
  await page.request.delete(`/api/v1/queries/${encodeURIComponent(nome)}/rascunho`);
}

/** Coleta erros de JavaScript da página; use no fim do teste. */
function vigiarErros(page) {
  const erros = [];
  page.on("pageerror", (e) => erros.push(e.message));
  return erros;
}

module.exports = { ADMIN, LEITOR, OPERADOR, DEV, entrar, abrirConsulta, esperarSalvar, descartarRascunho, vigiarErros };

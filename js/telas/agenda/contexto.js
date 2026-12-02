/* Agenda: estado da tela e atalhos compartilhados pelos módulos. */
import { esc, porId as el } from "../../nucleo/html.js";

export { el, esc };

export const INTERVALO_POLL_MS = 2000;

export const state = {
  jobs: [],
  consultas: { nomes: [], aviso: null },
  arquivo: "",
  cooldown: 30,
  execucoes: [],
  jobEmEdicao: null,
  jobParaExecutar: null,
  timer: null,
  // User só vê e roda; criar, alterar, pausar e excluir é de Operador para cima.
  podeEditar: false,
};


export function mostrarErroGeral(mensagem) {
  const caixa = el("erro-geral");
  if (!mensagem) { caixa.hidden = true; caixa.textContent = ""; return; }
  caixa.hidden = false;
  caixa.textContent = mensagem;
}


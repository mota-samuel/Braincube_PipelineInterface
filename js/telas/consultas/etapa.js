import { mostrarErroGeral } from "./abrir.js";
import { el, esc, state } from "./contexto.js";
import { renderFormulario } from "./controles.js";
import { renderEtapas } from "./faixa.js";
import { agendarSalvar, marcarPendente, sincronizarTela } from "./salvamento.js";

// --- pop-up de etapa ---------------------------------------------------

export function mostrarEtapaAtiva() {
  const area = el("campos-etapas");
  if (!area) return;
  const total = state.regras.length;
  if (state.etapaAtiva != null && state.etapaAtiva >= total) state.etapaAtiva = total ? total - 1 : null;
  area.querySelectorAll(".regra").forEach((bloco) => {
    bloco.hidden = Number(bloco.dataset.indice) !== state.etapaAtiva;
  });

  const dlg = el("dlg-etapa");
  if (state.etapaAtiva == null) {
    if (dlg.open) dlg.close();
    return;
  }
  const regra = state.regras[state.etapaAtiva] || {};
  const tipos = (state.esquema && state.esquema.regras) || {};
  el("etapa-titulo").textContent = "Etapa " + (state.etapaAtiva + 1) + " de " + total + ": " +
    ((tipos[regra.type] && tipos[regra.type].rotulo) || regra.type || "");
  el("etapa-sub").textContent = state.nome || "—";
  el("btn-etapa-anterior").disabled = state.etapaAtiva === 0;
  el("btn-etapa-proxima").disabled = state.etapaAtiva >= total - 1;

  // Erros desta etapa e os sem campo (ex.: "regra split_column: campo
  // obrigatório Coluna", que o back recusa antes de saber o índice).
  const erros = (state.erros || []).filter((e) => !e.campo ||
    new RegExp("^rules\\." + state.etapaAtiva + "(\\.|$)").test(String(e.campo)));
  const caixa = el("etapa-erros-lista");
  caixa.hidden = !erros.length;
  caixa.innerHTML = erros.length ? "<ul>" + erros.map((e) =>
    "<li>" + (e.campo ? "<b>" + esc(e.campo) + "</b>: " : "") + esc(e.mensagem) + "</li>").join("") +
    "</ul>" : "";
}

export function abrirEtapa(indice) {
  if (!state.nome || indice == null || indice < 0 || indice >= state.regras.length) return;
  state.etapaAtiva = indice;
  mostrarEtapaAtiva();
  const dlg = el("dlg-etapa");
  el("etapa-estado").textContent = el("form-estado").textContent;
  if (!dlg.open) dlg.showModal();
  renderEtapas();
  const primeiro = el("campos-etapas").querySelector(
    '.regra:not([hidden]) :is(input,select,textarea):not([disabled]):not([data-regra-tipo])');
  if (primeiro) primeiro.focus();
}

export function removerRegra(indice) {
  if (indice < 0 || indice >= state.regras.length) return;
  sincronizarTela();
  state.regras.splice(indice, 1);
  // Excluiu a etapa aberta: fecha o pop-up. Excluiu uma anterior: a
  // aberta continua a mesma, uma posição acima.
  if (state.etapaAtiva === indice) state.etapaAtiva = null;
  else if (state.etapaAtiva != null && state.etapaAtiva > indice) state.etapaAtiva -= 1;
  renderFormulario();
  marcarPendente(true);
  agendarSalvar();
}

export function moverRegra(indice, direcao) {
  const destino = indice + direcao;
  if (destino < 0 || destino >= state.regras.length) return;
  sincronizarTela();
  const tmp = state.regras[indice];
  state.regras[indice] = state.regras[destino];
  state.regras[destino] = tmp;
  // A etapa aberta acompanha a troca.
  if (state.etapaAtiva === indice) state.etapaAtiva = destino;
  else if (state.etapaAtiva === destino) state.etapaAtiva = indice;
  renderFormulario();
  marcarPendente(true);
  agendarSalvar();
}

export function adicionarRegra(tipo) {
  if (!state.nome || !state.esquema) {
    mostrarErroGeral("Selecione ou crie uma consulta antes de adicionar etapas.");
    return;
  }
  if (!tipo || !(state.esquema.regras || {})[tipo]) return;
  sincronizarTela();
  state.regras.push({ type: tipo });
  renderFormulario();
  marcarPendente(true);
  agendarSalvar();
  abrirEtapa(state.regras.length - 1);
}

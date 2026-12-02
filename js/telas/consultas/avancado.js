import { dataHora } from "../../nucleo/formatos.js";
import * as FiltroVisual from "../../componentes/filtro-visual.js";
import { el, esc, gruposAvancados, state } from "./contexto.js";
import { idDoCampo } from "./controles.js";

// --- configurações avançadas (pop-up) ----------------------------------

export const ABA_HISTORICO = "historico";

export function renderAbasAvancadas() {
  const nav = el("avancado-abas");
  const grupos = gruposAvancados();
  el("btn-avancado").disabled = !state.nome || !grupos.length;

  if (!grupos.length) {
    nav.innerHTML = "";
    if (el("dlg-avancado").open) el("dlg-avancado").close();
    return;
  }
  if (state.abaAvancada !== ABA_HISTORICO && !grupos.some((g) => g.id === state.abaAvancada)) {
    state.abaAvancada = grupos[0].id;
  }

  const comErro = gruposComErro();
  nav.innerHTML = grupos.map((g) => {
    const ativa = g.id === state.abaAvancada;
    return '<button type="button" role="tab" id="aba-' + esc(g.id) + '" class="aba' +
      (comErro.has(g.id) ? " com-erro" : "") + '" data-aba="' + esc(g.id) + '"' +
      ' aria-selected="' + ativa + '" tabindex="' + (ativa ? "0" : "-1") + '">' +
      esc(g.titulo) + "</button>";
  }).join("") +
    // Histórico: só leitura, depois das abas de configuração.
    '<button type="button" role="tab" id="aba-historico" class="aba aba-historico" data-aba="' + ABA_HISTORICO + '"' +
    ' aria-selected="' + (state.abaAvancada === ABA_HISTORICO) + '" tabindex="-1">Histórico</button>';
  selecionarAba(state.abaAvancada, false);
}

export function selecionarAba(id, focar) {
  state.abaAvancada = id;
  el("avancado-abas").querySelectorAll("[data-aba]").forEach((b) => {
    const ativa = b.dataset.aba === id;
    b.setAttribute("aria-selected", String(ativa));
    b.tabIndex = ativa ? 0 : -1;
    if (ativa && focar) b.focus();
  });
  const historico = id === ABA_HISTORICO;
  el("campos-avancados").hidden = historico;
  el("avancado-historico").hidden = !historico;
  el("campos-avancados").querySelectorAll(":scope > .grupo").forEach((sec) => {
    sec.hidden = sec.dataset.grupo !== id;
  });
  el("campos-avancados").scrollTop = 0;
}

export function abrirAvancado(id) {
  if (!state.nome || !state.esquema || !gruposAvancados().length) return;
  if (id) selecionarAba(id, false);
  el("avancado-sub").textContent = state.nome;
  el("avancado-estado").textContent = el("form-estado").textContent;
  const dlg = el("dlg-avancado");
  if (!dlg.open) dlg.showModal();
  const primeiro = state.abaAvancada === ABA_HISTORICO ? null : el("campos-avancados")
    .querySelector(':scope > .grupo:not([hidden]) :is(input,select,textarea):not([disabled])');
  if (primeiro) primeiro.focus();
}

export function fecharAvancado() {
  const dlg = el("dlg-avancado");
  if (dlg.open) dlg.close();
}

/* Resumo das configurações avançadas no formulário principal: dá contexto
 * sem abrir o pop-up, e cada item leva direto para a aba correspondente. */
export function renderResumoAvancado() {
  const alvo = el("resumo-avancado");
  if (!state.esquema || !state.nome || !gruposAvancados().length) {
    alvo.hidden = true;
    alvo.innerHTML = "";
    return;
  }
  const v = state.valores || {};
  const ids = new Set(gruposAvancados().map((g) => g.id));
  const itens = [];
  const add = (grupo, rotulo, valor) => {
    if (ids.has(grupo)) itens.push([grupo, rotulo, valor]);
  };

  const colunas = Array.isArray(v["output.columns"])
    ? v["output.columns"].filter(Boolean).length
    : String(v["output.columns"] || "").split("\n").filter((x) => x.trim()).length;
  const condicoes = FiltroVisual.contar(state.filtro);
  const operadores = Object.keys(state.filtro || {});

  add("basico", "status", v.enabled === false ? "inativa" : "ativa");
  add("basico", "origem", v.data_source || "—");
  add("window", "janela", textoJanela(v));
  add("filter", "filtro", !operadores.length ? "nenhum"
    : condicoes != null ? condicoes + (condicoes === 1 ? " condição" : " condições")
    : operadores.join(", "));
  add("output", "saída", v["output.file"] || "—");
  add("output", "colunas", String(colunas));
  if (v["compose.base.query"]) {
    const juncoes = Array.isArray(v["compose.joins"]) ? v["compose.joins"].length : 0;
    add("compose", "composição", v["compose.base.query"] + (juncoes ? " + " + juncoes : ""));
  }

  // Chip do histórico: quem alterou por último e quando (abre a aba).
  const ultima = state.historico && state.historico.ultima;
  if (ultima) {
    itens.push([ABA_HISTORICO, "histórico", (ultima.usuario ? ultima.usuario + " · " : "") + dataHora(ultima.ts)]);
  }

  const comErro = gruposComErro();
  alvo.hidden = !itens.length;
  alvo.innerHTML = itens.map(([grupo, rotulo, valor]) =>
    '<button type="button" class="resumo-item' + (comErro.has(grupo) ? " com-erro" : "") +
    (grupo === ABA_HISTORICO ? " resumo-historico" : "") +
    '" data-abrir-aba="' + esc(grupo) + '"><span class="r">' + esc(rotulo) +
    '</span><span class="v">' + esc(valor) + "</span></button>").join("");
}

/* "30 dias", "6 meses", "2 anos". Aceita o formato antigo (só anos). */
export function textoJanela(v) {
  const unidades = { days: ["dia", "dias"], months: ["mês", "meses"], years: ["ano", "anos"] };
  const qtd = v["window.lookback"] != null && v["window.lookback"] !== ""
    ? v["window.lookback"] : v["window.lookback_years"];
  if (qtd == null || qtd === "") return "—";
  const nomes = unidades[v["window.unit"]] || unidades.years;
  return qtd + " " + (Number(qtd) === 1 ? nomes[0] : nomes[1]);
}

/* Descobre a qual grupo um erro pertence: pela chave exata, por prefixo
 * ("output.columns.0" → output.columns) ou pelo primeiro segmento. */
export function grupoDoErro(campo) {
  if (!campo || !state.esquema) return null;
  const c = String(campo);
  for (const grupo of state.esquema.grupos || []) {
    for (const def of grupo.campos || []) {
      if (c === def.chave || c.startsWith(def.chave + ".")) return grupo.id;
    }
  }
  const raiz = c.split(".")[0];
  if (raiz === "rules") return "rules";
  const porId = (state.esquema.grupos || []).find((g) => g.id === raiz);
  return porId ? porId.id : null;
}

export function gruposComErro() {
  const ids = new Set(gruposAvancados().map((g) => g.id));
  const saida = new Set();
  (state.erros || []).forEach((e) => {
    const g = grupoDoErro(e.campo);
    if (g && ids.has(g)) saida.add(g);
  });
  return saida;
}

export function valorDoControle(control) {
  return control.type === "checkbox" ? String(control.checked) : String(control.value);
}

export function aplicarDependencias() {
  if (!state.esquema) return;
  state.esquema.grupos.forEach((grupo) => {
    (grupo.campos || []).forEach((campo) => {
      if (!campo.depende) return;
      const pai = document.getElementById(idDoCampo(campo.depende.campo));
      const bloco = document.getElementById(idDoCampo(campo.chave));
      if (!pai || !bloco) return;
      const wrapper = bloco.closest(".campo");
      if (wrapper) wrapper.hidden = valorDoControle(pai) !== String(campo.depende.valor);
    });
  });
}

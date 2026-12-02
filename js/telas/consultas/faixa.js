import * as consultas from "../../servicos/consultas.js";
import { el, esc, state } from "./contexto.js";

// --- faixa de ações e lista de etapas ---------------------------------

/* Faixa de opções no estilo do Power Query. Os tipos de etapa vêm do
 * esquema; aqui só se decide ícone e em qual grupo cada um aparece.
 * Tipo novo no back-end, sem entrada no mapa, cai em "Outras". */
export const ICONES = {
  split_column: '<rect x="3" y="4" width="18" height="16" rx="2"/><path class="ac" d="M12 4v16"/><path d="M8 10l-2 2 2 2M16 10l2 2-2 2"/>',
  conditional_column: '<path d="M12 3l8 9-8 9-8-9z"/><path class="ac" d="M10 9.5a2 2 0 1 1 2.5 2c-.4.2-.5.5-.5 1V14M12 16.5v.5"/>',
  period_column: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path class="ac" d="M7 14h4M7 17h7"/>',
  date_shift: '<circle cx="11" cy="12" r="7"/><path d="M11 8v4l2.5 2"/><path class="ac" d="M18 5l3 0M21 5l-2-2M21 5l-2 2"/>',
  trim: '<path d="M4 7h16M4 12h10M4 17h13"/><path class="ac" d="M18 10l4 4M22 10l-4 4"/>',
  fillna: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/><rect class="ac ac-cheio" x="10.5" y="10.5" width="9" height="3" rx=".5"/>',
  parse_attribute: '<path d="M3 12V4h8l10 10-8 7z"/><circle class="ac" cx="7.5" cy="8.5" r="1.5"/>',
  melt: '<rect x="3" y="3" width="8" height="8" rx="1"/><path d="M14 4h7M14 7.5h7M14 11h4"/><path class="ac" d="M7 14v3a3 3 0 0 0 3 3h8M15 17l3 3-3 3"/>',
  groupby: '<path d="M18 4H6l7 8-7 8h12"/><path class="ac" d="M21 9v6"/>',
  outra: '<rect x="4" y="4" width="16" height="16" rx="2"/><path class="ac" d="M12 8v8M8 12h8"/>',
};

export const CATEGORIAS = [
  { titulo: "Colunas", tipos: ["split_column", "conditional_column", "period_column", "date_shift"] },
  { titulo: "Valores", tipos: ["trim", "fillna", "parse_attribute"] },
  { titulo: "Tabela", tipos: ["melt", "groupby"], grande: true },
];

export const icone = (tipo) =>
  '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' +
  (ICONES[tipo] || ICONES.outra) + "</svg>";

export function botaoRegra(tipo, def, grande, bloqueado) {
  return '<button type="button" class="bf' + (grande ? " bf-grande" : "") +
    '" data-add-regra="' + esc(tipo) + '"' + (bloqueado ? " disabled" : "") +
    ' title="' + esc(def.ajuda || ("Adicionar etapa: " + (def.rotulo || tipo))) + '">' +
    icone(tipo) + "<span>" + esc(def.rotulo || tipo) + "</span></button>";
}

export function renderFaixa() {
  const alvo = el("botoes-regras");
  if (!alvo) return;
  // Executar (pré-visualizar) vale também em modo leitura; etapas não.
  el("btn-faixa-executar").disabled = !state.nome;
  const semConsulta = !state.nome || Boolean(state.somenteLeitura);

  const esquema = state.esquema || state.esquemaFaixa;
  const tipos = (esquema && esquema.regras) || {};
  const conhecidos = new Set(CATEGORIAS.flatMap((c) => c.tipos));
  const grupos = CATEGORIAS
    .map((c) => Object.assign({}, c, { tipos: c.tipos.filter((t) => tipos[t]) }))
    .concat([{ titulo: "Outras", tipos: Object.keys(tipos).filter((t) => !conhecidos.has(t)) }])
    .filter((c) => c.tipos.length);

  alvo.innerHTML = grupos.map((c, n) => {
    let corpo;
    if (c.grande) {
      corpo = c.tipos.map((t) => botaoRegra(t, tipos[t], true, semConsulta)).join("");
    } else {
      // Botões pequenos empilhados de 3 em 3, como no Power Query.
      const pilhas = [];
      for (let i = 0; i < c.tipos.length; i += 3) pilhas.push(c.tipos.slice(i, i + 3));
      corpo = pilhas.map((p) => '<div class="pilha">' +
        p.map((t) => botaoRegra(t, tipos[t], false, semConsulta)).join("") + "</div>").join("");
    }
    return '<section class="grupo-faixa" aria-labelledby="gf-regras-' + n + '">' +
      '<div class="botoes-faixa">' + corpo + "</div>" +
      '<h2 id="gf-regras-' + n + '" class="rotulo-grupo">' + esc(c.titulo) + "</h2></section>";
  }).join("");
}

/* Os tipos de etapa aparecem na faixa antes de abrir qualquer consulta.
 * A rota de esquema não depende do nome; "-" é só um marcador. */
export async function carregarEsquemaFaixa() {
  try {
    state.esquemaFaixa = await consultas.esquema();
    if (!state.esquema) renderFaixa();
  } catch (_) {
    // Sem esquema agora: os botões aparecem quando uma consulta for aberta.
  }
}

export const CHAVE_FAIXA = "consultas.faixaRecolhida";

export function aplicarFaixaRecolhida(recolhida) {
  el("faixa").classList.toggle("recolhida", recolhida);
  const botao = el("btn-recolher-faixa");
  botao.setAttribute("aria-expanded", String(!recolhida));
  botao.title = recolhida ? "Expandir a faixa de opções" : "Recolher a faixa de opções";
  try { localStorage.setItem(CHAVE_FAIXA, recolhida ? "1" : "0"); } catch (_) { /* sem storage */ }
}

/* Índices das etapas com erro de validação ("rules.2.column" → 2). */
export function etapasComErro() {
  const saida = new Set();
  (state.erros || []).forEach((e) => {
    const m = /^rules\.(\d+)/.exec(String(e.campo || ""));
    if (m) saida.add(Number(m[1]));
  });
  return saida;
}

export function renderEtapas() {
  const alvo = el("etapas");
  if (!alvo) return;
  const tipos = (state.esquema && state.esquema.regras) || {};
  const comErro = etapasComErro();
  const total = state.regras.length;
  alvo.innerHTML = total
    ? state.regras.map((r, i) => {
        const nome = (tipos[r.type] && tipos[r.type].rotulo) || r.type;
        const ativa = el("dlg-etapa").open && state.etapaAtiva === i;
        return '<li class="etapa-linha' + (comErro.has(i) ? " com-erro" : "") +
          (ativa ? " ativa" : "") + '">' +
          '<button type="button" class="etapa-item" data-ir-regra="' + i + '" title="Editar etapa">' +
          '<span class="n">' + (i + 1) + "</span><span class=\"nome\">" + esc(nome) + "</span>" +
          '<span class="engrenagem" aria-hidden="true">⚙</span></button>' +
          '<span class="etapa-acoes">' +
          '<button type="button" class="item-acao" data-mover-etapa="' + i + '" data-dir="-1"' +
          (i === 0 ? " disabled" : "") + ' aria-label="mover etapa ' + (i + 1) + ' para cima" title="Mover para cima">↑</button>' +
          '<button type="button" class="item-acao" data-mover-etapa="' + i + '" data-dir="1"' +
          (i === total - 1 ? " disabled" : "") + ' aria-label="mover etapa ' + (i + 1) + ' para baixo" title="Mover para baixo">↓</button>' +
          '<button type="button" class="item-acao perigo" data-remover-etapa="' + i +
          '" aria-label="excluir etapa ' + (i + 1) + '" title="Excluir etapa">×</button>' +
          "</span></li>";
      }).join("")
    : '<li class="fraco">Nenhuma etapa. Adicione pela faixa de opções.</li>';
}

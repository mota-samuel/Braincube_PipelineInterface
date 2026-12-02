/* Consultas: estado da tela, áreas do formulário e atalhos compartilhados. */
import { esc, porId as el } from "../../nucleo/html.js";

export { el, esc };

export const DEBOUNCE_SALVAR = 900;
export const SELETOR_AJUDA = "[data-chave],[data-regra-campo],[data-filtro],[data-fv-raiz],[data-dv-raiz]";

/* Usado só se o back-end ainda não declarar `avancado` nos grupos. */
export const GRUPOS_AVANCADOS_PADRAO = new Set([
  "basico", "order", "window", "definitions", "rename", "filter", "output", "compose",
]);

export const state = {
  lista: { publicadas: [], rascunhos: [], aviso: null },
  nome: null,
  esquema: null,
  valores: {},
  filtro: {},
  filtroPublicado: {},
  // Editor visual do filtro (js/filtro-visual.js)
  variaveis: [],
  filtroModo: "visual",
  filtroArvore: null,
  regras: [],
  publicado: false,
  alteracoes: [],
  pendente: false,
  edicoes: 0,
  geracao: 0,
  erroFiltro: null,
  timer: null,
  fila: Promise.resolve(false),
  abaAvancada: null,
  etapaAtiva: null,
  esquemaFaixa: null,
  erros: [],
};


// Áreas de formulário: principal e pop-up de configurações avançadas.
export const areas = () => [el("campos"), el("campos-avancados"), el("campos-etapas")].filter(Boolean);
export const qsa = (seletor) => areas().flatMap((a) => Array.from(a.querySelectorAll(seletor)));
export const qs = (seletor) => qsa(seletor)[0] || null;

export function ehAvancado(grupo) {
  if (!grupo || grupo.tipo === "regras") return false;
  return "avancado" in grupo
    ? Boolean(grupo.avancado)
    : GRUPOS_AVANCADOS_PADRAO.has(grupo.id);
}

export function gruposAvancados() {
  return ((state.esquema && state.esquema.grupos) || []).filter(ehAvancado);
}



/* Estado e atalhos compartilhados pelos módulos do Painel. */
import * as G from "../../componentes/graficos.js";
import { compacto, dataBr, numero as num, porcentagem as pct } from "../../nucleo/formatos.js";
import { esc, porId as $ } from "../../nucleo/html.js";

export { $, G, compacto, dataBr, esc, num, pct };

/* ── utilidades ──────────────────────────────────────────────── */

export const ICONE = { ok: "✓", falha: "✕", erro: "✕", executando: "●", nunca: "–" };
export const ROTULO = { ok: "OK", falha: "Falha", erro: "Falha", executando: "Executando", nunca: "Nunca executou" };
export const status = (s) => '<span class="status ' + esc(s) + '"><span class="ico" aria-hidden="true">' +
  esc(ICONE[s] || "•") + "</span>" + esc(ROTULO[s] || s || "-") + "</span>";

/* ── estado local ────────────────────────────────────────────── */

export const estado = {
  dia: "",
  nivel: "",
  busca: "",
  filtroStatus: "",
  datas: [],
  serie: null,
  historico: null,
  duracoes: null,
  eventos: null,
  ultimoEstadoJson: "",
};

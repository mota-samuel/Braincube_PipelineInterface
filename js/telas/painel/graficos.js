import { escolherDia } from "./carregamentos.js";
import { $, G, dataBr, estado } from "./contexto.js";
import { pintarIndicadores } from "./indicadores.js";

/* ── gráficos ────────────────────────────────────────────────── */

export const largura = (id) => Math.max(260, Math.floor($(id).clientWidth));

// Só troca o SVG quando ele muda: a atualização periódica redesenhava
// tudo e tirava o foco do teclado (e o tooltip) da marca selecionada.
export function pintarSe(id, html) {
  const alvo = $(id);
  if (alvo.dataset.html === html) return;
  alvo.dataset.html = html;
  alvo.innerHTML = html;
}

export function pintarSerie() {
  if (!estado.serie) return;
  pintarSe("graf-serie", G.colunasPorDia(estado.serie.dias, {
    largura: largura("graf-serie"), selecionado: estado.dia || (estado.historico && estado.historico.data),
  }));
}

export function pintarLinhaDoTempo() {
  if (!estado.historico) return;
  $("sub-linha").textContent = "Execuções de " + dataBr(estado.historico.data) + " por job";
  pintarSe("graf-linha", G.linhaDoTempo(estado.historico.registros, { largura: largura("graf-linha") }));
}

export function pintarDuracao() {
  if (!estado.duracoes) return;
  const d = estado.duracoes;
  $("sub-duracao").textContent = (d.data ? "Média de " + dataBr(d.data) : "Média de todo o histórico") +
    "; traço do mínimo ao máximo";
  pintarSe("graf-duracao", G.duracaoPorJob(d.jobs, { largura: largura("graf-duracao") }));
}

export function pintarGraficos() {
  pintarIndicadores();
  pintarSerie();
  pintarLinhaDoTempo();
  pintarDuracao();
}

// Clique numa coluna escolhe o dia (se houver registro dele).
$("graf-serie").addEventListener("click", (e) => {
  const coluna = e.target.closest("[data-dia]");
  if (coluna) escolherDia(coluna.dataset.dia);
});
$("graf-serie").addEventListener("keydown", (e) => {
  const coluna = e.target.closest("[data-dia]");
  if (coluna && (e.key === "Enter" || e.key === " ")) {
    e.preventDefault();
    escolherDia(coluna.dataset.dia);
  }
});

export let redimensionar = null;
new ResizeObserver(() => {
  clearTimeout(redimensionar);
  redimensionar = setTimeout(pintarGraficos, 120);
}).observe($("graf-serie"));

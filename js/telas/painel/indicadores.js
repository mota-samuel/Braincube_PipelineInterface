import { $, G, compacto, dataBr, estado, num, pct } from "./contexto.js";
import { largura } from "./graficos.js";
import { textoVazao, vazao } from "./vazao.js";

/* ── indicadores ─────────────────────────────────────────────── */

export function pintarIndicadores() {
  const h = estado.historico || {};
  const registros = h.registros || [];
  const total = Number(h.total) || 0;
  const ok = Number(h.ok) || 0;
  const falhas = Number(h.falhas) || 0;
  const dias = (estado.serie && estado.serie.dias) || [];
  const i = dias.findIndex((d) => d.data === h.data);

  $("kpi-total").textContent = num(total);
  const anterior = i > 0 ? dias[i - 1] : null;
  if (anterior) {
    const delta = total - (anterior.total || 0);
    const sinal = delta > 0 ? "+" : "";
    $("kpi-total-nota").textContent = sinal + num(delta) + " vs " + dataBr(anterior.data).slice(0, 5);
  } else {
    $("kpi-total-nota").textContent = h.data ? "em " + dataBr(h.data) : "";
  }
  $("kpi-total-spark").innerHTML = G.sparkline(dias.map((d) => d.total), {
    destaque: i, largura: Math.max(80, $("kpi-total-spark").clientWidth || 120),
  });

  $("kpi-taxa").textContent = total ? pct(h.pct_ok) : "–";
  $("kpi-taxa-nota").textContent = total ? num(ok) + " de " + num(total) + " sem erro" : "sem execuções no dia";
  $("kpi-taxa-barra").innerHTML = G.segmentada([
    { nome: "OK", valor: ok, cor: "var(--graf-ok)" },
    { nome: "Falhas", valor: falhas, cor: "var(--graf-falha)" },
  ]);

  $("kpi-falha").textContent = num(falhas);
  $("kpi-falha").closest(".indicador").classList.toggle("alerta", falhas > 0);
  const ultimaFalha = registros.filter((r) => r.status !== "ok").sort((a, b) => (b.hora || "").localeCompare(a.hora || ""))[0];
  $("kpi-falha-nota").textContent = ultimaFalha
    ? "Última: " + ultimaFalha.job + " às " + (ultimaFalha.hora || "").slice(0, 5)
    : (total ? "Nenhuma falha no dia" : "");
  $("kpi-falha-nota").title = ultimaFalha && ultimaFalha.erro ? ultimaFalha.erro : "";

  const comDuracao = registros.filter((r) => r.duracao != null);
  if (comDuracao.length) {
    const media = comDuracao.reduce((s, r) => s + Number(r.duracao), 0) / comDuracao.length;
    const maior = comDuracao.reduce((a, b) => (Number(b.duracao) > Number(a.duracao) ? b : a));
    $("kpi-duracao").textContent = G.duracao(media);
    $("kpi-duracao-nota").textContent = "Maior: " + G.duracao(maior.duracao) + " (" + maior.job + ")";
  } else {
    $("kpi-duracao").textContent = "–";
    $("kpi-duracao-nota").textContent = "";
  }

  // Vazão: linhas por segundo de execução, no dia selecionado.
  const v = vazao(registros);
  $("kpi-linhas").textContent = textoVazao(v.porSegundo);
  $("kpi-linhas-nota").textContent = v.execucoes
    ? compacto(v.linhas) + " linhas em " + num(v.execucoes) + (v.execucoes === 1 ? " execução" : " execuções")
    : "";
  $("kpi-linhas-nota").title = v.execucoes ? "tempo de execução somado: " + G.duracao(v.segundos) : "";
}

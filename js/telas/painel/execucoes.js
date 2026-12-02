import { $, G, dataBr, esc, estado, num, status } from "./contexto.js";

/* ── execuções do dia ────────────────────────────────────────── */

export function pintarExecucoes() {
  const h = estado.historico || {};
  const filtro = estado.filtroStatus;
  const linhas = (h.registros || [])
    .filter((r) => !filtro || (filtro === "ok" ? r.status === "ok" : r.status !== "ok"))
    .sort((a, b) => (b.hora || "").localeCompare(a.hora || ""));
  $("sub-execucoes").textContent = h.data
    ? dataBr(h.data) + " · " + (h.registros || []).length + " execuções, mais recentes primeiro" : "";
  $("execucoes").innerHTML = linhas.length
    ? linhas.map((r) => {
        const s = r.status === "ok" ? "ok" : "falha";
        return '<tr title="' + esc(r.erro || "") + '">' +
          '<td class="hora">' + esc(r.hora || "-") + "</td>" +
          '<td class="job-nome">' + esc(r.job || "-") + "</td>" +
          "<td>" + status(s) + "</td>" +
          '<td class="num">' + esc(G.duracao(r.duracao)) + "</td>" +
          '<td class="num">' + (r.linhas == null ? "–" : num(r.linhas)) + "</td>" +
          "</tr>";
      }).join("")
    : '<tr class="vazio-linha"><td colspan="5">Nenhuma execução ' +
      (filtro ? "com esse status " : "") + "neste dia.</td></tr>";
}

document.querySelectorAll(".segmento button").forEach((botao) => {
  botao.addEventListener("click", () => {
    estado.filtroStatus = botao.dataset.status;
    document.querySelectorAll(".segmento button").forEach((b) =>
      b.setAttribute("aria-pressed", String(b === botao)));
    pintarExecucoes();
  });
});

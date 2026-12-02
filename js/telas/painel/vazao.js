/* Vazão do dia: linhas extraídas por segundo de execução.
 * Soma das linhas dividida pela soma das durações, só das execuções que
 * têm as duas medidas (falha não tem linhas; duração zero não divide). */
export function vazao(registros) {
  let linhas = 0;
  let segundos = 0;
  let execucoes = 0;
  (registros || []).forEach((r) => {
    const l = Number(r.linhas);
    const d = Number(r.duracao);
    if (r.linhas == null || r.duracao == null || !Number.isFinite(l) || !Number.isFinite(d) || d <= 0) return;
    linhas += l;
    segundos += d;
    execucoes += 1;
  });
  return { porSegundo: segundos > 0 ? linhas / segundos : null, linhas, segundos, execucoes };
}

/* 8.3 -> "8,3"; 812.4 -> "812"; 15320 -> "15,3 mil" (mesmo estilo do card). */
export function textoVazao(valor) {
  if (valor == null) return "–";
  if (valor < 10) return valor.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  if (valor < 1e4) return Math.round(valor).toLocaleString("pt-BR");
  if (valor < 1e6) return (valor / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mil";
  return (valor / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mi";
}

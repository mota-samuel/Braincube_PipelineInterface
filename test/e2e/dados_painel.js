// Dados de exemplo do Painel: servidos no lugar da API nos e2e (o servidor de
// teste não tem histórico de execuções).
function gerar() {
  const jobsNomes = ["fechamento_mes_mb15", "producao_diaria", "qualidade_linha_j", "energia_horaria", "estoque_turno"];
  const dias = [];
  const base = new Date("2026-12-01T00:00:00");
  for (let i = 13; i >= 0; i--) {
    const d = new Date(base); d.setDate(d.getDate() - i);
    const iso = d.toISOString().slice(0, 10);
    const total = 28 + ((i * 7) % 11);
    const falhas = [0, 2, 0, 1, 0, 0, 4, 0, 1, 0, 0, 2, 0, 1][13 - i];
    dias.push({ data: iso, ok: total - falhas, falhas, total });
  }
  const registros = [];
  let k = 0;
  for (let h = 0; h < 18; h++) {
    jobsNomes.forEach((job, j) => {
      if ((h + j) % (j + 1) !== 0) return;
      const falhou = (h === 6 && j === 2) || (h === 14 && j === 0);
      registros.push({
        hora: String(h).padStart(2, "0") + ":" + String((j * 11 + 3) % 60).padStart(2, "0") + ":" + String(k++ % 60).padStart(2, "0"),
        job, status: falhou ? "falha" : "ok",
        duracao: 4 + ((h * 13 + j * 29) % 90) + (j === 0 ? 120 : 0),
        linhas: falhou ? null : 300 + ((h * 97 + j * 53) % 4000),
        erro: falhou ? "HTTPError 502 Bad Gateway ao consultar mb15/braindata" : null,
      });
    });
  }
  const ok = registros.filter((r) => r.status === "ok").length;
  const historico = {
    data: "2026-12-01", total: registros.length, ok, falhas: registros.length - ok,
    pct_ok: Math.round(ok / registros.length * 1000) / 10, pct_falha: Math.round((registros.length - ok) / registros.length * 1000) / 10,
    registros, datas: dias.map((d) => d.data).reverse(),
  };
  const duracoes = { data: "2026-12-01", jobs: jobsNomes.map((job) => {
    const v = registros.filter((r) => r.job === job).map((r) => r.duracao);
    return { job, execucoes: v.length, media: v.reduce((a, b) => a + b, 0) / v.length, minimo: Math.min(...v), maximo: Math.max(...v), total: v.reduce((a, b) => a + b, 0) };
  }) };
  const estado = {
    agora: "01/12/2026 18:42:10",
    resumo: { total: 6, concluidas: 4, falhas: 1, decorrido: "1min 12s", ativo: true, percentual: 67 },
    consultas: [
      { consulta: "producao_linha_a", estado: "ok", duracao: "12,3s", linhas: 1840 },
      { consulta: "producao_linha_b", estado: "ok", duracao: "9,8s", linhas: 1622 },
      { consulta: "qualidade_brix", estado: "erro", duracao: "3,1s", erro: "HTTPError 502" },
      { consulta: "energia_caldeira", estado: "ok", duracao: "22,0s", linhas: 412 },
      { consulta: "estoque_tanques", estado: "executando", duracao: "14,5s" },
      { consulta: "fechamento_resumo", estado: "pendente", duracao: "-" },
    ],
    jobs: [
      { nome: "fechamento_mes_mb15", situacao: "falha", ultimo: "01/12 14:03", duracao: "2min 41s", erro: "HTTPError 502 Bad Gateway ao consultar mb15/braindata", proxima: "02/12 06:00", faltam: "em 11h 17min", consultas: ["a", "b", "c"] },
      { nome: "producao_diaria", situacao: "executando", ultimo: "01/12 18:41", duracao: "1min 12s", proxima: "01/12 19:00", faltam: "em 17min", consultas: ["a", "b", "c", "d", "e", "f"] },
      { nome: "qualidade_linha_j", situacao: "ok", ultimo: "01/12 18:00", duracao: "48,2s", proxima: "01/12 21:00", faltam: "em 2h 17min", consultas: ["a", "b"] },
      { nome: "energia_horaria", situacao: "ok", ultimo: "01/12 18:00", duracao: "21,7s", proxima: "01/12 19:00", faltam: "em 17min", consultas: ["a"] },
      { nome: "estoque_turno", situacao: "nunca", ultimo: "-", duracao: "-", proxima: "01/12 22:00", faltam: "em 3h 17min", consultas: ["a", "b", "c", "d"] },
    ],
  };
  const eventos = { data: "2026-12-01", total: 6, truncado: false, niveis: ["INFO", "WARNING", "ERROR"], eventos: [
    { hora: "18:41:02", nivel: "INFO", consulta: "producao_linha_a", mensagem: "1840 linhas gravadas em producao_linha_a.csv" },
    { hora: "18:40:51", nivel: "ERROR", consulta: "qualidade_brix", mensagem: "HTTPError 502 Bad Gateway" },
    { hora: "18:40:12", nivel: "WARNING", consulta: "energia_caldeira", mensagem: "Variável mb15/d1500231 sem dados na janela" },
    { hora: "18:40:00", nivel: "INFO", consulta: "", mensagem: "Job producao_diaria iniciado (6 consultas)" },
    { hora: "14:03:41", nivel: "ERROR", consulta: "fechamento_resumo", mensagem: "Falha após 3 tentativas" },
    { hora: "06:00:00", nivel: "INFO", consulta: "", mensagem: "Tick iniciado" },
  ] };
  return { serie: { dias }, historico, duracoes, estado, eventos };
}
module.exports = { gerar };

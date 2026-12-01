/* Rodapé da pré-visualização: tamanho da consulta, tempo por etapa e CPU.
 *
 * Recebe `metricas` (medidas pelo back na execução) e a duração total que o
 * usuário esperou, e devolve o HTML do rodapé. Função pura: testada em
 * test/unit/metricas-preview.test.js.
 */
(function () {
  "use strict";

  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"]/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]
  ));
  const num = (n, casas = 0) => Number(n).toLocaleString("pt-BR", {
    minimumFractionDigits: casas, maximumFractionDigits: casas,
  });

  function bytes(n) {
    if (n == null || Number.isNaN(Number(n))) return null;
    const v = Number(n);
    if (v < 1024) return num(v) + " B";
    if (v < 1024 * 1024) return num(v / 1024, v < 10 * 1024 ? 1 : 0) + " KB";
    if (v < 1024 * 1024 * 1024) return num(v / 1024 / 1024, 1) + " MB";
    return num(v / 1024 / 1024 / 1024, 2) + " GB";
  }

  function segundos(s) {
    if (s == null || Number.isNaN(Number(s))) return "-";
    const v = Number(s);
    if (v < 1) return num(v * 1000) + " ms";
    if (v < 60) return num(v, 1) + " s";
    return Math.floor(v / 60) + " min " + Math.round(v % 60) + " s";
  }

  // Etapas na ordem em que acontecem; cores validadas para daltonismo.
  const ETAPAS = [
    { chave: "braincube", nome: "Braincube", cor: "#2563c9", dica: "consulta à API do Braincube (inclui espera pela rede)" },
    { chave: "leitura", nome: "Leitura dos CSVs", cor: "#2563c9", dica: "leitura dos CSVs das consultas de origem" },
    { chave: "processamento", nome: "Processamento", cor: "#0b8068", dica: "montar a tabela, renomear e aplicar as etapas" },
    { chave: "gravacao", nome: "Gravação", cor: "#8250df", dica: "gravar o CSV" },
  ];

  function montar(metricas, duracaoTotal) {
    if (!metricas) return "";
    const m = metricas;
    const total = Number(duracaoTotal) > 0 ? Number(duracaoTotal) : Number(m.total_s) || 0;
    const etapas = ETAPAS
      .filter((e) => m.etapas_s && m.etapas_s[e.chave] != null)
      .map((e) => Object.assign({ valor: Number(m.etapas_s[e.chave]) }, e));
    const medido = etapas.reduce((s, e) => s + e.valor, 0);
    const outros = Math.max(0, total - medido);
    if (outros >= 0.05) {
      etapas.push({ chave: "outros", nome: "Preparo", cor: "#8c959f", valor: outros,
        dica: "validar a consulta, iniciar a execução e ler o resultado" });
    }

    // ── tamanho
    const tamanho = [];
    if (m.linhas != null) {
      tamanho.push("<b>" + num(m.linhas) + "</b> linhas × <b>" + num(m.colunas || 0) + "</b> colunas");
    }
    if (m.registros_origem != null && m.registros_origem !== m.linhas) {
      tamanho.push(num(m.registros_origem) + " registros na origem");
    }
    if (m.bytes_recebidos != null) tamanho.push("<b>" + bytes(m.bytes_recebidos) + "</b> recebidos do Braincube");
    if (m.csv_bytes != null) tamanho.push("CSV de <b>" + bytes(m.csv_bytes) + "</b>");

    // ── tempo
    const barra = total > 0 && etapas.length
      ? '<div class="pm-barra" role="img" aria-label="' + esc(etapas.map((e) => e.nome + " " + segundos(e.valor)).join(", ")) + '">' +
        etapas.filter((e) => e.valor > 0).map((e) =>
          '<i style="flex:' + e.valor.toFixed(4) + ";background:" + e.cor + '" title="' +
          esc(e.nome + ": " + segundos(e.valor) + " — " + e.dica) + '"></i>').join("") + "</div>"
      : "";
    const legenda = etapas.map((e) =>
      '<span title="' + esc(e.dica) + '"><i style="background:' + e.cor + '"></i>' + esc(e.nome) +
      " <b>" + segundos(e.valor) + "</b></span>").join("");

    // ── processamento
    const cpu = Number(m.cpu_s);
    const pctCpu = total > 0 && !Number.isNaN(cpu) ? Math.min(100, Math.round((cpu / total) * 100)) : null;

    return '<div class="pm-grupo"><span class="pm-rotulo">Tamanho</span>' +
        '<span class="pm-valores">' + tamanho.map((t) => "<span>" + t + "</span>").join("") + "</span></div>" +
      '<div class="pm-grupo pm-tempo"><span class="pm-rotulo">Tempo</span>' +
        '<span class="pm-valores"><span><b>' + segundos(total) + "</b> no total</span>" + legenda + "</span>" + barra + "</div>" +
      '<div class="pm-grupo"><span class="pm-rotulo">Processamento</span>' +
        '<span class="pm-valores"><span title="Tempo em que o processador trabalhou nesta consulta; o restante foi espera pela rede e pelo disco.">' +
        "CPU <b>" + segundos(cpu) + "</b>" + (pctCpu != null ? " (" + pctCpu + "% do tempo)" : "") + "</span>" +
        (m.memoria_bytes != null ? "<span title=\"Memória ocupada pela tabela final antes de gravar o CSV.\">memória dos dados: <b>" + bytes(m.memoria_bytes) + "</b></span>" : "") +
        "</span></div>";
  }

  window.MetricasPreview = { montar, bytes, segundos };
})();

// Gráficos do Painel: SVG gerado por funções puras.
const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { carregar } = require("./carregar");

const G = carregar("js/graficos.js").Graficos;
const contar = (svg, re) => (svg.match(re) || []).length;
const DIAS = [
  { data: "2026-11-29", ok: 10, falhas: 0, total: 10 },
  { data: "2026-11-30", ok: 8, falhas: 2, total: 10 },
  { data: "2026-12-01", ok: 0, falhas: 0, total: 0 },
];

describe("escala do eixo", () => {
  test("marcações inteiras que cobrem o máximo", () => {
    for (const max of [1, 7, 10, 38, 123, 999]) {
      const m = G.marcas(max);
      assert.equal(m[0], 0);
      assert.ok(m[m.length - 1] >= max, `${max}: ${m}`);
      assert.ok(m.every(Number.isInteger));
      assert.ok(m.length <= 7, `${max}: ${m}`);
    }
  });
});

describe("execuções por dia", () => {
  test("uma coluna por dia, com dica e dia clicável", () => {
    const svg = G.colunasPorDia(DIAS, { largura: 600, selecionado: "2026-11-30" });
    assert.equal(contar(svg, /class="graf-marca graf-coluna/g), 3);
    assert.match(svg, /data-dia="2026-11-30"/);
    assert.match(svg, /graf-coluna ativo/);
    assert.match(svg, /data-tip="30\/11 \(selecionado\)\nExecuções\|10\nOK\|8\nFalhas\|2\nSucesso\|80%"/);
  });

  test("falha só aparece quando houve falha", () => {
    const svg = G.colunasPorDia([DIAS[0]], { largura: 400 });
    assert.doesNotMatch(svg, /graf-falha/);
    assert.match(G.colunasPorDia([DIAS[1]], { largura: 400 }), /var\(--graf-falha\)/);
  });

  test("sem dados mostra aviso em vez de gráfico", () => {
    assert.match(G.colunasPorDia([]), /graf-vazio/);
    assert.match(G.colunasPorDia(null), /graf-vazio/);
  });

  test("rótulos do eixo não se sobrepõem em tela estreita", () => {
    const dias = Array.from({ length: 14 }, (_, i) => ({ data: "2026-11-" + String(i + 10).padStart(2, "0"), ok: i, falhas: 0, total: i }));
    const svg = G.colunasPorDia(dias, { largura: 300, selecionado: dias[13].data });
    const xs = [...svg.matchAll(/<text class="graf-eixo(?: forte)?" x="([\d.]+)" y="[\d.]+" text-anchor="middle">/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
    assert.ok(xs.length >= 2);
    xs.slice(1).forEach((x, i) => assert.ok(x - xs[i] >= 40, `rótulos a ${x - xs[i]}px`));
  });

  test("nomes vindos da API são escapados", () => {
    const svg = G.colunasPorDia([{ data: '"><script>', ok: 1, falhas: 0, total: 1 }]);
    assert.doesNotMatch(svg, /<script>/);
  });
});

describe("linha do tempo", () => {
  const REG = [
    { hora: "06:00:00", job: "b", status: "ok", duracao: 12, linhas: 100 },
    { hora: "12:30:00", job: "a", status: "falha", duracao: 3, erro: "HTTP 502" },
    { hora: "18:00:00", job: "a", status: "ok", duracao: 4, linhas: 0 },
  ];

  test("um ponto por execução, falha com marcador próprio", () => {
    const svg = G.linhaDoTempo(REG, { largura: 600 });
    assert.equal(contar(svg, /class="graf-marca graf-ponto"/g), 3);
    assert.equal(contar(svg, /M-4,-4L4,4/g), 1);
    assert.match(svg, /Erro\|HTTP 502/);
  });

  test("hora vira posição no dia (meio-dia no centro do eixo)", () => {
    const svg = G.linhaDoTempo([{ hora: "12:00:00", job: "x", status: "ok" }], { largura: 600 });
    const esq = Number(/<line class="graf-grade" x1="([\d.]+)"/.exec(svg)[1]);
    const x = Number(/<circle cx="([\d.]+)"/.exec(svg)[1]);
    const fim = 600 - 12;
    assert.ok(Math.abs(x - (esq + (fim - esq) / 2)) < 1);
  });

  test("execuções muito próximas viram uma faixa com resumo, sem pontos sobrepostos", () => {
    // job a cada 5 min das 08:00 às 10:00, com uma falha às 09:00; outro job isolado
    const rapidos = Array.from({ length: 25 }, (_, i) => {
      const min = 8 * 60 + i * 5;
      const hora = String(Math.floor(min / 60)).padStart(2, "0") + ":" + String(min % 60).padStart(2, "0") + ":00";
      return { hora, job: "dados rapidos", status: hora === "09:00:00" ? "falha" : "ok", duracao: 2, linhas: 10 };
    });
    const svg = G.linhaDoTempo(rapidos.concat([{ hora: "15:00:00", job: "mensal", status: "ok", duracao: 30 }]), { largura: 500 });
    assert.equal(contar(svg, /class="graf-marca graf-grupo"/g), 1);
    assert.equal(contar(svg, /class="graf-marca graf-ponto"/g), 1);  // só o mensal
    assert.equal(contar(svg, /M-4,-4L4,4/g), 1);                     // a falha continua visível
    assert.match(svg, /data-tip="dados rapidos · 08:00 às 10:00\nExecuções\|25\nOK\|24\nFalhas\|1/);
    assert.match(svg, /Última falha\|09:00/);
    // o × da falha vem depois da faixa, então fica por cima dela
    assert.ok(svg.indexOf("M-4,-4") > svg.indexOf('rx="5" fill="var(--graf-ok)"'));
  });

  test("em tela larga, execuções espaçadas continuam como pontos", () => {
    const horas = ["02:00:00", "06:00:00", "10:00:00"].map((hora) => ({ hora, job: "j", status: "ok" }));
    const svg = G.linhaDoTempo(horas, { largura: 800 });
    assert.equal(contar(svg, /graf-ponto"/g), 3);
    assert.equal(contar(svg, /graf-grupo"/g), 0);
  });

  test("dia sem execuções mostra aviso", () => {
    assert.match(G.linhaDoTempo([]), /graf-vazio/);
  });
});

describe("duração por job", () => {
  test("ordena da maior média para a menor e mostra o valor", () => {
    const svg = G.duracaoPorJob([
      { job: "curto", media: 5, minimo: 4, maximo: 6, execucoes: 2, total: 10 },
      { job: "longo", media: 125, minimo: 100, maximo: 150, execucoes: 2, total: 250 },
    ], { largura: 500 });
    assert.ok(svg.indexOf(">longo<") < svg.indexOf(">curto<"));
    assert.match(svg, /2 min 5 s/);
    assert.match(svg, /data-tip="longo\nMédia\|2 min 5 s/);
  });
});

describe("apoios", () => {
  test("duração legível", () => {
    assert.equal(G.duracao(9.5), "9,5 s");
    assert.equal(G.duracao(125), "2 min 5 s");
    assert.equal(G.duracao(3720), "1 h 2 min");
    assert.equal(G.duracao(null), "-");
  });

  test("sparkline precisa de ao menos dois pontos", () => {
    assert.equal(G.sparkline([3]), "");
    assert.match(G.sparkline([1, 2, 3], { destaque: 1 }), /<polyline/);
  });

  test("barra segmentada ignora partes zeradas", () => {
    const html = G.segmentada([{ nome: "OK", valor: 3, cor: "g" }, { nome: "Falhas", valor: 0, cor: "r" }]);
    assert.equal(contar(html, /<i /g), 1);
    assert.match(G.segmentada([{ nome: "OK", valor: 0, cor: "g" }]), /vazia/);
  });
});

// Rodapé da pré-visualização: tamanho, tempo por etapa e CPU.
const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { carregar } = require("./carregar");

const MP = carregar("js/metricas-preview.js").MetricasPreview;
const M = {
  total_s: 2.6, cpu_s: 0.65,
  etapas_s: { braincube: 2.1, processamento: 0.4, gravacao: 0.1 },
  bytes_recebidos: 1258291, registros_origem: 16, linhas: 688, colunas: 4,
  memoria_bytes: 215040, csv_bytes: 46080,
};
const texto = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("formatos", () => {
  test("bytes em B, KB, MB", () => {
    assert.equal(MP.bytes(512), "512 B");
    assert.equal(MP.bytes(5120), "5,0 KB");
    assert.equal(MP.bytes(46080), "45 KB");
    assert.equal(MP.bytes(215040), "210 KB");
    assert.equal(MP.bytes(1258291), "1,2 MB");
    assert.equal(MP.bytes(null), null);
  });
  test("segundos em ms, s e min", () => {
    assert.equal(MP.segundos(0.045), "45 ms");
    assert.equal(MP.segundos(2.8), "2,8 s");
    assert.equal(MP.segundos(125), "2 min 5 s");
  });
});

describe("rodapé", () => {
  test("mostra tamanho, tempo por etapa e CPU", () => {
    const t = texto(MP.montar(M, 2.8));
    assert.match(t, /688 linhas × 4 colunas/);
    assert.match(t, /16 registros na origem/);
    assert.match(t, /1,2 MB recebidos do Braincube/);
    assert.match(t, /CSV de 45 KB/);
    assert.match(t, /2,8 s no total/);
    assert.match(t, /Braincube 2,1 s/);
    assert.match(t, /Processamento 400 ms/);
    assert.match(t, /Gravação 100 ms/);
    assert.match(t, /Preparo 200 ms/);          // 2,8 esperado - 2,6 medido
    assert.match(t, /CPU 650 ms \(23% do tempo\)/);
    assert.match(t, /memória dos dados: 210 KB/);
  });

  test("composição: sem bytes do Braincube, com leitura dos CSVs", () => {
    const t = texto(MP.montar({ ...M, bytes_recebidos: null, etapas_s: { leitura: 0.2, processamento: 0.1, gravacao: 0.05 } }, 0.35));
    assert.doesNotMatch(t, /recebidos do Braincube/);
    assert.match(t, /Leitura dos CSVs 200 ms/);
    assert.doesNotMatch(t, /Preparo/);
  });

  test("barra proporcional às etapas", () => {
    const html = MP.montar(M, 2.6);
    const flex = [...html.matchAll(/flex:([\d.]+)/g)].map((m) => Number(m[1]));
    assert.deepEqual(flex, [2.1, 0.4, 0.1]);
  });

  test("sem métricas (back antigo) não mostra nada", () => {
    assert.equal(MP.montar(null, 2), "");
    assert.equal(MP.montar(undefined), "");
  });
});

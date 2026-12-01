// Busca e leitura de códigos do seletor de definitions.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { carregar } = require("./carregar");

const DV = carregar("js/definicoes-visual.js").DefinicoesVisual;
const VARS = [
  { codigo: "mb15/d1500191", nome: "OEE - Fechamento Dia Ajinomoto - Linha O" },
  { codigo: "mb15/d1500002", nome: "Timestamp" },
  { codigo: "mb15/d1500218", nome: "OEE - Check Weigher - Mensal - Linha O" },
  { codigo: "mb15/d9", nome: "Pressão da Linha J" },
];

test("sem busca devolve tudo", () => assert.equal(DV.filtrar(VARS, "  ").length, 4));
test("todos os termos precisam aparecer, em qualquer ordem", () => {
  assert.deepEqual(DV.filtrar(VARS, "linha o oee").map((v) => v.codigo), ["mb15/d1500191", "mb15/d1500218"]);
  assert.deepEqual(DV.filtrar(VARS, "mensal oee").map((v) => v.codigo), ["mb15/d1500218"]);
});
test("ignora acento e maiúsculas", () => {
  assert.deepEqual(DV.filtrar(VARS, "PRESSAO").map((v) => v.codigo), ["mb15/d9"]);
});
test("busca pelo código", () => {
  assert.deepEqual(DV.filtrar(VARS, "d1500002").map((v) => v.nome), ["Timestamp"]);
});
test("lerCodigos tira vazios, espaços e repetidos, mantendo a ordem", () => {
  assert.deepEqual(DV.lerCodigos({ value: " mb15/d2\r\n\nmb15/d1\nmb15/d2\n" }), ["mb15/d2", "mb15/d1"]);
});

test("termo curto vale só no início de palavra", () => {
  const vars = [
    { codigo: "mb15/d1", nome: "OEE - Fechamento Dia Ajinomoto - Linha J" },
    { codigo: "mb15/d2", nome: "OEE - Fechamento Dia Ajinomoto - Linha K" },
  ];
  assert.deepEqual(DV.filtrar(vars, "oee linha j").map((v) => v.codigo), ["mb15/d1"]);
});

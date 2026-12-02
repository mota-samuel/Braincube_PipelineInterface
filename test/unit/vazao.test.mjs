import { test } from "node:test";
import assert from "node:assert/strict";
import { textoVazao, vazao } from "../../js/telas/painel/vazao.js";

test("vazão soma linhas e durações das execuções completas", () => {
  const v = vazao([
    { linhas: 1000, duracao: 10 },
    { linhas: 500, duracao: 5 },
    { linhas: null, duracao: 3 },   // falha
    { linhas: 200, duracao: 0 },    // sem duração útil
    { linhas: 50 },
  ]);
  assert.equal(v.porSegundo, 100);
  assert.equal(v.linhas, 1500);
  assert.equal(v.execucoes, 2);
  assert.equal(vazao([]).porSegundo, null);
});

test("texto da vazão", () => {
  assert.equal(textoVazao(null), "–");
  assert.equal(textoVazao(8.34), "8,3");
  assert.equal(textoVazao(812.4), "812");
  assert.equal(textoVazao(8120), "8.120");
  assert.equal(textoVazao(15320), "15,3 mil");
});

// Consultas: árvore de pastas (montar, contar, buscar).
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { ancestrais, montarArvore, profundidade } from "../../js/telas/consultas/arvore.js";

const PASTAS = ["Mensal", "Mensal/OEE", "Diário", "Vazia"];
const ITENS = [
  { nome: "oee_mes", pasta: "Mensal/OEE" }, { nome: "perdas_mes", pasta: "Mensal" },
  { nome: "oee_dia", pasta: "Diário" }, { nome: "paradas", pasta: "" },
];

describe("árvore", () => {
  test("pastas ordenadas, consultas no lugar e contagem recursiva", () => {
    const raiz = montarArvore(PASTAS, ITENS);
    assert.deepEqual(raiz.pastas.map((p) => p.nome), ["Diário", "Mensal", "Vazia"]);
    assert.deepEqual(raiz.consultas.map((c) => c.nome), ["paradas"]);
    const mensal = raiz.pastas.find((p) => p.nome === "Mensal");
    assert.equal(mensal.total, 2);
    assert.equal(mensal.pastas[0].caminho, "Mensal/OEE");
    assert.equal(raiz.total, 4);
  });

  test("pasta citada só pela consulta também aparece (com os ancestrais)", () => {
    const raiz = montarArvore([], [{ nome: "x", pasta: "A/B" }]);
    assert.equal(raiz.pastas[0].caminho, "A");
    assert.equal(raiz.pastas[0].pastas[0].caminho, "A/B");
  });

  test("busca sem acento filtra consultas e esconde pastas sem resultado", () => {
    const raiz = montarArvore(PASTAS, ITENS, "OEE");
    assert.deepEqual(raiz.pastas.map((p) => p.nome), ["Diário", "Mensal"]);
    assert.equal(raiz.consultas.length, 0);
    const porPasta = montarArvore(PASTAS, ITENS, "diario");  // nome da pasta casa: mostra o conteúdo
    assert.deepEqual(porPasta.pastas.map((p) => p.nome), ["Diário"]);
    assert.equal(porPasta.pastas[0].consultas[0].nome, "oee_dia");
  });

  test("apoios", () => {
    assert.deepEqual(ancestrais("a/b/c"), ["a", "a/b", "a/b/c"]);
    assert.deepEqual(ancestrais(""), []);
    assert.equal(profundidade("a/b"), 2);
    assert.equal(profundidade(""), 0);
  });
});

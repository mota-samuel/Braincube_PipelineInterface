import { test } from "node:test";
import assert from "node:assert/strict";
import { formatoDaExtensao, trocarExtensao, tamanhoLegivel, FORMATOS, ROTULOS, TIPOS_SALVAR } from "../../js/telas/consultas/tipo-arquivo.js";

test("tipo pela extensão", () => {
  assert.equal(formatoDaExtensao("Mensal/oee.XLSX"), "xlsx");
  assert.equal(formatoDaExtensao("oee"), null);
  assert.equal(formatoDaExtensao("a.b/oee"), null);
});

test("trocar extensão mantém pasta e separador", () => {
  assert.equal(trocarExtensao("Mensal/oee.csv", "xlsx"), "Mensal/oee.xlsx");
  assert.equal(trocarExtensao("Mensal\\oee.json", "sql"), "Mensal\\oee.sql");
  assert.equal(trocarExtensao("oee", "parquet"), "oee.parquet");
  assert.equal(trocarExtensao("oee.v2.txt", "csv"), "oee.v2.txt.csv");
  assert.equal(trocarExtensao("", "csv"), "");
});

test("todo formato tem rótulo e tipo para salvar", () => {
  FORMATOS.forEach((f) => { assert.ok(ROTULOS[f]); assert.ok(TIPOS_SALVAR[f]); });
  assert.equal(tamanhoLegivel(512), "512 B");
  assert.equal(tamanhoLegivel(2048), "2,0 KB");
  assert.equal(tamanhoLegivel(3 * 1024 * 1024), "3,0 MB");
});

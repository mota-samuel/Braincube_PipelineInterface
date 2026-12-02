// Núcleo do front: formatos pt-BR, escape de HTML e query string.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import * as F from "../../js/nucleo/formatos.js";
import { esc } from "../../js/nucleo/html.js";
import { query, base } from "../../js/nucleo/http.js";
import { ehAdmin, ehDesenvolvedor } from "../../js/nucleo/sessao.js";

describe("formatos", () => {
  test("datas", () => {
    assert.equal(F.dataBr("2026-12-01"), "01/12/2026");
    assert.equal(F.dataBr("2026-12-01T10:00:00"), "01/12/2026");
    assert.equal(F.dataBr(null, "-"), "-");
    assert.equal(F.diaMes("2026-12-01"), "01/12");
  });
  test("números", () => {
    assert.equal(F.numero(1234), "1.234");
    assert.equal(F.numero(null), "–");
    assert.equal(F.numero(2.5, 1), "2,5");
    assert.equal(F.porcentagem(97.62), "97,6%");
    assert.equal(F.compacto(48_900), "48,9 mil");
    assert.equal(F.compacto(2_500_000), "2,5 mi");
  });
  test("durações", () => {
    assert.equal(F.duracao(9.5), "9,5 s");
    assert.equal(F.duracao(125), "2 min 5 s");
    assert.equal(F.duracao(3720), "1 h 2 min");
    assert.equal(F.duracaoCurta(0.045), "45 ms");
    assert.equal(F.duracaoCurta(2.8), "2,8 s");
  });
  test("bytes", () => {
    assert.equal(F.bytes(512), "512 B");
    assert.equal(F.bytes(46080), "45 KB");
    assert.equal(F.bytes(1258291), "1,2 MB");
  });
});

describe("html e http", () => {
  test("esc neutraliza marcação", () => {
    assert.equal(esc('<img src=x onerror="a">&'), "&lt;img src=x onerror=&quot;a&quot;&gt;&amp;");
    assert.equal(esc(null), "");
  });
  test("query ignora vazios e codifica", () => {
    assert.equal(query({ dia: "", nivel: "INFO", mb: "mb 15" }), "?nivel=INFO&mb=mb+15");
    assert.equal(query({}), "");
  });
  test("base usa o ETL_API do config.js", () => {
    globalThis.ETL_API = "http://api:8765/";
    assert.equal(base(), "http://api:8765/api/v1");
    delete globalThis.ETL_API;
    assert.equal(base(), "/api/v1");
  });
  test("papéis", () => {
    assert.ok(ehAdmin("admin") && ehAdmin("desenvolvedor") && !ehAdmin("usuario"));
    assert.ok(ehDesenvolvedor("desenvolvedor") && !ehDesenvolvedor("admin"));
  });
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { resumo } from "../../js/telas/configuracao/testes.js";

test("resumo do resultado dos testes", () => {
  assert.match(resumo({ situacao: "nunca" }), /Nenhuma execução/);
  assert.match(resumo({ situacao: "ok", total: 664, passaram: 662, pulados: 2, duracao_s: 102, fim: "2026-12-02T13:09:52", usuario: "dev" }),
    /^Tudo certo: 662 de 664 passaram, 2 pulados em 1 min 42 s/);
  assert.match(resumo({ situacao: "falhou", total: 3, passaram: 1, falhas: 2, erros: 0, duracao_s: 5 }), /^2 falhas\. 1 de 3 passaram/);
  assert.match(resumo({ situacao: "erro", erro: "o pytest não está instalado" }), /não rodaram: o pytest não está instalado/);
});

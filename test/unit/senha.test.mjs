import { test } from "node:test";
import assert from "node:assert/strict";
import { avaliarSenha, senhaValida, textoMotivo } from "../../js/nucleo/senha.js";

test("regras de senha iguais às do back", () => {
  assert.equal(senhaValida("OpEx@123"), true);
  assert.equal(senhaValida("Senha_123"), true);           // sublinhado conta como símbolo
  assert.equal(senhaValida("Ação1234"), false);           // acento não é símbolo
  assert.equal(senhaValida("abc!1234"), false);
  const faltam = avaliarSenha("abc").filter((r) => !r.ok).map((r) => r.id);
  assert.deepEqual(faltam, ["tamanho", "maiuscula", "numero", "simbolo"]);
});

test("motivo da troca", () => {
  assert.match(textoMotivo({ motivo: "primeiro_acesso" }), /Primeiro acesso/);
  assert.match(textoMotivo({ motivo: "expirada" }), /venceu/);
  assert.equal(textoMotivo({ dias_restantes: 1 }), "Sua senha vale por mais 1 dia.");
});

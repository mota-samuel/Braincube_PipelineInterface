import { test } from "node:test";
import assert from "node:assert/strict";
import { estadoHttps } from "../../js/telas/configuracao/https.js";

test("estado do HTTPS na tela", () => {
  assert.deepEqual(estadoHttps(null), { tipo: "neutro", texto: "Sem certificado: o painel está em HTTP." });
  const erro = estadoHttps({ ativo: false, erro: "senha do certificado incorreta" });
  assert.equal(erro.tipo, "erro");
  assert.match(erro.texto, /senha do certificado incorreta\. O painel está em HTTP/);
  const ok = estadoHttps({ ativo: true, certificado: { para: "painel.empresa.local", valido_ate: "2027-12-02T10:00:00+00:00", dias_restantes: 365 } });
  assert.equal(ok.tipo, "ok");
  assert.match(ok.texto, /^HTTPS ativo · certificado para painel\.empresa\.local · válido até 02\/12\/2027$/);
  const logo = estadoHttps({ ativo: true, certificado: { para: "x", valido_ate: "2026-12-12T10:00:00+00:00", dias_restantes: 10, vence_logo: true } });
  assert.equal(logo.tipo, "aviso");
  assert.match(logo.texto, /vence em 10 dias/);
  assert.match(estadoHttps({ ativo: true, certificado: { para: "x", autoassinado: true } }).texto, /autoassinado/);
  assert.equal(estadoHttps({ ativo: true, certificado: { para: "x", vencido: true } }).tipo, "erro");
});

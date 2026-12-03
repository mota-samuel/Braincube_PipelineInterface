import { test } from "node:test";
import assert from "node:assert/strict";
import { textosRecursos } from "../../js/telas/painel/recursos.js";

test("textos do cartão de recursos", () => {
  const t = textosRecursos({ cpu_pct: 12.5, nucleos: 4, memoria_bytes: 512 * 2 ** 20, memoria_total_bytes: 16 * 2 ** 30,
    memoria_pct: 3.1, maquina_memoria_pct: 40, threads: 7, iniciado_em: "2026-12-03T08:00:00" });
  assert.equal(t.cpu, "12,5%");
  assert.equal(t.cpuNota, "da máquina · 4 núcleos");
  assert.equal(t.mem, "512,0 MB");
  assert.equal(t.memNota, "3,1% dos 16,00 GB · máquina em 40%");
  assert.match(t.rodape, /^No ar desde 03\/12\/2026, 08:00 · 7 threads$/);
  const vazio = textosRecursos(null);
  assert.equal(vazio.cpu, "–");
  assert.equal(vazio.mem, "–");
});

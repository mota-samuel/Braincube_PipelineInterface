// Agenda: texto de agendamento (montar, decompor, descrever).
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { decomporSchedule, montarSchedule, rotuloSchedule } from "../../js/telas/agenda/agendamento.js";

describe("montar", () => {
  test("cada tipo", () => {
    assert.equal(montarSchedule({ tipo: "daily", hora: "08:00" }), "daily 08:00");
    assert.equal(montarSchedule({ tipo: "weekly", diaSemana: "tue", hora: "06:30" }), "weekly tue 06:30");
    assert.equal(montarSchedule({ tipo: "monthly", diaMes: "1", hora: "07:00" }), "monthly 1 07:00");
    assert.equal(montarSchedule({ tipo: "every", intervalo: "30" }), "every 30 minutes");
  });
  test("recusa valores inválidos", () => {
    assert.throws(() => montarSchedule({ tipo: "every", intervalo: "0" }), /intervalo/);
    assert.throws(() => montarSchedule({ tipo: "daily", hora: "8h" }), /horário/);
    assert.throws(() => montarSchedule({ tipo: "monthly", diaMes: "32", hora: "07:00" }), /dia do mês/);
  });
});

describe("decompor e descrever", () => {
  test("ida e volta", () => {
    for (const texto of ["daily 08:00", "weekly tue 06:30", "monthly 1 07:00", "every 30 minutes"]) {
      const d = decomporSchedule(texto);
      assert.equal(montarSchedule(d), texto);
    }
  });
  test("rótulos em português", () => {
    assert.equal(rotuloSchedule("weekly tue 06:30"), "toda terça às 06:30");
    assert.equal(rotuloSchedule("every 15 minutes"), "a cada 15 min");
    assert.equal(rotuloSchedule("cron estranho"), "cron estranho");
  });
});

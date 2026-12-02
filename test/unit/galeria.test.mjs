import { test } from "node:test";
import assert from "node:assert/strict";
import { proximo } from "../../js/telas/login/galeria.js";

test("galeria volta ao primeiro depois do último", () => {
  assert.equal(proximo(0, 6), 1);
  assert.equal(proximo(5, 6), 0);
  assert.equal(proximo(0, 6, -1), 5);
});

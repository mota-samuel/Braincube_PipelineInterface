// Carrega um script de navegador (IIFE que escreve em window) no Node,
// com window e location falsos, e devolve o window resultante.
const fs = require("node:fs");
const path = require("node:path");

function carregar(arquivo, { href = "http://localhost:8765/consultas.html", window = {} } = {}) {
  const codigo = fs.readFileSync(path.join(__dirname, "..", "..", arquivo), "utf8");
  const location = new URL(href);
  new Function("window", "location", "document", codigo)(window, location, undefined);
  return window;
}

module.exports = { carregar };

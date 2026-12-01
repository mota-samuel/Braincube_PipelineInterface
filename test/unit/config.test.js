// config.js: endereço da API calculado a partir do endereço da página.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { carregar } = require("./carregar");

const casos = [
  ["http://10.248.49.251:8765/consultas.html", ""],          // servido pela API
  ["http://MAQUINA:8765/", ""],
  ["http://127.0.0.1:5500/consultas.html", "http://127.0.0.1:8765"],  // Live Server
  ["http://10.248.49.251:5501/index.html", "http://10.248.49.251:8765"],
  ["https://etl.empresa.local:8443/", ""],                    // API em outra porta, servindo o front
  ["http://maquina:9000/consultas.html", ""],
  ["http://maquina/consultas.html", ""],                       // porta padrão 80
  ["file:///C:/Users/x/Braincube_PipelineInterface/index.html", "http://localhost:8765"],
];

for (const [pagina, esperado] of casos) {
  test(`ETL_API para ${pagina}`, () => {
    assert.equal(carregar("config.js", { href: pagina }).ETL_API, esperado);
  });
}

test("ETL_API definido antes do config.js tem prioridade", () => {
  const w = carregar("config.js", { href: "http://x:5500/", window: { ETL_API: "http://api:9000" } });
  assert.equal(w.ETL_API, "http://api:9000");
});

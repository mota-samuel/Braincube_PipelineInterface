// Token antiforgery do cliente HTTP (API .NET), sem quebrar a API Python (sem /csrf).
import { test } from "node:test";
import assert from "node:assert/strict";

let instancia = 0;
// Cada teste com o módulo novo (o token fica guardado no módulo).
const carregar = () => import(`../../js/nucleo/http.js?t=${++instancia}`);

function resposta(status, corpo, cabecalhos = {}) {
  const h = new Map(Object.entries(cabecalhos).map(([k, v]) => [k.toLowerCase(), v]));
  const texto = corpo === undefined ? "" : JSON.stringify(corpo);
  const r = {
    status, ok: status >= 200 && status < 300,
    headers: { get: (n) => h.get(n.toLowerCase()) ?? null },
    json: async () => JSON.parse(texto),
    clone: () => r,
    blob: async () => texto,
  };
  return r;
}

/* fetch falso: registra os pedidos e responde pela função dada. */
function simular(responder) {
  const pedidos = [];
  globalThis.location = { pathname: "/index.html", href: "/index.html" };
  globalThis.ETL_API = "";
  globalThis.fetch = async (url, opcoes = {}) => {
    const pedido = { url, metodo: opcoes.method || "GET", token: (opcoes.headers || {})["X-CSRF-Token"] };
    pedidos.push(pedido);
    return responder(pedido, pedidos);
  };
  return pedidos;
}

test("escrita leva o token de /csrf; leitura não busca token", async () => {
  const pedidos = simular((p) => p.url.endsWith("/csrf") ? resposta(200, { token: "T1" }) : resposta(200, { ok: true }));
  const http = await carregar();
  await http.obter("/estado");
  await http.enviar("/jobs", { name: "x" });
  await http.remover("/jobs/x");
  assert.deepEqual(pedidos.map((p) => [p.metodo, p.url, p.token]), [
    ["GET", "/api/v1/estado", undefined],
    ["GET", "/api/v1/csrf", undefined],
    ["POST", "/api/v1/jobs", "T1"],
    ["DELETE", "/api/v1/jobs/x", "T1"],
  ]);
});

test("token novo no cabeçalho da resposta (login) substitui o guardado", async () => {
  const pedidos = simular((p) => {
    if (p.url.endsWith("/csrf")) return resposta(200, { token: "ANONIMO" });
    if (p.url.endsWith("/login")) return resposta(200, { usuario: "a" }, { "X-CSRF-Token": "DA_SESSAO" });
    return resposta(200, {});
  });
  const http = await carregar();
  await http.enviar("/login", { usuario: "a", senha: "b" });
  await http.enviar("/jobs", {});
  assert.equal(pedidos.at(-1).token, "DA_SESSAO");
});

test("token recusado: busca outro e repete uma vez", async () => {
  let emitidos = 0;
  const pedidos = simular((p) => {
    if (p.url.endsWith("/csrf")) return resposta(200, { token: `T${++emitidos}` });
    if (p.token === "T1") return resposta(403, { erro: "token de segurança ausente ou vencido; recarregue a página", codigo: "csrf" });
    return resposta(201, { criado: true });
  });
  const http = await carregar();
  assert.deepEqual(await http.enviar("/jobs", {}), { criado: true });
  assert.deepEqual(pedidos.map((p) => p.token ?? "-"), ["-", "T1", "-", "T2"]);
});

test("recusa repetida vira erro (sem laço infinito)", async () => {
  simular((p) => p.url.endsWith("/csrf")
    ? resposta(200, { token: "T" })
    : resposta(403, { erro: "token de segurança ausente ou vencido; recarregue a página", codigo: "csrf" }));
  const http = await carregar();
  await assert.rejects(http.enviar("/jobs", {}), (e) => e.status === 403 && /token de segurança/.test(e.message));
});

test("API Python (sem /csrf): escreve sem o cabeçalho, não volta para o login e não busca de novo", async () => {
  const pedidos = simular((p) => p.url.endsWith("/csrf") ? resposta(401, { erro: "autenticacao necessaria" }) : resposta(200, {}));
  const http = await carregar();
  await http.enviar("/login", {});
  await http.enviar("/jobs", {});
  assert.equal(globalThis.location.href, "/index.html");
  assert.deepEqual(pedidos.map((p) => [p.url, p.token]), [
    ["/api/v1/csrf", undefined],
    ["/api/v1/login", undefined],
    ["/api/v1/jobs", undefined],
  ]);
});

test("removerAoSair usa o token já guardado", async () => {
  const pedidos = simular((p) => p.url.endsWith("/csrf") ? resposta(200, { token: "T9" }) : resposta(204));
  const http = await carregar();
  await http.enviar("/consultas/preview", {});
  http.removerAoSair("/consultas/preview/abc");
  assert.equal(pedidos.at(-1).metodo, "DELETE");
  assert.equal(pedidos.at(-1).token, "T9");
});

test("baixar também leva o token", async () => {
  const pedidos = simular((p) => p.url.endsWith("/csrf") ? resposta(200, { token: "TB" }) : resposta(200, "conteudo"));
  const http = await carregar();
  await http.baixar("/consultas/x/csv", {});
  assert.equal(pedidos.at(-1).token, "TB");
});

// Regras de dependência do front (ver ARQUITETURA.md). Lê os arquivos sem executá-los.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const JS = join(RAIZ, "js");

function arquivos(pasta, ext) {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return arquivos(caminho, ext);
    return caminho.endsWith(ext) ? [caminho] : [];
  });
}

const MODULOS = arquivos(JS, ".js").map((caminho) => {
  const texto = readFileSync(caminho, "utf8");
  const imports = [...texto.matchAll(/^\s*import\s+(?:[^"']*?\s+from\s+)?["']([^"']+)["']/gm)].map((m) => m[1]);
  return { caminho, rel: relative(JS, caminho).split(sep).join("/"), texto, imports };
});
const camada = (rel) => rel.split("/")[0];
const tela = (rel) => (rel.startsWith("telas/") ? rel.split("/")[1] : null);
const alvo = (m, imp) => relative(JS, resolve(dirname(m.caminho), imp)).split(sep).join("/");

test("só existem as camadas nucleo, servicos, componentes e telas", () => {
  const camadas = new Set(MODULOS.map((m) => camada(m.rel)));
  assert.deepEqual([...camadas].sort(), ["componentes", "nucleo", "servicos", "telas"]);
});

test("todo import aponta para um arquivo que existe", () => {
  const quebrados = MODULOS.flatMap((m) => m.imports
    .filter((imp) => imp.startsWith("."))
    .filter((imp) => !existsSync(resolve(dirname(m.caminho), imp)))
    .map((imp) => `${m.rel} -> ${imp}`));
  assert.deepEqual(quebrados, []);
});

test("dependências só descem: telas > componentes > servicos > nucleo", () => {
  const PERMITIDO = {
    nucleo: ["nucleo"],
    servicos: ["nucleo", "servicos"],
    componentes: ["nucleo", "servicos", "componentes"],
    telas: ["nucleo", "servicos", "componentes", "telas"],
  };
  const violacoes = MODULOS.flatMap((m) => m.imports.filter((i) => i.startsWith("."))
    .map((i) => alvo(m, i))
    .filter((destino) => !PERMITIDO[camada(m.rel)].includes(camada(destino)))
    .map((destino) => `${m.rel} -> ${destino}`));
  assert.deepEqual(violacoes, []);
});

test("uma tela não importa outra tela", () => {
  const violacoes = MODULOS.filter((m) => tela(m.rel)).flatMap((m) => m.imports.filter((i) => i.startsWith("."))
    .map((i) => alvo(m, i))
    .filter((destino) => tela(destino) && tela(destino) !== tela(m.rel))
    .map((destino) => `${m.rel} -> ${destino}`));
  assert.deepEqual(violacoes, []);
});

test("só o núcleo HTTP chama fetch", () => {
  const usam = MODULOS.filter((m) => /\bfetch\(/.test(m.texto)).map((m) => m.rel);
  assert.deepEqual(usam, ["nucleo/http.js"]);
});

test("nenhum módulo pendura objetos em window (dependência por import)", () => {
  const usam = MODULOS.filter((m) => /\bwindow\.[A-Za-z]\w*\s*=(?!=)/.test(m.texto)).map((m) => m.rel);
  assert.deepEqual(usam, []);
});

test("esc() só é definido no núcleo", () => {
  const copias = MODULOS.filter((m) => /(const|function)\s+esc\b\s*[=(]/.test(m.texto)).map((m) => m.rel);
  assert.deepEqual(copias, ["nucleo/html.js"]);
});

test("cada página carrega config.js e um único main.js de tela, e seus CSS existem", () => {
  for (const pagina of readdirSync(RAIZ).filter((n) => n.endsWith(".html"))) {
    const html = readFileSync(join(RAIZ, pagina), "utf8");
    const scripts = [...html.matchAll(/<script\b([^>]*)>/g)].map((m) => m[1]);
    const modulos = scripts.filter((s) => /type="module"/.test(s));
    assert.equal(modulos.length, 1, `${pagina}: um módulo de entrada`);
    assert.match(modulos[0], /src="js\/telas\/[\w-]+\/main\.js"/, pagina);
    assert.ok(scripts.some((s) => /src="config\.js"/.test(s)), `${pagina}: config.js`);
    assert.equal(scripts.length, 2, `${pagina}: só config.js e o main.js`);
    for (const [, css] of html.matchAll(/href="(css\/[^"]+)"/g)) {
      assert.ok(existsSync(join(RAIZ, css)), `${pagina}: ${css} não existe`);
    }
  }
});

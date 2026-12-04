/* Único cliente HTTP do front. Nenhum outro módulo chama fetch.
 *
 * - Base da API: window.ETL_API (definido por config.js, script clássico)
 *   + /api/v1.
 * - 401 fora da tela de login: volta para o login.
 * - Erro HTTP vira ErroApi com a mensagem `erro` do corpo, quando houver.
 * - Falha de rede vira ErroApi tipo "rede" com orientação.
 * - Escritas (POST/PUT/DELETE) levam o token antiforgery no cabeçalho
 *   X-CSRF-Token. O token vem de GET /csrf e é renovado pelo cabeçalho
 *   X-CSRF-Token das respostas (o login troca o token). Token recusado
 *   (403 codigo "csrf"): busca outro e repete uma vez. API sem /csrf (a
 *   versão Python): segue sem o cabeçalho.
 */
export class ErroApi extends Error {
  constructor(mensagem, status, tipo = "http") {
    super(mensagem);
    this.status = status;
    this.tipo = tipo;
  }
}

export function base() {
  return String(globalThis.ETL_API || "").replace(/\/+$/, "") + "/api/v1";
}

const CABECALHO_CSRF = "X-CSRF-Token";
let tokenCsrf = null;
let semCsrf = false;      // a API não oferece /csrf: escreve sem o cabeçalho
let buscandoCsrf = null;  // uma busca por vez, mesmo com várias escritas juntas

function guardarToken(resposta) {
  const token = resposta.headers.get(CABECALHO_CSRF);
  if (token) { tokenCsrf = token; semCsrf = false; }
}

/* fetch direto (não requisitar): sem /csrf, a API antiga responde 401/404,
 * e isso não pode mandar a pessoa para o login. */
async function obterTokenCsrf(renovar = false) {
  if (renovar) { tokenCsrf = null; semCsrf = false; }
  if (tokenCsrf || semCsrf) return tokenCsrf;
  if (!buscandoCsrf) {
    buscandoCsrf = (async () => {
      try {
        const resposta = await fetch(base() + "/csrf", { credentials: "include", cache: "no-store", mode: "cors" });
        if (!resposta.ok) { semCsrf = true; return; }
        guardarToken(resposta);
        let dados = null;
        try { dados = await resposta.json(); } catch (_) { dados = null; }
        if (dados && dados.token) tokenCsrf = dados.token;
        if (!tokenCsrf) semCsrf = true;
      } catch (_) {
        // rede fora: a escrita em seguida mostra o erro de conexão
      } finally {
        buscandoCsrf = null;
      }
    })();
  }
  await buscandoCsrf;
  return tokenCsrf;
}

function cabecalhos(json, token) {
  const h = {};
  if (json) h["Content-Type"] = "application/json";
  if (token) h[CABECALHO_CSRF] = token;
  return h;
}

/* Envia; nas escritas, com o token, repetindo uma vez se ele foi recusado. */
async function buscar(metodo, caminho, corpo) {
  const escrita = metodo !== "GET";
  for (let tentativa = 0; ; tentativa++) {
    const token = escrita ? await obterTokenCsrf(tentativa > 0) : null;
    let resposta;
    try {
      resposta = await fetch(base() + caminho, {
        method: metodo,
        credentials: "include",
        cache: "no-store",
        mode: "cors",
        headers: cabecalhos(corpo !== undefined, token),
        body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
      });
    } catch (_) {
      throw new ErroApi("Falha de conexão com a API. Verifique a URL, o CORS e o certificado.", 0, "rede");
    }
    guardarToken(resposta);
    if (escrita && tentativa === 0 && resposta.status === 403) {
      let dados = null;
      try { dados = await resposta.clone().json(); } catch (_) { dados = null; }
      if (dados && dados.codigo === "csrf") continue;
    }
    return resposta;
  }
}

export async function requisitar(metodo, caminho, corpo) {
  const resposta = await buscar(metodo, caminho, corpo);

  if (resposta.status === 401) {
    if (!location.pathname.endsWith("login.html")) location.href = "login.html";
    throw new ErroApi("não autenticado", 401, "auth");
  }
  if (resposta.status === 204) return null;

  let dados = null;
  try { dados = await resposta.json(); } catch (_) { dados = null; }
  if (!resposta.ok) {
    // Senha provisória ou vencida: a API só libera a troca de senha.
    if (resposta.status === 403 && dados && dados.codigo === "troca_de_senha" &&
        !location.pathname.endsWith("senha.html")) {
      location.href = "senha.html";
    }
    throw new ErroApi(String((dados && dados.erro) || "HTTP " + resposta.status), resposta.status);
  }
  return dados;
}

/* POST que devolve um arquivo (Blob). Erro vem em JSON, como nas demais. */
export async function baixar(caminho, corpo = {}) {
  const resposta = await buscar("POST", caminho, corpo);
  if (resposta.status === 401) {
    if (!location.pathname.endsWith("login.html")) location.href = "login.html";
    throw new ErroApi("não autenticado", 401, "auth");
  }
  if (!resposta.ok) {
    let dados = null;
    try { dados = await resposta.json(); } catch (_) { dados = null; }
    throw new ErroApi(String((dados && dados.erro) || "HTTP " + resposta.status), resposta.status);
  }
  return resposta.blob();
}

/* DELETE que sobrevive ao fechamento da aba (pagehide): fetch com keepalive.
 * Sem tempo para buscar token: usa o que já está guardado. */
export function removerAoSair(caminho) {
  try {
    fetch(base() + caminho, {
      method: "DELETE", credentials: "include", keepalive: true, headers: cabecalhos(false, tokenCsrf),
    });
  } catch (_) { /* a aba está fechando: nada a fazer */ }
}

export const obter = (caminho) => requisitar("GET", caminho);
export const enviar = (caminho, corpo = {}) => requisitar("POST", caminho, corpo);
export const substituir = (caminho, corpo = {}) => requisitar("PUT", caminho, corpo);
export const remover = (caminho) => requisitar("DELETE", caminho);

/* Monta a query string ignorando vazios: query({dia: "", nivel: "INFO"}) -> "?nivel=INFO". */
export function query(parametros) {
  const p = new URLSearchParams();
  Object.entries(parametros || {}).forEach(([chave, valor]) => {
    if (valor !== undefined && valor !== null && valor !== "") p.set(chave, valor);
  });
  const texto = p.toString();
  return texto ? "?" + texto : "";
}

export const segmento = (texto) => encodeURIComponent(texto);

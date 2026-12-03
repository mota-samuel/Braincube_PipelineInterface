/* Único cliente HTTP do front. Nenhum outro módulo chama fetch.
 *
 * - Base da API: window.ETL_API (definido por config.js, script clássico)
 *   + /api/v1.
 * - 401 fora da tela de login: volta para o login.
 * - Erro HTTP vira ErroApi com a mensagem `erro` do corpo, quando houver.
 * - Falha de rede vira ErroApi tipo "rede" com orientação.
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

export async function requisitar(metodo, caminho, corpo) {
  let resposta;
  try {
    resposta = await fetch(base() + caminho, {
      method: metodo,
      credentials: "include",
      cache: "no-store",
      mode: "cors",
      headers: corpo !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
    });
  } catch (_) {
    throw new ErroApi("Falha de conexão com a API. Verifique a URL, o CORS e o certificado.", 0, "rede");
  }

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
  let resposta;
  try {
    resposta = await fetch(base() + caminho, {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      mode: "cors",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
    });
  } catch (_) {
    throw new ErroApi("Falha de conexão com a API. Verifique a URL, o CORS e o certificado.", 0, "rede");
  }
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

/* DELETE que sobrevive ao fechamento da aba (pagehide): fetch com keepalive. */
export function removerAoSair(caminho) {
  try {
    fetch(base() + caminho, { method: "DELETE", credentials: "include", keepalive: true });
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

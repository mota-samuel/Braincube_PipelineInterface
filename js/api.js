const BASE = (window.ETL_API || "").replace(/\/$/, "") + "/api/v1";

class ErroApi extends Error {
  constructor(mensagem, status, tipo) {
    super(mensagem);
    this.status = status;
    this.tipo = tipo || "http";
  }
}

async function chamar(caminho, opcoes = {}) {
  let resposta;
  try {
    resposta = await fetch(BASE + caminho, {
      credentials: "include",
      cache: "no-store",
      mode: "cors",
      ...opcoes,
    });
  } catch (_) {
    throw new ErroApi(
      "Falha de conexao com a API. Verifique a URL, o CORS e o certificado.",
      0,
      "rede"
    );
  }

  if (resposta.status === 401) {
    if (!location.pathname.endsWith("login.html")) {
      location.href = "login.html";
    }
    throw new ErroApi("nao autenticado", 401, "auth");
  }

  if (!resposta.ok) {
    let detalhe = resposta.status;
    try {
      const corpo = await resposta.json();
      if (corpo && corpo.erro) detalhe = corpo.erro;
    } catch (_) { /* resposta sem corpo JSON */ }
    throw new ErroApi(String(detalhe), resposta.status, "http");
  }

  return resposta.status === 204 ? null : resposta.json();
}

const json = (dados) => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(dados),
});

const querystring = (parametros) => {
  const p = new URLSearchParams();
  Object.entries(parametros).forEach(([chave, valor]) => {
    if (valor !== undefined && valor !== null && valor !== "") p.set(chave, valor);
  });
  const texto = p.toString();
  return texto ? "?" + texto : "";
};

window.api = {
  sessao: () => chamar("/sessao"),
  entrar: (usuario, senha) => chamar("/login", json({ usuario, senha })),
  sair: () => chamar("/logout", { method: "POST" }),
  estado: () => chamar("/estado"),
  historico: (dia) => chamar("/historico" + querystring({ dia })),
  serie: () => chamar("/serie"),
  duracoes: (dia) => chamar("/duracoes" + querystring({ dia })),
  eventos: (dia, nivel) => chamar("/eventos" + querystring({ dia, nivel })),
  logoEmpresa: () => BASE + "/logos/empresa",
  logoGrupo: () => BASE + "/logos/grupo",

  usuarios: {
    listar: () => chamar("/usuarios"),
    criar: (dados) => chamar("/usuarios", json(dados)),
    senha: (nome, senha) =>
      chamar("/usuarios/" + encodeURIComponent(nome) + "/senha", json({ senha })),
    alterar: (nome, dados) =>
      chamar("/usuarios/" + encodeURIComponent(nome), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dados),
      }),
    remover: (nome) =>
      chamar("/usuarios/" + encodeURIComponent(nome), { method: "DELETE" }),
  },

  configuracao: {
    ler: () => chamar("/configuracao"),
    salvar: (dados) => chamar("/configuracao", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dados),
    }),
    testar: (dados) => chamar("/configuracao/testar", json(dados)),
  },

  servico: {
    estado: () => chamar("/servico"),
    reiniciar: () => chamar("/servico/reiniciar", json({})),
  },

  // Desenvolvedor tem tudo de admin (e mais a tela de Configuração).
  ehAdmin: (papel) => papel === "admin" || papel === "desenvolvedor",

  ErroApi,
};
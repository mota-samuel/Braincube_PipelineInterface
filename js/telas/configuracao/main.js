/* Tela de Configuração (papel desenvolvedor).
 *
 * Mostra os parâmetros da instância por seção. Segredos nunca chegam aqui:
 * a API só informa se estão configurados (e os 4 últimos caracteres quando
 * permitido). Trocar um segredo abre um campo de senha; salvar pede a senha
 * do próprio desenvolvedor. Valores vindos da API entram por .value e
 * textContent, nunca por innerHTML.
 */
import { dataHora } from "../../nucleo/formatos.js";
import { sessao } from "../../nucleo/sessao.js";
import { montarMenu } from "../../componentes/menu.js";
import { reiniciar } from "../../componentes/reinicio.js";
import { ligarTestes } from "./testes.js";
import { estadoHttps } from "./https.js";
import * as configuracao from "../../servicos/configuracao.js";
const $ = (id) => document.getElementById(id);

// Campos editáveis por seção (a ordem é a da tela).
const SECOES = [
  {
    id: "braincube", titulo: "Braincube", descricao: "API de onde as consultas leem os dados",
    teste: "braincube",
    campos: [
      { chave: "base_url", rotulo: "URL da API", tipo: "url", dica: "ex.: https://api.empresa.mybraincube.com" },
      { chave: "braincube", rotulo: "Nome do braincube", tipo: "text" },
      { chave: "timeout", rotulo: "Tempo limite (s)", tipo: "number", min: 1, max: 600 },
      { chave: "max_retries", rotulo: "Tentativas extras", tipo: "number", min: 0, max: 10 },
      { chave: "backoff_factor", rotulo: "Espera entre tentativas (s)", tipo: "number", min: 0, max: 60, passo: 0.5 },
    ],
  },
  {
    id: "smtp", titulo: "E-mail e Teams", descricao: "por onde saem os alertas e o resumo diário",
    teste: "smtp",
    campos: [
      { chave: "host", rotulo: "Servidor SMTP", tipo: "text", dica: "ex.: smtp.office365.com" },
      { chave: "porta", rotulo: "Porta", tipo: "number", min: 1, max: 65535 },
      { chave: "usuario", rotulo: "Usuário", tipo: "text" },
      { chave: "remetente", rotulo: "Remetente", tipo: "email" },
    ],
  },
  {
    id: "ambiente", titulo: "Ambiente", descricao: "fuso usado nas janelas de data e na agenda",
    campos: [
      { chave: "timezone", rotulo: "Fuso horário", tipo: "text", lista: "fusos", dica: "ex.: America/Sao_Paulo" },
    ],
  },
  {
    id: "identificacao", titulo: "Identificação", descricao: "como a instância se apresenta",
    campos: [
      { chave: "assinatura_email", rotulo: "Assinatura no rodapé dos e-mails", tipo: "text" },
    ],
  },
  {
    id: "acesso", titulo: "Acesso e senhas", largo: true, teste: "m365",
    descricao: "cadastro de usuários pelo e-mail da empresa e regras de senha",
    campos: [
      { chave: "validade_senha_dias", rotulo: "Validade da senha (dias; 0 = não vence)", tipo: "number", min: 0, max: 3650 },
      { chave: "aviso_senha_dias", rotulo: "Avisar antes de vencer (dias)", tipo: "number", min: 0, max: 90 },
      { chave: "dominios_email", rotulo: "Domínios de e-mail permitidos (um por linha)", tipo: "lista", dica: "empresa.com.br" },
      { chave: "m365_tenant", rotulo: "Microsoft 365: ID do locatário (tenant)", tipo: "text", dica: "fornecido pela TI" },
      { chave: "m365_client_id", rotulo: "Microsoft 365: ID do aplicativo (client ID)", tipo: "text", dica: "fornecido pela TI" },
    ],
    nota: "Com tenant, ID do aplicativo e segredo preenchidos, o cadastro confere o e-mail no Microsoft 365; " +
      "sem eles, vale a lista de domínios. A Senha inicial padrão é usada em todo usuário novo ou senha " +
      "redefinida, e a pessoa a troca no primeiro acesso.",
  },
  {
    // As duas seções abaixo gravam no settings.yaml (seção "servidor" da API).
    id: "pastas", titulo: "Pastas e execução", fonte: "servidor", largo: true,
    descricao: "settings.yaml: onde ficam dados, saídas, estado e consultas",
    campos: [
      { chave: "data_dir", caminho: true, rotulo: "Pasta de dados", tipo: "text" },
      { chave: "saida_dir", caminho: true, rotulo: "Pasta de saída (arquivos das consultas; vazio: dados/output)", tipo: "text", dentroDosDados: "output" },
      { chave: "estado_dir", caminho: true, rotulo: "Pasta de estado (usuários, rascunhos, agenda; vazio: dados/state)", tipo: "text", dentroDosDados: "state" },
      { chave: "consultas_dir", caminho: true, rotulo: "Pasta das consultas", tipo: "text", dica: "config/queries" },
      { chave: "api.frontend_dir", caminho: true, rotulo: "Pasta do front (vazio: não servir)", tipo: "text" },
      { chave: "api.arquivo_usuarios", caminho: true, rotulo: "Arquivo de usuários (vazio: na pasta de estado)", tipo: "text" },
      { chave: "max_workers", rotulo: "Consultas em paralelo", tipo: "number", min: 1, max: 32 },
    ],
    nota: "Ao mudar a pasta de estado, copie antes o conteúdo da antiga para a nova: sem o seu usuário lá, " +
      "a gravação é recusada. Ao mudar a pasta de saída, os próximos arquivos vão para a nova; " +
      "quem lê os antigos (Power BI, composições) precisa apontar para ela.",
  },
  {
    id: "servidor", titulo: "Servidor do painel", fonte: "servidor", largo: true,
    descricao: "settings.yaml: endereço, sessão, cookies, CORS e HTTPS",
    campos: [
      { chave: "api.host", rotulo: "Endereço do servidor", tipo: "text", dica: "0.0.0.0 (rede) ou 127.0.0.1 (só esta máquina)" },
      { chave: "api.porta", rotulo: "Porta", tipo: "number", min: 1, max: 65535 },
      { chave: "api.sessao_horas", rotulo: "Duração da sessão (h)", tipo: "number", min: 1, max: 720, passo: 0.5 },
      { chave: "api.sessao_inatividade_horas", rotulo: "Expira sem uso após (h; 0 desliga)", tipo: "number", min: 0, max: 720, passo: 0.5 },
      { chave: "api.cookie_samesite", rotulo: "Cookie SameSite", tipo: "select", opcoes: ["Lax", "Strict", "None"] },
      { chave: "api.cookie_secure", rotulo: "Cookie só em HTTPS (Secure; com certificado é sempre ligado)", tipo: "checkbox" },
      { chave: "api.origens_cors", rotulo: "Origens CORS (uma por linha)", tipo: "lista", dica: "http://servidor:5500" },
      { chave: "api.tls_certificado", caminho: true, rotulo: "Certificado HTTPS (.pfx, .p12, .pem, .crt ou .cer; vazio: HTTP)", tipo: "text", dica: "C:/certificados/painel.pfx" },
      { chave: "api.tls_chave", caminho: true, rotulo: "Chave do certificado (só se vier em arquivo separado: .key ou .pem)", tipo: "text" },
    ],
  },
];
const FUSOS = ["America/Sao_Paulo", "America/Manaus", "America/Fortaleza", "America/Recife",
  "America/Cuiaba", "America/Belem", "America/Porto_Velho", "America/Rio_Branco", "UTC"];

let visao = null;
let pendente = null;  // { secao, valores, segredos } aguardando a senha

const quando = dataHora;

function aviso(id, texto, tipo) {
  const el = $(id);
  el.textContent = texto || "";
  el.hidden = !texto;
  el.classList.toggle("erro", tipo === "erro");
  el.classList.toggle("ok", tipo === "ok");
}

function criar(tag, classe, texto) {
  const el = document.createElement(tag);
  if (classe) el.className = classe;
  if (texto != null) el.textContent = texto;
  return el;
}

/* ── montagem ─────────────────────────────────────────────────── */

const valoresDe = (def) => (def.fonte === "servidor"
  ? ((visao.servidor || {}).valores || {})
  : ((visao.parametros || {})[def.id] || {}));

function criarEntrada(c, valor) {
  let input;
  if (c.tipo === "select") {
    input = document.createElement("select");
    c.opcoes.forEach((o) => { const op = document.createElement("option"); op.value = o; op.textContent = o; input.append(op); });
    input.value = valor || c.opcoes[0];
  } else if (c.tipo === "lista") {
    input = document.createElement("textarea");
    input.rows = 3;
    input.value = Array.isArray(valor) ? valor.join("\n") : (valor || "");
  } else {
    input = document.createElement("input");
    input.type = c.tipo;
    if (c.tipo === "checkbox") input.checked = Boolean(valor);
    else input.value = valor == null ? "" : valor;
    if (c.min != null) input.min = c.min;
    if (c.max != null) input.max = c.max;
    if (c.passo != null) input.step = c.passo;
    if (c.lista) input.setAttribute("list", c.lista);
  }
  input.name = c.chave;
  input.dataset.campo = c.chave;
  input.autocomplete = "off";
  input.spellcheck = false;
  if (c.dica) input.placeholder = c.dica;
  return input;
}

function valorDaEntrada(c, input) {
  if (c.tipo === "checkbox") return input.checked;
  if (c.tipo === "lista") return input.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const v = input.value.trim();
  if (c.tipo === "number") return v === "" ? null : Number(v);
  return v;
}

const igual = (a, b) => JSON.stringify(a == null || a === "" ? null : a) === JSON.stringify(b == null || b === "" ? null : b);

function montarSecao(def) {
  const valores = valoresDe(def);
  const naSubida = def.fonte === "servidor" ? new Set((visao.servidor || {}).na_subida || []) : new Set();
  const cartao = criar("section", "cfg-cartao" + (def.largo ? " cfg-largo" : ""));
  cartao.dataset.secao = def.id;

  const topo = criar("header", "cfg-cartao-topo");
  const titulo = criar("div");
  titulo.append(criar("h2", null, def.titulo), criar("p", "fraco", def.descricao));
  topo.append(titulo);
  cartao.append(topo);

  const grade = criar("div", "cfg-campos");
  def.campos.forEach((c) => {
    const rotulo = criar("label", "cfg-campo" + (c.tipo === "checkbox" ? " cfg-marcar" : "") +
      (c.tipo === "lista" ? " cfg-amplo" : "") + (c.caminho ? " cfg-caminho" : ""));
    const nome = criar("span", null, c.rotulo);
    if (naSubida.has(c.chave)) {
      const selo = criar("i", "cfg-reinicio", "reinício");
      selo.title = "vale depois de reiniciar o serviço";
      nome.append(" ", selo);
    }
    const input = criarEntrada(c, valores[c.chave]);
    let padrao = def.fonte === "servidor" ? ((visao.servidor || {}).padroes || {})[c.chave] : undefined;
    // Saída e estado vazios ficam dentro da pasta de dados: mostra onde.
    if (c.dentroDosDados) {
      const dados = valores.data_dir || ((visao.servidor || {}).padroes || {}).data_dir;
      if (dados) padrao = String(dados).replace(/[\\/]+$/, "") + "/" + c.dentroDosDados;
    }
    if (padrao != null && (valores[c.chave] == null || valores[c.chave] === "") && c.tipo !== "checkbox" && c.tipo !== "select") {
      input.placeholder = "padrão: " + padrao;
    }
    if (c.caminho) input.title = input.value;
    if (c.tipo === "checkbox") rotulo.append(input, nome);
    else rotulo.append(nome, input);
    grade.append(rotulo);
  });
  cartao.append(grade);
  if (def.nota) cartao.append(criar("p", "cfg-nota fraco", def.nota));

  if (def.id === "servidor") {
    const https = estadoHttps((visao.servidor || {}).https);
    const linha = criar("p", "cfg-https", https.texto);
    linha.dataset.tipo = https.tipo;
    linha.setAttribute("role", "status");
    cartao.append(linha);
  }

  const segredos = Object.entries(visao.segredos || {}).filter(([, s]) => s.secao === def.id);
  if (segredos.length) {
    const lista = criar("div", "cfg-segredos");
    segredos.forEach(([nome, s]) => lista.append(montarSegredo(nome, s)));
    cartao.append(lista);
  }

  const rodape = criar("footer", "cfg-cartao-rodape");
  const resultado = criar("span", "cfg-resultado");
  resultado.setAttribute("role", "status");
  if (def.teste) {
    if (def.teste === "braincube") {
      const mb = document.createElement("input");
      mb.className = "cfg-mb";
      mb.placeholder = "memory base (ex.: mb15)";
      mb.dataset.mb = "1";
      mb.setAttribute("aria-label", "memory base para o teste");
      rodape.append(mb);
    }
    if (def.teste === "m365") {
      const email = document.createElement("input");
      email.type = "email";
      email.className = "cfg-mb";
      email.placeholder = "e-mail para procurar";
      email.dataset.emailTeste = "1";
      email.setAttribute("aria-label", "e-mail para procurar no Microsoft 365");
      rodape.append(email);
    }
    const testar = criar("button", "botao-secundario", "Testar conexão");
    testar.type = "button";
    testar.dataset.acao = "testar";
    rodape.append(testar);
  }
  rodape.append(resultado);
  const salvar = criar("button", "botao", "Salvar " + def.titulo);
  salvar.type = "button";
  salvar.dataset.acao = "salvar";
  rodape.append(salvar);
  cartao.append(rodape);
  return cartao;
}

function montarSegredo(nome, s) {
  const linha = criar("div", "cfg-segredo");
  linha.dataset.segredo = nome;

  const info = criar("div", "cfg-segredo-info");
  info.append(criar("b", null, s.rotulo));
  let estado;
  if (!s.configurado) estado = criar("span", "selo vazio", "não configurado");
  else if (!s.legivel) estado = criar("span", "selo erro", "não legível: chave mestra diferente; cadastre de novo");
  else {
    estado = criar("span", "selo ok", "configurado" + (s.final ? " · termina em …" + s.final : ""));
  }
  info.append(estado);
  if (s.alterado_em) {
    info.append(criar("span", "fraco", "em " + quando(s.alterado_em) + (s.alterado_por ? " por " + s.alterado_por : "")));
  }
  linha.append(info);

  const edicao = criar("div", "cfg-segredo-edicao");
  const input = document.createElement("input");
  input.type = "password";
  input.autocomplete = "new-password";
  input.placeholder = s.configurado ? "novo valor" : "valor";
  input.dataset.novo = nome;
  input.hidden = true;
  input.setAttribute("aria-label", "novo valor de " + s.rotulo);
  const trocar = criar("button", "botao-secundario", s.configurado ? "Trocar" : "Definir");
  trocar.type = "button";
  trocar.dataset.acao = "trocar";
  edicao.append(input, trocar);
  if (s.configurado) {
    const remover = criar("button", "botao-secundario perigo", "Remover");
    remover.type = "button";
    remover.dataset.acao = "remover";
    edicao.append(remover);
  }
  linha.append(edicao);
  return linha;
}

function montarAuditoria() {
  const alvo = $("auditoria");
  alvo.replaceChildren();
  const itens = visao.auditoria || [];
  if (!itens.length) {
    alvo.append(criar("li", "fraco", "nenhuma alteração registrada"));
    return;
  }
  itens.forEach((a) => {
    const partes = [];
    if ((a.campos || []).length) partes.push("campos: " + a.campos.join(", "));
    if ((a.segredos || []).length) partes.push("segredos: " + a.segredos.join(", "));
    const li = criar("li");
    li.append(criar("span", "cfg-quando", quando(a.ts)),
      criar("b", null, a.usuario || "-"),
      criar("span", null, (a.secao === "*" ? "configuração inicial" : a.secao) + (partes.length ? " — " + partes.join("; ") : "")));
    alvo.append(li);
  });
}

// O aviso de reinício fica num bloco com o botão "Reiniciar agora".
function textoReinicio(partes) {
  const texto = partes.filter(Boolean).join(" ");
  $("aviso-reinicio").textContent = texto;
  $("aviso-reinicio-bloco").hidden = !texto;
}

function montar() {
  const alvo = $("secoes");
  // Sem a seção servidor no back (processo sem settings.yaml), ela some.
  alvo.replaceChildren(...SECOES.filter((d) => d.fonte !== "servidor" || visao.servidor).map(montarSecao));
  const servidor = visao.servidor || {};
  const pendentes = servidor.pendente_reinicio || [];
  const obsoletos = servidor.obsoletos || [];
  textoReinicio([
    pendentes.length ? "Aguardando reinício do serviço para valer: " + pendentes.join(", ") +
      ". Reinicie o run_scheduler_loop.bat (se a porta ou o endereço mudarem, o painel passa a abrir no novo endereço)." : "",
    obsoletos.length ? "O settings.yaml ainda tem " + obsoletos.join(", ") +
      ", que já não são lidos (ficam nas seções Braincube e Ambiente) e serão removidos ao salvar Pastas e execução ou Servidor do painel." : "",
  ]);
  $("btn-reiniciar").hidden = !pendentes.length;
  if (!document.getElementById("fusos")) {
    const lista = document.createElement("datalist");
    lista.id = "fusos";
    FUSOS.forEach((f) => { const o = document.createElement("option"); o.value = f; lista.append(o); });
    document.body.append(lista);
  }
  aviso("aviso-chave", visao.chave_mestra === "arquivo local"
    ? "A chave mestra que cifra os segredos está num arquivo local (instancia/chave_mestra.key). " +
      "No Windows ela é protegida automaticamente; fora dele, copie o conteúdo para a variável de ambiente ETL_CHAVE_MESTRA e apague o arquivo."
    : "");
  montarAuditoria();
}

/* ── coleta e ações ───────────────────────────────────────────── */

function coletar(cartao) {
  const def = SECOES.find((s) => s.id === cartao.dataset.secao);
  const atuais = valoresDe(def);
  const valores = {};
  def.campos.forEach((c) => {
    const input = cartao.querySelector('[data-campo="' + c.chave + '"]');
    const v = valorDaEntrada(c, input);
    if (!igual(v, atuais[c.chave])) valores[c.chave] = v;
  });
  const segredos = {};
  cartao.querySelectorAll("[data-segredo]").forEach((linha) => {
    const nome = linha.dataset.segredo;
    if (linha.dataset.remover === "1") { segredos[nome] = null; return; }
    const input = linha.querySelector("[data-novo]");
    if (!input.hidden && input.value) segredos[nome] = input.value;
  });
  return { secao: def.fonte === "servidor" ? "servidor" : def.id, cartao: def.id, titulo: def.titulo, valores, segredos };
}

async function testar(cartao) {
  const dados = coletar(cartao);
  const resultado = cartao.querySelector(".cfg-resultado");
  const botao = cartao.querySelector('[data-acao="testar"]');
  const mb = cartao.querySelector("[data-mb]");
  const email = cartao.querySelector("[data-email-teste]");
  const def = SECOES.find((s) => s.id === cartao.dataset.secao) || {};
  botao.disabled = true;
  resultado.className = "cfg-resultado";
  resultado.textContent = "testando…";
  try {
    const r = await configuracao.testar({
      alvo: def.teste || dados.secao, valores: dados.valores, segredos: dados.segredos,
      memory_base: mb ? mb.value.trim() : undefined,
      email: email ? email.value.trim() : undefined,
    });
    resultado.className = "cfg-resultado " + (r.ok ? "ok" : "erro");
    resultado.textContent = (r.ok ? "✓ " : "✕ ") + r.mensagem + (r.duracao_ms ? " (" + r.duracao_ms + " ms)" : "");
  } catch (erro) {
    resultado.className = "cfg-resultado erro";
    resultado.textContent = "✕ " + erro.message;
  } finally {
    botao.disabled = false;
  }
}

function pedirSenha(cartao) {
  const dados = coletar(cartao);
  const campos = Object.keys(dados.valores);
  const segredos = Object.entries(dados.segredos).map(([n, v]) => (visao.segredos[n] || {}).rotulo + (v === null ? " (remover)" : ""));
  if (!campos.length && !segredos.length) {
    const r = cartao.querySelector(".cfg-resultado");
    r.className = "cfg-resultado";
    r.textContent = "nada mudou nesta seção";
    return;
  }
  pendente = dados;
  $("confirmar-resumo").textContent = dados.titulo + ": " +
    [campos.length ? campos.length + " campo(s)" : "", segredos.join(", ")].filter(Boolean).join(" e ") + ".";
  $("confirmar-senha").value = "";
  $("confirmar-erro").hidden = true;
  $("dlg-confirmar").showModal();
  $("confirmar-senha").focus();
}

$("form-confirmar").addEventListener("submit", async (evento) => {
  evento.preventDefault();
  if (!pendente) return;
  const botao = evento.target.querySelector('button[type="submit"]');
  botao.disabled = true;
  try {
    visao = await configuracao.salvar({
      secao: pendente.secao, valores: pendente.valores, segredos: pendente.segredos,
      senha: $("confirmar-senha").value,
    });
    $("dlg-confirmar").close();
    const secao = pendente.secao;
    const cartao = pendente.cartao || secao;
    pendente = null;
    montar();
    const r = document.querySelector('[data-secao="' + cartao + '"] .cfg-resultado');
    if (r) {
      const pendentes = secao === "servidor" ? ((visao.servidor || {}).pendente_reinicio || []) : [];
      r.className = "cfg-resultado ok";
      r.textContent = pendentes.length ? "✓ salvo no settings.yaml; parte vale após reiniciar" : "✓ salvo; já vale para as próximas execuções";
    }
  } catch (erro) {
    const el = $("confirmar-erro");
    el.textContent = erro.message;
    el.hidden = false;
  } finally {
    $("confirmar-senha").value = "";
    botao.disabled = false;
  }
});

$("confirmar-cancelar").addEventListener("click", () => {
  pendente = null;
  $("confirmar-senha").value = "";
  $("dlg-confirmar").close();
});

$("secoes").addEventListener("click", (evento) => {
  const botao = evento.target.closest("button[data-acao]");
  if (!botao) return;
  const cartao = botao.closest("[data-secao]");
  const acao = botao.dataset.acao;
  if (acao === "testar") testar(cartao);
  else if (acao === "salvar") pedirSenha(cartao);
  else if (acao === "trocar" || acao === "remover") {
    const linha = botao.closest("[data-segredo]");
    const input = linha.querySelector("[data-novo]");
    if (acao === "trocar") {
      delete linha.dataset.remover;
      linha.classList.remove("removendo");
      input.hidden = false;
      input.focus();
    } else {
      const removendo = linha.dataset.remover !== "1";
      linha.dataset.remover = removendo ? "1" : "";
      linha.classList.toggle("removendo", removendo);
      botao.textContent = removendo ? "Desfazer" : "Remover";
      input.hidden = true;
      input.value = "";
    }
  }
});

async function iniciar() {
  montarMenu();
  let atual;
  try {
    atual = await sessao();
  } catch (_) {
    return;  // 401: o núcleo HTTP já mandou para o login
  }
  if (atual.papel !== "desenvolvedor") {
    $("restrito").hidden = false;
    return;
  }
  try {
    visao = await configuracao.ler();
  } catch (erro) {
    aviso("aviso-geral", "Não foi possível carregar a configuração: " + erro.message, "erro");
    $("conteudo").hidden = false;
    return;
  }
  $("conteudo").hidden = false;
  montar();
  ligarTestes();
  $("btn-reiniciar").addEventListener("click", async (evento) => {
    evento.target.disabled = true;
    if (!(await reiniciar())) evento.target.disabled = false;
  });
}

iniciar();

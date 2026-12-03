/* Tela de Usuários: cadastro, nível, situação e senha (admin). */
import { dataBr as formatarData } from "../../nucleo/formatos.js";
import { esc } from "../../nucleo/html.js";
import { ehAdmin, pode, rotuloNivel, sessao } from "../../nucleo/sessao.js";
import { montarMenu } from "../../componentes/menu.js";
import { sair, usuarios } from "../../servicos/identidade.js";


const dataBr = (iso) => formatarData(iso, "-");

let eu = null;
let papelPendente = null;

function aviso(mensagem, tipo) {
  const alvo = document.getElementById("aviso");
  alvo.textContent = mensagem || "";
  alvo.className = tipo === "ok" ? "meta" : "erro";
}

function pintar(usuarios) {
  const alvo = document.getElementById("lista");

  if (!usuarios.length) {
    alvo.innerHTML = '<tr><td colspan="6" class="meta">nenhum usuario cadastrado</td></tr>';
    return;
  }

  alvo.innerHTML = usuarios.map((u) => {
    const proprio = eu && u.usuario === eu.usuario;
    const rotulo = proprio ? u.usuario + " (voce)" : u.usuario;
    const dev = u.papel === "desenvolvedor";
    // Conta de desenvolvedor só muda pela linha de comando; o próprio pode
    // trocar a senha.
    const acoes = dev ? (proprio
      ? '<button type="button" data-acao="senha" data-usuario="' + esc(u.usuario) + '">senha</button>'
      : '<span class="meta" title="python -m src.usuarios">gerenciado no servidor</span>') : [
      '<button type="button" data-acao="senha" data-usuario="' + esc(u.usuario) + '">senha</button>',
      '<button type="button" data-acao="email" data-usuario="' + esc(u.usuario) +
        '" data-email="' + esc(u.email || "") + '">e-mail</button>',

      // data-papel alimenta o select do diálogo com o valor atual.
      '<button type="button" data-acao="papel" data-usuario="' + esc(u.usuario) +
        '" data-papel="' + esc(u.papel) + '">nível</button>',

      proprio
        ? ""
        : '<button type="button" data-acao="situacao" data-usuario="' + esc(u.usuario) +
          '" data-ativo="' + (u.ativo ? "1" : "0") + '">' +
          (u.ativo ? "desativar" : "ativar") + "</button>" +
          '<button type="button" class="perigo" data-acao="remover" data-usuario="' +
          esc(u.usuario) + '">excluir</button>',
    ].join(" ");

    return "<tr>" +
      "<td>" + esc(rotulo) + "</td>" +
      '<td class="' + (u.email ? "" : "meta") + '">' + esc(u.email || "sem e-mail") + "</td>" +
      '<td><span class="tag ' + (ehAdmin(u.papel) ? "ok" : "nunca") + '">' +
        esc(rotuloNivel(u.papel)) + "</span></td>" +
      '<td><span class="tag ' + (u.ativo ? "ok" : "falha") + '">' +
        (u.ativo ? "ativo" : "inativo") + "</span>" +
        (u.trocar_senha ? ' <span class="tag executando" title="Senha provisória: troca no próximo acesso">troca pendente</span>' : "") +
        "</td>" +
      '<td class="meta">' + esc(dataBr(u.criado_em)) + "</td>" +
      '<td class="acoes">' + acoes + "</td>" +
      "</tr>";
  }).join("");
}

async function carregar() {
  try {
    const dados = await usuarios.listar();
    // Não limpa o aviso: ele traz o resultado da ação que pediu a recarga
    // (antes, toda mensagem de sucesso sumia aqui).
    pintar(dados.usuarios || []);
  } catch (erro) {
    if (erro.status !== 401) aviso("Falha ao listar: " + erro.message);
  }
}

/* --- diálogo de nível ---------------------------------------------------- */

function abrirPapel(usuario, papelAtual) {
  papelPendente = usuario;

  document.getElementById("papel-alvo").textContent = "Usuário: " + usuario;
  document.getElementById("papel-escolha").value =
    ["usuario", "operador", "admin"].includes(papelAtual) ? papelAtual : "usuario";

  const erro = document.getElementById("papel-erro");
  erro.hidden = true;
  erro.textContent = "";

  // Rebaixar a própria conta tira o acesso a esta tela na próxima ação.
  const proprio = eu && usuario === eu.usuario;
  document.getElementById("papel-nota").textContent = proprio
    ? "Atenção: é a sua própria conta. Abaixo de Admin, você perde acesso a esta tela."
    : "";

  document.getElementById("dlg-papel").showModal();
}

document.getElementById("form-papel").addEventListener("submit", async (evento) => {
  evento.preventDefault();

  const alvo = papelPendente;
  if (!alvo) return;

  const papel = document.getElementById("papel-escolha").value;
  const erro = document.getElementById("papel-erro");
  const salvar = evento.target.querySelector('button[type="submit"]');

  erro.hidden = true;
  salvar.disabled = true;

  try {
    await usuarios.alterar(alvo, { papel });
    document.getElementById("dlg-papel").close();
    papelPendente = null;

    // Rebaixar a si mesmo invalida o acesso: a próxima listagem daria 403.
    if (eu && alvo === eu.usuario && papel !== "admin") {
      location.href = "index.html";
      return;
    }

    aviso("Nível de " + alvo + " atualizado para " + rotuloNivel(papel) + ".", "ok");
    await carregar();
  } catch (erroApi) {
    erro.hidden = false;
    erro.textContent = erroApi.message;
  } finally {
    salvar.disabled = false;
  }
});

document.getElementById("papel-cancelar").addEventListener("click", () => {
  papelPendente = null;
  document.getElementById("dlg-papel").close();
});

/* --- ações da tabela ----------------------------------------------------- */

document.getElementById("sair").addEventListener("click", async () => {
  try { await sair(); } catch (_) { /* sessão já expirada */ }
  location.href = "login.html";
});

// Mostra o login que o e-mail vai gerar (o back confere de verdade).
document.querySelector('#forma input[name="email"]').addEventListener("input", (evento) => {
  const texto = evento.target.value.trim().toLowerCase();
  document.getElementById("login-previsto").textContent = texto.includes("@") && texto.split("@")[0]
    ? "login: " + texto.split("@")[0] : "";
});

document.getElementById("forma").addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const campos = new FormData(evento.target);
  const botao = evento.target.querySelector("button");

  botao.disabled = true;
  try {
    const dados = { email: campos.get("email"), papel: campos.get("papel") };
    if (campos.get("senha")) dados.senha = campos.get("senha");
    const criado = await usuarios.criar(dados);
    evento.target.reset();
    document.getElementById("login-previsto").textContent = "";
    aviso("Usuário criado. Login: " + criado.usuario + " — a senha inicial é trocada no primeiro acesso.", "ok");
    await carregar();
  } catch (erro) {
    aviso(erro.message);
  } finally {
    botao.disabled = false;
  }
});

document.getElementById("lista").addEventListener("click", async (evento) => {
  const botao = evento.target.closest("button[data-acao]");
  if (!botao) return;

  const usuario = botao.dataset.usuario;
  const acao = botao.dataset.acao;

  // Nível usa diálogo próprio; não segue o fluxo de recarregar a lista.
  if (acao === "papel") {
    abrirPapel(usuario, botao.dataset.papel || "usuario");
    return;
  }

  botao.disabled = true;

  try {
    if (acao === "senha" && eu && usuario === eu.usuario) {
      location.href = "senha.html";  // a própria senha: com a atual, na tela de troca
      return;
    } else if (acao === "senha") {
      const nova = prompt("Senha provisória para " + usuario + ".\nDeixe vazio para usar a Senha inicial padrão. " +
        "A pessoa troca a senha no próximo acesso.");
      if (nova === null) return;
      await usuarios.trocarSenha(usuario, nova ? { senha: nova } : {});
      aviso("Senha de " + usuario + " redefinida; a troca é obrigatória no próximo acesso. " +
        "As sessões dele foram encerradas.", "ok");
    } else if (acao === "email") {
      const email = prompt("E-mail da empresa de " + usuario + " (o login continua " + usuario + "):",
        botao.dataset.email || "");
      if (email === null) return;
      await usuarios.alterar(usuario, { email: email.trim() });
      aviso(email.trim() ? "E-mail de " + usuario + " atualizado." : "E-mail de " + usuario + " removido.", "ok");
    } else if (acao === "situacao") {
      const ativo = botao.dataset.ativo !== "1";
      await usuarios.alterar(usuario, { ativo });
      aviso((ativo ? "Ativado " : "Desativado ") + usuario + ".", "ok");
    } else if (acao === "remover") {
      if (!confirm("Excluir " + usuario + "? Esta acao nao pode ser desfeita.")) return;
      await usuarios.remover(usuario);
      aviso("Usuario " + usuario + " removido.", "ok");
    }
    await carregar();
  } catch (erro) {
    aviso(erro.message);
  } finally {
    botao.disabled = false;
  }
});

async function iniciar() {
  montarMenu();
  try {
    eu = await sessao();
  } catch (_) {
    return;
  }

  document.getElementById("nome-usuario").textContent =
    eu.usuario + " (" + (eu.nivel || rotuloNivel(eu.papel)) + ")";

  if (!pode(eu, "usuarios")) {
    document.getElementById("restrito").hidden = false;
    return;
  }

  document.getElementById("conteudo").hidden = false;
  await carregar();
}

iniciar();
const esc = (valor) => String(valor === null || valor === undefined ? "" : valor)
  .replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const dataBr = (iso) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "-");

let eu = null;

function aviso(mensagem, tipo) {
  const alvo = document.getElementById("aviso");
  alvo.textContent = mensagem || "";
  alvo.className = tipo === "ok" ? "meta" : "erro";
}

function pintar(usuarios) {
  const alvo = document.getElementById("lista");

  if (!usuarios.length) {
    alvo.innerHTML = '<tr><td colspan="5" class="meta">nenhum usuario cadastrado</td></tr>';
    return;
  }

  alvo.innerHTML = usuarios.map((u) => {
    const proprio = eu && u.usuario === eu.usuario;
    const rotulo = proprio ? u.usuario + " (voce)" : u.usuario;
    const acoes = [
      '<button type="button" data-acao="senha" data-usuario="' + esc(u.usuario) + '">senha</button>',
      '<button type="button" data-acao="papel" data-usuario="' + esc(u.usuario) + '">papel</button>',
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
      '<td><span class="tag ' + (u.papel === "admin" ? "ok" : "nunca") + '">' +
        esc(u.papel) + "</span></td>" +
      '<td><span class="tag ' + (u.ativo ? "ok" : "falha") + '">' +
        (u.ativo ? "ativo" : "inativo") + "</span></td>" +
      '<td class="meta">' + esc(dataBr(u.criado_em)) + "</td>" +
      '<td class="acoes">' + acoes + "</td>" +
      "</tr>";
  }).join("");
}

async function carregar() {
  try {
    const dados = await api.usuarios.listar();
    pintar(dados.usuarios || []);
    aviso("");
  } catch (erro) {
    if (erro.status !== 401) aviso("Falha ao listar: " + erro.message);
  }
}

document.getElementById("sair").addEventListener("click", async () => {
  try { await api.sair(); } catch (_) { /* sessão já expirada */ }
  location.href = "login.html";
});

document.getElementById("forma").addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const campos = new FormData(evento.target);
  const botao = evento.target.querySelector("button");

  botao.disabled = true;
  try {
    await api.usuarios.criar({
      usuario: campos.get("usuario"),
      senha: campos.get("senha"),
      papel: campos.get("papel"),
    });
    evento.target.reset();
    aviso("Usuario criado.", "ok");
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
  botao.disabled = true;

  try {
    if (acao === "senha") {
      const nova = prompt("Nova senha para " + usuario + " (minimo 8 caracteres):");
      if (!nova) return;
      await api.usuarios.senha(usuario, nova);
      aviso("Senha de " + usuario + " alterada. As sessoes dele foram encerradas.", "ok");
    } else if (acao === "papel") {
      const novo = prompt("Novo papel para " + usuario + " (admin ou usuario):");
      if (!novo) return;
      await api.usuarios.alterar(usuario, { papel: novo.trim().toLowerCase() });
      aviso("Papel de " + usuario + " atualizado.", "ok");
    } else if (acao === "situacao") {
      const ativo = botao.dataset.ativo !== "1";
      await api.usuarios.alterar(usuario, { ativo });
      aviso((ativo ? "Ativado " : "Desativado ") + usuario + ".", "ok");
    } else if (acao === "remover") {
      if (!confirm("Excluir " + usuario + "? Esta acao nao pode ser desfeita.")) return;
      await api.usuarios.remover(usuario);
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
  try {
    eu = await api.sessao();
  } catch (_) {
    return;
  }

  document.getElementById("nome-usuario").textContent =
    eu.usuario + " (" + eu.papel + ")";

  if (eu.papel !== "admin") {
    document.getElementById("restrito").hidden = false;
    return;
  }

  document.getElementById("conteudo").hidden = false;
  await carregar();
}

iniciar();
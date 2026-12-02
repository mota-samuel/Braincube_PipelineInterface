/* Pastas da lista de consultas: criar, renomear/mover, excluir, mover
 * consulta (diálogo ou arrastar e soltar) e abrir/fechar. */
import * as consultas from "../../servicos/consultas.js";
import { abrir, mostrarErroGeral } from "./abrir.js";
import { nomeDaPasta, profundidade } from "./arvore.js";
import { el, esc, state } from "./contexto.js";
import { alternarPasta, carregarLista, profundidadeMaxima, renderLista, renomearAbertas, todasAsPastas } from "./lista.js";

let pendente = null;  // { modo: "criar"|"renomear", base, origem }

function opcoesDePasta(select, selecionada, { excluirDe = null, limite = null } = {}) {
  const pastas = todasAsPastas()
    .filter((p) => !excluirDe || !(p === excluirDe || p.startsWith(excluirDe + "/")))
    .filter((p) => limite == null || profundidade(p) <= limite);
  // Recuo por nível com espaço não separável (espaço comum some no <select>).
  select.innerHTML = '<option value="">(raiz)</option>' + pastas.map((p) =>
    '<option value="' + esc(p) + '">' + "\u00a0\u00a0".repeat(profundidade(p) - 1) + esc(nomeDaPasta(p)) +
    "</option>").join("");
  select.value = selecionada && pastas.includes(selecionada) ? selecionada : "";
}

function erroDialogo(id, mensagem) {
  el(id).textContent = mensagem || "";
  el(id).hidden = !mensagem;
}

export function abrirNovaPasta(base = "") {
  pendente = { modo: "criar", base };
  el("pasta-titulo").textContent = base ? "Nova subpasta em " + base : "Nova pasta";
  el("pasta-local").hidden = true;
  el("pasta-nome").value = "";
  erroDialogo("pasta-erro", "");
  el("dlg-pasta").showModal();
  el("pasta-nome").focus();
}

function abrirRenomear(caminho) {
  pendente = { modo: "renomear", origem: caminho };
  el("pasta-titulo").textContent = "Renomear ou mover a pasta";
  el("pasta-local").hidden = false;
  const pai = caminho.includes("/") ? caminho.slice(0, caminho.lastIndexOf("/")) : "";
  opcoesDePasta(el("pasta-pai"), pai, { excluirDe: caminho, limite: profundidadeMaxima() - 1 });
  el("pasta-nome").value = nomeDaPasta(caminho);
  erroDialogo("pasta-erro", "");
  el("dlg-pasta").showModal();
  el("pasta-nome").select();
}

async function salvarPasta(evento) {
  evento.preventDefault();
  const nome = el("pasta-nome").value.trim();
  if (!nome || nome.includes("/") || nome.includes("\\")) {
    erroDialogo("pasta-erro", "informe um nome, sem barras");
    return;
  }
  try {
    if (pendente.modo === "criar") {
      const caminho = pendente.base ? pendente.base + "/" + nome : nome;
      await consultas.criarPasta(caminho);
      if (pendente.base) alternarPasta(pendente.base, true);
    } else {
      const pai = el("pasta-pai").value;
      const para = pai ? pai + "/" + nome : nome;
      await consultas.renomearPasta(pendente.origem, para);
      renomearAbertas(pendente.origem, para);
      if (pai) alternarPasta(pai, true);
      alternarPasta(para, true);
    }
    el("dlg-pasta").close();
    pendente = null;
    await carregarLista();
  } catch (erro) {
    erroDialogo("pasta-erro", erro.message);
  }
}

async function excluirPasta(caminho) {
  if (!window.confirm('Excluir a pasta "' + caminho + '"? Só pastas vazias podem ser excluídas.')) return;
  try {
    await consultas.excluirPasta(caminho);
    await carregarLista();
  } catch (erro) {
    mostrarErroGeral("Não foi possível excluir a pasta: " + erro.message);
  }
}

function abrirMover(nome) {
  const item = (state.lista.publicadas || []).find((p) => p.nome === nome) ||
    (state.lista.rascunhos || []).find((p) => p.nome === nome);
  el("mover-nome").textContent = nome;
  el("dlg-mover").dataset.nome = nome;
  opcoesDePasta(el("mover-pasta"), item ? item.pasta : "");
  erroDialogo("mover-erro", "");
  el("dlg-mover").showModal();
  el("mover-pasta").focus();
}

async function moverPara(nome, pasta) {
  await consultas.mover(nome, pasta);
  if (pasta) alternarPasta(pasta, true);
  await carregarLista();
}

/* Opções de pasta do diálogo "Nova consulta" (abre na pasta escolhida). */
export function prepararNovaConsulta() {
  opcoesDePasta(el("nova-pasta"), state.pastaSelecionada || "");
}

export function ligarPastas() {
  el("btn-nova-pasta").addEventListener("click", () => abrirNovaPasta(""));
  el("form-pasta").addEventListener("submit", salvarPasta);
  el("btn-pasta-cancelar").addEventListener("click", () => { pendente = null; el("dlg-pasta").close(); });
  el("busca-consulta").addEventListener("input", () => renderLista());

  el("form-mover").addEventListener("submit", async (evento) => {
    evento.preventDefault();
    try {
      await moverPara(el("dlg-mover").dataset.nome, el("mover-pasta").value);
      el("dlg-mover").close();
    } catch (erro) {
      erroDialogo("mover-erro", erro.message);
    }
  });
  el("btn-mover-cancelar").addEventListener("click", () => el("dlg-mover").close());

  // Cliques na árvore: abrir/fechar pasta, ações de pasta, mover e abrir consulta.
  el("lista-publicadas").addEventListener("click", (evento) => {
    const alternar = evento.target.closest("[data-alternar]");
    if (alternar) {
      state.pastaSelecionada = alternar.dataset.alternar;
      alternarPasta(alternar.dataset.alternar);
      renderLista();
      return;
    }
    const acao = evento.target.closest("[data-acao-pasta]");
    if (acao) {
      const caminho = acao.dataset.pasta;
      if (acao.dataset.acaoPasta === "subpasta") abrirNovaPasta(caminho);
      else if (acao.dataset.acaoPasta === "renomear") abrirRenomear(caminho);
      else excluirPasta(caminho);
      return;
    }
    const mover = evento.target.closest("[data-mover]");
    if (mover) { abrirMover(mover.dataset.mover); return; }
    const b = evento.target.closest("button[data-nome]");
    if (b) abrir(b.dataset.nome);
  });

  // Arrastar uma consulta até uma pasta (ou até "Publicadas", para a raiz).
  const lista = el("lista-publicadas");
  lista.addEventListener("dragstart", (evento) => {
    const b = evento.target.closest("button[data-nome]");
    if (!b) return;
    evento.dataTransfer.setData("text/plain", b.dataset.nome);
    evento.dataTransfer.effectAllowed = "move";
  });
  const alvos = [lista, el("alvo-raiz")];
  alvos.forEach((area) => {
    area.addEventListener("dragover", (evento) => {
      const alvo = evento.target.closest("[data-alvo-pasta]");
      if (!alvo) return;
      evento.preventDefault();
      document.querySelectorAll(".soltar-aqui").forEach((e) => e.classList.remove("soltar-aqui"));
      alvo.classList.add("soltar-aqui");
    });
    area.addEventListener("dragleave", (evento) => {
      const alvo = evento.target.closest("[data-alvo-pasta]");
      if (alvo) alvo.classList.remove("soltar-aqui");
    });
    area.addEventListener("drop", async (evento) => {
      const alvo = evento.target.closest("[data-alvo-pasta]");
      if (!alvo) return;
      evento.preventDefault();
      alvo.classList.remove("soltar-aqui");
      const nome = evento.dataTransfer.getData("text/plain");
      if (!nome) return;
      try {
        await moverPara(nome, alvo.dataset.alvoPasta);
      } catch (erro) {
        mostrarErroGeral("Não foi possível mover: " + erro.message);
      }
    });
  });
}

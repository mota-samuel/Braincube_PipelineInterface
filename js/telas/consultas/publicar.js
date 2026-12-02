import * as consultas from "../../servicos/consultas.js";
import { abrir, mostrarErroGeral } from "./abrir.js";
import { el, esc, state } from "./contexto.js";
import { carregarLista } from "./lista.js";
import { cancelarSalvamentoAgendado, salvar } from "./salvamento.js";

// --- publicar ----------------------------------------------------------

export async function abrirPublicacao() {
  if (!state.nome) return;

  const ok = await salvar(true);
  if (!ok) {
    mostrarErroGeral("Resolva o formulário antes de publicar.");
    return;
  }

  try {
    const resumo = await consultas.alteracoes(state.nome);
    state.alteracoes = resumo.linhas || [];

    if (!state.alteracoes.length && !resumo.consulta_nova) {
      el("form-estado").textContent = "sem alterações para publicar";
      return;
    }

    const alvo = el("lista-alteracoes");
    alvo.innerHTML = state.alteracoes.length
      ? state.alteracoes.map((l) =>
          '<div class="linha"><span class="tag ' + esc(l.mudanca) + '">' +
          esc(l.mudanca) + "</span>" +
          '<span class="campo-nome">' + esc(l.campo) + "</span>" +
          '<span class="valores">' + esc(l.antes == null ? "—" : l.antes) + " → " +
          esc(l.depois == null ? "—" : l.depois) + "</span></div>").join("")
      : "";

    el("publicar-erro").hidden = true;

    if (resumo.consulta_nova) {
      alvo.insertAdjacentHTML("afterbegin",
        '<p class="fraco">Consulta nova: o arquivo ainda não existe em config/queries.</p>');
    }

    el("dlg-publicar").showModal();
  } catch (erro) {
    mostrarErroGeral("Não foi possível comparar: " + erro.message);
  }
}

export async function publicar(evento) {
  evento.preventDefault();
  el("publicar-erro").hidden = true;
  const nome = state.nome;

  try {
    await consultas.publicar(nome);
    el("dlg-publicar").close();
    await carregarLista();
    await abrir(nome);
    el("form-estado").textContent = "publicado";
  } catch (erro) {
    const caixa = el("publicar-erro");
    caixa.hidden = false;
    caixa.textContent = erro.message;
  }
}

/* Rascunho criado a partir de uma versão publicada que mudou depois
 * (git pull, edição manual do YAML): a tela abre o rascunho, então sem
 * este aviso a correção publicada ficava escondida, e a pré-visualização
 * executava a versão velha. */
export function mostrarAvisoRascunho(info) {
  const caixa = el("aviso-rascunho");
  if (!info || !info.desatualizado) {
    caixa.hidden = true;
    return;
  }
  const quando = (iso) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "?");
  el("aviso-rascunho-texto").textContent =
    "A versão publicada desta consulta mudou em " + quando(info.publicado_alterado_em) +
    ", depois que este rascunho foi criado (" + quando(info.rascunho_criado_em) + "). " +
    "A tela e a pré-visualização estão usando o rascunho, sem essa mudança. " +
    "Para manter suas edições, use Publicar (ele mostra as diferenças antes de confirmar).";
  caixa.hidden = false;
}

export async function descartar(evento, { semConfirmar = false } = {}) {
  if (!state.nome) return;
  if (!semConfirmar && !window.confirm('Descartar o rascunho de "' + state.nome + '"?')) return;

  const nome = state.nome;
  cancelarSalvamentoAgendado();
  state.geracao += 1;

  try {
    await state.fila;  // aguarda gravação em curso para não recriar o rascunho
    await consultas.descartarRascunho(nome);
    await carregarLista();
    await abrir(nome);
  } catch (erro) {
    mostrarErroGeral("Não foi possível descartar: " + erro.message);
  }
}

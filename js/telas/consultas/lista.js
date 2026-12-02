import * as consultas from "../../servicos/consultas.js";
import { mostrarErroGeral } from "./abrir.js";
import { el, esc, state } from "./contexto.js";

// --- lista -------------------------------------------------------------

export async function carregarLista() {
  try {
    state.lista = await consultas.listar();
    const caixa = el("aviso");
    caixa.hidden = !state.lista.aviso;
    caixa.textContent = state.lista.aviso || "";
    renderLista();
  } catch (erro) {
    mostrarErroGeral("Não foi possível carregar as consultas: " + erro.message);
  }
}

export function renderLista() {
  const pub = state.lista.publicadas || [];
  const rasc = state.lista.rascunhos || [];
  el("contagem-pub").textContent = pub.length;
  el("contagem-rasc").textContent = rasc.length;

  el("lista-publicadas").innerHTML = pub.length
    ? pub.map((item) => {
        const classes = item.valido ? "" : "invalida";
        const atual = item.nome === state.nome ? ' aria-current="true"' : "";
        return '<li><button type="button" class="' + classes + '"' + atual +
          ' data-nome="' + esc(item.nome) + '">' + esc(item.nome) + "</button></li>";
      }).join("")
    : '<li><span class="fraco">nenhuma publicada</span></li>';

  el("lista-rascunhos").innerHTML = rasc.length
    ? rasc.map((item) => {
        const atual = item.nome === state.nome ? ' aria-current="true"' : "";
        return '<li><button type="button"' + atual +
          ' data-nome="' + esc(item.nome) + '">' + esc(item.nome) + "</button></li>";
      }).join("")
    : '<li><span class="fraco">nenhum rascunho</span></li>';
}

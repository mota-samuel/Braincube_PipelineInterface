/* Edição exclusiva: uma pessoa edita cada consulta por vez.
 *
 * Ao abrir, a tela pede a edição. Quem consegue edita normalmente e renova
 * a cada 30 s enquanto está ativo (sem mexer por 10 min, para de renovar e
 * a edição expira no servidor). Quem não consegue vê a consulta em modo
 * leitura: pode visualizar, pré-visualizar, duplicar e exportar, mas não
 * salvar, publicar, descartar nem excluir. O servidor recusa de qualquer
 * forma (HTTP 423); aqui é para a tela deixar isso claro.
 */
import { dataHora } from "../../nucleo/formatos.js";
import * as consultas from "../../servicos/consultas.js";
import { el, state } from "./contexto.js";
import { renderFaixa } from "./faixa.js";

const RENOVAR_MS = 30_000;
const INATIVO_MS = 10 * 60_000;
const AREAS = ["campos", "campos-avancados", "campos-etapas", "etapas"];
const LIVRES = "[data-aba],[data-abrir-aba],[data-fechar],[data-abrir-etapa],[data-etapa]";
const BOTOES_ESCRITA = ["btn-publicar", "btn-descartar", "btn-excluir"];

let timer = null;
let observador = null;
state.ultimaAtividade = Date.now();
["keydown", "pointerdown", "input", "wheel"].forEach((tipo) =>
  document.addEventListener(tipo, () => { state.ultimaAtividade = Date.now(); }, { passive: true }));

function aviso(texto, { botao = false } = {}) {
  el("aviso-edicao-texto").textContent = texto || "";
  el("btn-editar-agora").hidden = !botao;
  el("aviso-edicao").hidden = !texto;
}

/* Desliga os controles de edição (e religa) sem redesenhar a tela. */
function desligarControles() {
  AREAS.map(el).filter(Boolean).forEach((area) => {
    area.querySelectorAll("input,select,textarea,button").forEach((c) => {
      if (c.matches(LIVRES)) return;
      if (state.somenteLeitura) {
        if (!c.disabled) { c.disabled = true; c.dataset.travadoPorEdicao = "1"; }
      } else if (c.dataset.travadoPorEdicao) {
        c.disabled = false;
        delete c.dataset.travadoPorEdicao;
      }
    });
  });
  if (state.somenteLeitura) BOTOES_ESCRITA.forEach((id) => { el(id).disabled = true; });
}

function modoLeitura(ligado) {
  state.somenteLeitura = ligado;
  document.body.classList.toggle("consulta-somente-leitura", ligado);
  desligarControles();
  renderFaixa();
  if (!observador) {
    // O formulário redesenha partes da tela: quem chega também fica travado.
    observador = new MutationObserver(() => { if (state.somenteLeitura) desligarControles(); });
    AREAS.map(el).filter(Boolean).forEach((a) => observador.observe(a, { childList: true, subtree: true }));
  }
}

function emEdicaoPorOutro(edicao) {
  modoLeitura(true);
  aviso("Em edição por " + edicao.usuario + " desde " + dataHora(edicao.desde) +
    ". Você pode visualizar, pré-visualizar, duplicar e exportar; salvar e publicar ficam com quem está editando.");
}

async function pulso() {
  const nome = state.nome;
  if (!nome) return;
  try {
    if (state.somenteLeitura) {
      // Quem só visualiza é avisado quando a edição fica livre.
      const lista = await consultas.listar();
      if (nome === state.nome && !(lista.em_edicao || {})[nome]) {
        aviso("A edição de " + nome + " ficou livre. Recarregue para editar com o conteúdo atualizado.", { botao: true });
      }
      return;
    }
    if (Date.now() - state.ultimaAtividade > INATIVO_MS) return;  // parado: deixa expirar
    const r = await consultas.edicao.renovar(nome);
    if (nome === state.nome && !r.editavel) emEdicaoPorOutro(r.edicao);
  } catch (_) { /* rede: tenta no próximo pulso */ }
}

/* Chamado ao abrir uma consulta (depois de desenhar o formulário). */
export async function iniciarEdicao(nome) {
  clearInterval(timer);
  aviso("");
  try {
    const r = await consultas.edicao.pegar(nome);
    if (nome !== state.nome) return;
    state.edicao = r.edicao;
    if (r.editavel) modoLeitura(false); else emEdicaoPorOutro(r.edicao);
  } catch (_) {
    modoLeitura(false);  // servidor antigo, sem edição exclusiva
  }
  timer = setInterval(pulso, RENOVAR_MS);
}

/* Libera a edição da consulta que está saindo da tela. */
export function encerrarEdicao(nome) {
  clearInterval(timer);
  if (nome && !state.somenteLeitura) consultas.edicao.liberar(nome).catch(() => {});
}

/* Resposta 423 do servidor durante uma gravação: perdeu a edição. */
export function tratarRecusaDeEdicao(erro) {
  if (erro && erro.status === 423) {
    emEdicaoPorOutro({ usuario: (String(erro.message).match(/por ([^:]+)/) || [])[1] || "outra pessoa", desde: null });
    return true;
  }
  return false;
}

export function ligarEdicao(abrir) {
  el("btn-editar-agora").addEventListener("click", () => { if (state.nome) abrir(state.nome, { recarregar: true }); });
  window.addEventListener("pagehide", () => {
    if (state.nome && !state.somenteLeitura) consultas.edicao.liberarAoSair(state.nome);
  });
}

import * as consultas from "../../servicos/consultas.js";
import { mostrarErroGeral } from "./abrir.js";
import { ancestrais, montarArvore, profundidade } from "./arvore.js";
import { el, esc, state } from "./contexto.js";

// --- lista -------------------------------------------------------------

const CHAVE_ABERTAS = "consultas.pastasAbertas";
const PROFUNDIDADE_PADRAO = 3;

const ICONE_PASTA = '<svg class="ic-pasta" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
const ICONE_MOVER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

/* Pastas abertas: lembradas no navegador entre visitas. */
export function pastasAbertas() {
  if (!state.pastasAbertas) {
    let lidas = [];
    try { lidas = JSON.parse(localStorage.getItem(CHAVE_ABERTAS) || "[]"); } catch (_) { lidas = []; }
    state.pastasAbertas = new Set(Array.isArray(lidas) ? lidas : []);
  }
  return state.pastasAbertas;
}

export function alternarPasta(caminho, aberta) {
  const abertas = pastasAbertas();
  if (aberta ?? !abertas.has(caminho)) abertas.add(caminho); else abertas.delete(caminho);
  try { localStorage.setItem(CHAVE_ABERTAS, JSON.stringify([...abertas])); } catch (_) { /* sem storage */ }
}

/* Pasta renomeada/movida: as subpastas abertas continuam abertas no lugar novo. */
export function renomearAbertas(de, para) {
  const abertas = pastasAbertas();
  [...abertas].filter((c) => c === de || c.startsWith(de + "/")).forEach((c) => {
    abertas.delete(c);
    abertas.add(para + c.slice(de.length));
  });
  try { localStorage.setItem(CHAVE_ABERTAS, JSON.stringify([...abertas])); } catch (_) { /* sem storage */ }
}

export const profundidadeMaxima = () => state.lista.profundidade_maxima || PROFUNDIDADE_PADRAO;
export const todasAsPastas = () => state.lista.pastas || [];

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

const ICONE_CADEADO = '<svg class="ic-cadeado" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

/* Quem está editando a consulta (outra pessoa), para o cadeado na lista. */
function editadaPorOutro(nome) {
  const quem = (state.lista.em_edicao || {})[nome];
  return quem && quem !== state.usuario ? quem : null;
}

function botaoConsulta(item) {
  const classes = item.valido === false ? "invalida" : "";
  const outro = editadaPorOutro(item.nome);
  const cadeado = outro ? '<span class="cadeado" title="Em edição por ' + esc(outro) + '">' + ICONE_CADEADO + "</span>" : "";
  const atual = item.nome === state.nome ? ' aria-current="true"' : "";
  return '<li class="no-consulta"><button type="button" class="' + classes + '"' + atual +
    ' draggable="true" data-nome="' + esc(item.nome) + '" title="' + esc(item.nome) + (outro ? " (em edição por " + esc(outro) + ")" : "") +
    '">' + cadeado + esc(item.nome) + "</button>" +
    '<button type="button" class="acao-item" data-mover="' + esc(item.nome) + '" title="Mover para outra pasta" aria-label="mover ' +
    esc(item.nome) + '">' + ICONE_MOVER + "</button></li>";
}

function htmlPasta(pasta, buscando) {
  const aberta = buscando || pastasAbertas().has(pasta.caminho);
  const podeSub = profundidade(pasta.caminho) < profundidadeMaxima();
  const acoes = (podeSub ? '<button type="button" class="acao-item" data-acao-pasta="subpasta" data-pasta="' + esc(pasta.caminho) +
      '" title="Nova subpasta" aria-label="nova subpasta em ' + esc(pasta.nome) + '">+</button>' : "") +
    '<button type="button" class="acao-item" data-acao-pasta="renomear" data-pasta="' + esc(pasta.caminho) +
      '" title="Renomear ou mover a pasta" aria-label="renomear ' + esc(pasta.nome) + '">✎</button>' +
    '<button type="button" class="acao-item perigo" data-acao-pasta="excluir" data-pasta="' + esc(pasta.caminho) +
      '" title="Excluir a pasta (só vazia)" aria-label="excluir ' + esc(pasta.nome) + '">×</button>';
  const filhos = pasta.pastas.map((p) => htmlPasta(p, buscando)).join("") + pasta.consultas.map(botaoConsulta).join("");
  return '<li class="no-pasta" data-pasta="' + esc(pasta.caminho) + '">' +
    '<div class="pasta-linha" data-alvo-pasta="' + esc(pasta.caminho) + '">' +
      '<button type="button" class="pasta-alternar" data-alternar="' + esc(pasta.caminho) + '" aria-expanded="' + aberta + '">' +
        '<span class="seta" aria-hidden="true">▸</span>' + ICONE_PASTA +
        '<span class="pasta-nome">' + esc(pasta.nome) + '</span><span class="pasta-cont">' + pasta.total + "</span>" +
      "</button>" + '<span class="pasta-acoes">' + acoes + "</span>" +
    "</div>" +
    '<ul class="lista sub" role="group"' + (aberta ? "" : " hidden") + ">" +
      (filhos || '<li class="vazio-pasta fraco">pasta vazia</li>') +
    "</ul></li>";
}

export function renderLista() {
  const pub = state.lista.publicadas || [];
  const rasc = state.lista.rascunhos || [];
  const termo = (el("busca-consulta") && el("busca-consulta").value) || "";
  const buscando = Boolean(termo.trim());
  el("contagem-pub").textContent = pub.length;
  el("contagem-rasc").textContent = rasc.length;

  // A consulta aberta fica visível: as pastas acima dela abrem.
  const aberta = pub.find((p) => p.nome === state.nome);
  if (aberta && aberta.pasta) ancestrais(aberta.pasta).forEach((c) => alternarPasta(c, true));

  const raiz = montarArvore(todasAsPastas(), pub, termo);
  const conteudo = raiz.pastas.map((p) => htmlPasta(p, buscando)).join("") + raiz.consultas.map(botaoConsulta).join("");
  el("lista-publicadas").innerHTML = conteudo ||
    '<li><span class="fraco">' + (buscando ? "nenhuma consulta com essa busca" : "nenhuma publicada") + "</span></li>";

  const rascVisiveis = montarArvore([], rasc, termo);
  const lista = [];
  const coletar = (n) => { lista.push(...n.consultas); n.pastas.forEach(coletar); };
  coletar(rascVisiveis);
  el("lista-rascunhos").innerHTML = lista.length
    ? lista.map((item) => {
        const atual = item.nome === state.nome ? ' aria-current="true"' : "";
        const outro = editadaPorOutro(item.nome);
        const detalhe = [item.autor ? "de " + item.autor : "", item.pasta].filter(Boolean).join(" · ");
        return '<li><button type="button"' + atual + ' data-nome="' + esc(item.nome) + '" title="' + esc(item.nome) +
          (outro ? " (em edição por " + esc(outro) + ")" : "") + '">' +
          (outro ? '<span class="cadeado">' + ICONE_CADEADO + "</span>" : "") + esc(item.nome) +
          (detalhe ? '<small class="rasc-pasta">' + esc(detalhe) + "</small>" : "") + "</button></li>";
      }).join("")
    : '<li><span class="fraco">' + (buscando ? "nenhum rascunho com essa busca" : "nenhum rascunho") + "</span></li>";
}

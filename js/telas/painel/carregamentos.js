import { montarMenu } from "../../componentes/menu.js";
import { sessao } from "../../nucleo/sessao.js";
import * as painel from "../../servicos/painel.js";
import { $, dataBr, esc, estado } from "./contexto.js";
import { pintarEventos } from "./eventos.js";
import { pintarExecucoes } from "./execucoes.js";
import { pintarDuracao, pintarLinhaDoTempo, pintarSerie } from "./graficos.js";
import { pintarIndicadores } from "./indicadores.js";
import { esconderRecursos, pintarRecursos } from "./recursos.js";
import { conexao, dataProxima, pintarEstado } from "./vivo.js";

/* ── filtro de dia ───────────────────────────────────────────── */

export function preencherDatas(datas) {
  if (!Array.isArray(datas) || !datas.length) return;
  if (datas.join() === estado.datas.join()) return;
  estado.datas = datas;
  const sel = $("filtro-data");
  sel.innerHTML = datas.map((d) => '<option value="' + esc(d) + '">' + esc(dataBr(d)) + "</option>").join("");
  sel.value = estado.dia && datas.includes(estado.dia) ? estado.dia : datas[0];
}

export function escolherDia(dia) {
  if (!dia || dia === estado.dia) return;
  estado.dia = dia;
  const sel = $("filtro-data");
  if (![...sel.options].some((o) => o.value === dia)) {
    sel.insertAdjacentHTML("beforeend", '<option value="' + esc(dia) + '">' + esc(dataBr(dia)) + "</option>");
  }
  sel.value = dia;
  ["graf-linha", "graf-duracao"].forEach((id) => $(id).classList.add("recarregando"));
  carregarDia();
}

$("filtro-data").addEventListener("change", (e) => escolherDia(e.target.value));

/* ── carregamentos ───────────────────────────────────────────── */

export const avisar = (onde) => (erro) => { if (erro.status !== 401) console.warn(onde + ":", erro.message); };

export async function carregarEstado() {
  try {
    pintarEstado(await painel.estado());
    conexao(true);
  } catch (erro) {
    if (erro.status === 401) return;  // o núcleo HTTP já redirecionou
    conexao(false);
  }
}

export async function carregarHistorico() {
  try {
    const dados = await painel.historico(estado.dia);
    preencherDatas(dados.datas);
    if (!estado.dia && dados.data) estado.dia = dados.data;
    estado.historico = dados;
    pintarIndicadores();
    pintarLinhaDoTempo();
    pintarExecucoes();
    pintarSerie();
  } catch (erro) { avisar("historico")(erro); }
  $("graf-linha").classList.remove("recarregando");
}

export async function carregarSerie() {
  try {
    estado.serie = await painel.serie();
    pintarSerie();
    pintarIndicadores();
  } catch (erro) { avisar("serie")(erro); }
}

export async function carregarDuracoes() {
  try {
    estado.duracoes = await painel.duracoes(estado.dia);
    pintarDuracao();
  } catch (erro) { avisar("duracoes")(erro); }
  $("graf-duracao").classList.remove("recarregando");
}

export async function carregarEventos() {
  try {
    estado.eventos = await painel.eventos(estado.dia, estado.nivel);
    pintarEventos();
  } catch (erro) { avisar("eventos")(erro); }
}

export async function carregarRecursos() {
  try {
    pintarRecursos(await painel.recursos());
  } catch (erro) {
    if (erro.status === 404) esconderRecursos();
    else avisar("recursos")(erro);
  }
}

export const carregarDia = () => Promise.all([carregarHistorico(), carregarDuracoes(), carregarEventos()]);

export async function iniciarLogos() {
  const empresa = $("logo-empresa");
  const grupo = $("logo-grupo");
  [empresa, grupo].forEach((img) => {
    img.addEventListener("load", () => { img.hidden = false; }, { once: true });
    img.addEventListener("error", () => { img.hidden = true; }, { once: true });
  });
  empresa.src = painel.urlLogo("empresa");
  grupo.src = painel.urlLogo("grupo");
}

export async function iniciar() {
  try {
    await sessao();
  } catch (_) {
    return;  // 401: o núcleo HTTP já mandou para o login
  }
  iniciarLogos();
  montarMenu();
  await carregarEstado();
  await carregarHistorico();
  await Promise.all([carregarSerie(), carregarDuracoes(), carregarEventos(), carregarRecursos()]);

  setInterval(carregarEstado, 2000);
  setInterval(carregarDia, 10000);
  setInterval(carregarSerie, 60000);
  setInterval(carregarRecursos, 10000);  // o back mede a cada 10 s
}


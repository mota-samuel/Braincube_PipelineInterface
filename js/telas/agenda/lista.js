import * as agenda from "../../servicos/agenda.js";
import { rotuloSchedule } from "./agendamento.js";
import { INTERVALO_POLL_MS, el, esc, mostrarErroGeral, state } from "./contexto.js";

// --- carregar e renderizar --------------------------------------------

export async function carregar() {
  try {
    const dados = await agenda.listar();
    state.jobs = dados.jobs || [];
    state.consultas = dados.consultas || { nomes: [], aviso: null };
    state.cooldown = dados.retry_cooldown_minutes;

    renderAviso();
    renderJobs();
    mostrarErroGeral("");
  } catch (erro) {
    mostrarErroGeral("Não foi possível carregar a agenda: " + erro.message);
  }
}

export function renderAviso() {
  const caixa = el("aviso");
  const aviso = state.consultas.aviso;
  if (!aviso) { caixa.hidden = true; caixa.textContent = ""; return; }
  caixa.hidden = false;
  caixa.textContent =
    "Lista de consultas indisponível — " + aviso +
    ". A validação de nomes está suspensa: o backend aceita qualquer nome digitado.";
}

export function renderJobs() {
  const corpo = el("corpo-jobs");
  el("vazio").hidden = state.jobs.length > 0;

  corpo.innerHTML = state.jobs.map((job, indice) => {
    const ativo = job.enabled !== false;
    const consultas = (job.queries || []).map((q) => '<span class="chip">' + esc(q) + "</span>").join("");
    return (
      '<tr class="' + (ativo ? "" : "linha-parada") + '" data-indice="' + indice + '">' +
        '<td data-rotulo="Job"><span class="nome-job">' + esc(job.name) + "</span></td>" +
        '<td data-rotulo="Agendamento">' + esc(rotuloSchedule(job.schedule)) +
          ' <span class="fraco">(' + esc(job.schedule) + ")</span></td>" +
        '<td data-rotulo="Consultas"><div class="chips">' + (consultas || '<span class="fraco">nenhuma</span>') + "</div></td>" +
        '<td data-rotulo="Situação"><span class="selo ' + (ativo ? "ativo" : "pausado") + '">' +
          (ativo ? "ativo" : "pausado") + "</span></td>" +
        '<td data-rotulo="Ações"><div class="linha-acoes">' +
          (state.podeEditar ? '<button type="button" data-acao="editar">editar</button>' +
            '<button type="button" data-acao="pausar">' + (ativo ? "pausar" : "ativar") + "</button>" : "") +
          '<button type="button" data-acao="executar">rodar</button>' +
          (state.podeEditar ? '<button type="button" data-acao="excluir" class="perigo">excluir</button>' : "") +
        "</div></td>" +
      "</tr>"
    );
  }).join("");
}

export function renderExecucoes() {
  const corpo = el("corpo-exec");
  el("exec-vazio").hidden = state.execucoes.length > 0;

  corpo.innerHTML = state.execucoes.map((r) => {
    const inicio = String(r.inicio || "").replace("T", " ").slice(0, 19);
    const duracao = r.duracao_s == null ? "—" : r.duracao_s + "s";
    const linhas = r.linhas == null ? "—" : String(r.linhas);
    return (
      "<tr>" +
        '<td data-rotulo="Início">' + esc(inicio) + "</td>" +
        '<td data-rotulo="Job">' + esc(r.job) + "</td>" +
        '<td data-rotulo="Consulta">' + esc(r.consulta) + "</td>" +
        '<td data-rotulo="Status"><span class="selo ' + esc(r.status) + '">' + esc(r.status) + "</span></td>" +
        '<td data-rotulo="Duração">' + esc(duracao) + "</td>" +
        '<td data-rotulo="Linhas">' + esc(linhas) + "</td>" +
        '<td data-rotulo="Detalhe">' + (r.erro ? esc(r.erro) : '<span class="fraco">—</span>') + "</td>" +
      "</tr>"
    );
  }).join("");
}

export async function carregarExecucoes() {
  try {
    const dados = await agenda.execucoes();
    state.execucoes = dados.execucoes || [];
    renderExecucoes();
    agendarPolling();
  } catch (_) {
    // silencioso: a lista é informativa e não deve poluir a tela
  }
}

export function agendarPolling() {
  const emAndamento = state.execucoes.some((r) => r.status === "executando");
  if (emAndamento && !state.timer) {
    state.timer = setInterval(carregarExecucoes, INTERVALO_POLL_MS);
  } else if (!emAndamento && state.timer) {
    clearInterval(state.timer);
    state.timer = null;
  }
}

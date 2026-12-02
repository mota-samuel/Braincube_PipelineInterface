import * as agenda from "../../servicos/agenda.js";
import { rotuloSchedule } from "./agendamento.js";
import { el, esc, mostrarErroGeral, state } from "./contexto.js";
import { carregar, carregarExecucoes } from "./lista.js";

// --- ações da tabela --------------------------------------------------

export async function alternarAtivo(job) {
  try {
    await agenda.alterar(job.name, { enabled: job.enabled === false });
    await carregar();
  } catch (erro) {
    mostrarErroGeral("Não foi possível alterar o job " + job.name + ": " + erro.message);
  }
}

export async function excluir(job) {
  const confirmado = window.confirm(
    "Excluir o job \"" + job.name + "\"?\n\n" +
    "O agendamento sai do schedule.yaml. O histórico já registrado é mantido."
  );
  if (!confirmado) return;

  try {
    await agenda.excluir(job.name);
    await carregar();
  } catch (erro) {
    mostrarErroGeral("Não foi possível excluir " + job.name + ": " + erro.message);
  }
}

export function abrirExecucao(job) {
  state.jobParaExecutar = job;
  el("exec-erro").hidden = true;
  el("exec-alvo").textContent = job.name + " · " + rotuloSchedule(job.schedule);

  const select = el("e-consulta");
  select.innerHTML = (job.queries || [])
    .map((q) => '<option value="' + esc(q) + '">' + esc(q) + "</option>")
    .join("");

  el("btn-exec-rodar").disabled = job.enabled === false || !select.options.length;
  if (job.enabled === false) {
    mostrarErroExecucao("Este job está pausado. Ative-o antes de rodar uma consulta.");
  }

  el("dlg-executar").showModal();
}

export function mostrarErroExecucao(mensagem) {
  const caixa = el("exec-erro");
  caixa.hidden = false;
  caixa.textContent = mensagem;
}

export async function executar(evento) {
  evento.preventDefault();
  el("exec-erro").hidden = true;

  const job = state.jobParaExecutar;
  const consulta = el("e-consulta").value;
  if (!job || !consulta) return;

  const botao = el("btn-exec-rodar");
  botao.disabled = true;

  try {
    await agenda.executar(job.name, consulta);
    el("dlg-executar").close();
    await carregarExecucoes();
  } catch (erro) {
    mostrarErroExecucao(erro.message);
  } finally {
    botao.disabled = false;
  }
}

/* Tela de agenda: cria, edita, pausa e exclui jobs do schedule.yaml,
 * além de disparar uma consulta isolada e acompanhar o resultado.
 *
 * Toda validação séria acontece no backend. Aqui só evitamos enviar
 * formulário claramente inválido, para a mensagem de erro vir do lugar
 * que é fonte de verdade.
 *
 * Módulos: contexto (estado), agendamento (regras puras do texto de
 * agendamento), lista, formulario, acoes e main (eventos).
 */
import { montarMenu } from "../../componentes/menu.js";
import { pode, sessao } from "../../nucleo/sessao.js";
import { abrirExecucao, alternarAtivo, excluir, executar } from "./acoes.js";
import { el, state } from "./contexto.js";
import { abrirFormulario, atualizarCamposFrequencia, consultasSelecionadas, renderConsultas, salvar } from "./formulario.js";
import { carregar, carregarExecucoes } from "./lista.js";

// --- eventos ----------------------------------------------------------

export function ligarEventos() {
  el("btn-atualizar").addEventListener("click", () => { carregar(); carregarExecucoes(); });
  el("btn-novo").addEventListener("click", () => abrirFormulario(null));
  el("btn-cancelar").addEventListener("click", () => el("dlg-job").close());
  el("btn-exec-cancelar").addEventListener("click", () => el("dlg-executar").close());
  el("form-job").addEventListener("submit", salvar);
  el("form-executar").addEventListener("submit", executar);

  ["f-tipo", "f-hora", "f-dia-semana", "f-dia-mes", "f-intervalo"]
    .forEach((id) => el(id).addEventListener("input", atualizarCamposFrequencia));

  el("btn-add-consulta").addEventListener("click", () => {
    const campo = el("f-consulta-manual");
    const nome = campo.value.trim();
    if (!nome) return;
    const selecionadas = consultasSelecionadas();
    if (!selecionadas.includes(nome)) selecionadas.push(nome);
    renderConsultas(selecionadas);
    campo.value = "";
  });

  el("f-consulta-manual").addEventListener("keydown", (evento) => {
    if (evento.key === "Enter") {
      evento.preventDefault();
      el("btn-add-consulta").click();
    }
  });

  el("corpo-jobs").addEventListener("click", (evento) => {
    const botao = evento.target.closest("button[data-acao]");
    if (!botao) return;

    const linha = botao.closest("tr");
    const job = state.jobs[Number(linha.dataset.indice)];
    if (!job) return;

    const acao = botao.dataset.acao;
    if (acao !== "executar" && !state.podeEditar) return;
    if (acao === "editar") abrirFormulario(job);
    else if (acao === "pausar") alternarAtivo(job);
    else if (acao === "executar") abrirExecucao(job);
    else if (acao === "excluir") excluir(job);
  });
}

export async function iniciar() {
  montarMenu();
  try {
    state.podeEditar = pode(await sessao(), "agenda.editar");
  } catch (_) {
    state.podeEditar = false;
  }
  el("btn-novo").hidden = !state.podeEditar;
  el("vazio").textContent = state.podeEditar
    ? 'Nenhum job cadastrado. Use "Novo job" para criar o primeiro.'
    : "Nenhum job cadastrado.";
  ligarEventos();
  carregar();
  carregarExecucoes();
}

iniciar();

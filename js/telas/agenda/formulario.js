import * as agenda from "../../servicos/agenda.js";
import { decomporSchedule, montarSchedule } from "./agendamento.js";
import { el, esc, state } from "./contexto.js";
import { carregar } from "./lista.js";

// --- formulário -------------------------------------------------------

export function atualizarCamposFrequencia() {
  const tipo = el("f-tipo").value;
  el("f-hora").hidden = tipo === "every";
  el("f-dia-semana").hidden = tipo !== "weekly";
  el("f-dia-mes").hidden = tipo !== "monthly";
  el("f-intervalo").hidden = tipo !== "every";

  try {
    el("f-preview").textContent = "Vai gravar: " + montarSchedule(camposSchedule());
  } catch (erro) {
    el("f-preview").textContent = erro.message;
  }
}

/* Valores do agendamento como estão no formulário. */
export function camposSchedule() {
  return {
    tipo: el("f-tipo").value,
    hora: el("f-hora").value,
    diaSemana: el("f-dia-semana").value,
    diaMes: el("f-dia-mes").value,
    intervalo: el("f-intervalo").value,
  };
}

export function renderConsultas(selecionadas) {
  const alvo = el("f-consultas");
  const nomes = [...(state.consultas.nomes || [])];
  selecionadas.forEach((nome) => { if (!nomes.includes(nome)) nomes.push(nome); });

  if (!nomes.length) {
    alvo.innerHTML = '<p class="fraco">Nenhuma consulta encontrada na pasta configurada. Digite os nomes no campo abaixo.</p>';
    return;
  }

  alvo.innerHTML = nomes.map((nome) => (
    '<label class="opcao"><input type="checkbox" value="' + esc(nome) + '"' +
    (selecionadas.includes(nome) ? " checked" : "") +
    "><span>" + esc(nome) + "</span></label>"
  )).join("");
}

export function consultasSelecionadas() {
  return Array.from(el("f-consultas").querySelectorAll("input[type=checkbox]:checked"))
    .map((i) => i.value);
}

export function abrirFormulario(job) {
  state.jobEmEdicao = job || null;
  el("dlg-erro").hidden = true;

  const editando = Boolean(job);
  el("dlg-titulo").textContent = editando ? "Editar job" : "Novo job";
  el("f-nome").value = editando ? job.name : "";
  el("f-nome").disabled = editando;
  el("f-ativo").checked = editando ? job.enabled !== false : true;

  const d = decomporSchedule(editando ? job.schedule : "daily 08:00");
  el("f-tipo").value = d.tipo;
  el("f-hora").value = d.hora || "08:00";
  el("f-dia-semana").value = d.diaSemana || "mon";
  el("f-dia-mes").value = d.diaMes || 1;
  el("f-intervalo").value = d.intervalo || 60;

  renderConsultas(editando ? (job.queries || []) : []);
  atualizarCamposFrequencia();

  if (d.desconhecido) {
    mostrarErroDialogo(
      'O agendamento atual ("' + d.desconhecido + '") não segue o formato conhecido. ' +
      "Ao salvar, ele será substituído pelo que estiver no formulário."
    );
  }

  el("dlg-job").showModal();
  if (!editando) el("f-nome").focus();
}

export function mostrarErroDialogo(mensagem) {
  const caixa = el("dlg-erro");
  caixa.hidden = false;
  caixa.textContent = mensagem;
}

export async function salvar(evento) {
  evento.preventDefault();
  el("dlg-erro").hidden = true;

  let payload;
  try {
    const nome = el("f-nome").value.trim();
    if (!nome) throw new Error("informe o nome do job");
    if (nome.includes("/")) throw new Error("o nome não pode conter '/'");

    const queries = consultasSelecionadas();
    if (!queries.length) throw new Error("selecione ao menos uma consulta");

    payload = {
      name: nome,
      schedule: montarSchedule(camposSchedule()),
      queries,
      enabled: el("f-ativo").checked,
    };
  } catch (erro) {
    mostrarErroDialogo(erro.message);
    return;
  }

  const botao = el("btn-salvar");
  botao.disabled = true;

  try {
    if (state.jobEmEdicao) {
      await agenda.alterar(state.jobEmEdicao.name, {
        schedule: payload.schedule,
        queries: payload.queries,
        enabled: payload.enabled,
      });
    } else {
      await agenda.criar(payload);
    }
    el("dlg-job").close();
    await carregar();
  } catch (erro) {
    mostrarErroDialogo(erro.message);
  } finally {
    botao.disabled = false;
  }
}

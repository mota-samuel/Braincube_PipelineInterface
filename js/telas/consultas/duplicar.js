import * as consultas from "../../servicos/consultas.js";
import { abrir, mostrarErroGeral } from "./abrir.js";
import { fecharAvancado } from "./avancado.js";
import { el, state } from "./contexto.js";
import { renderFormulario } from "./controles.js";
import { renderEtapas, renderFaixa } from "./faixa.js";
import { carregarLista } from "./lista.js";
import { mostrarMetricas } from "./preview.js";
import { cancelarSalvamentoAgendado, marcarPendente, renderErros, salvar } from "./salvamento.js";

// --- duplicar ----------------------------------------------------------

export function abrirDuplicar() {
  if (!state.nome) return;
  el("duplicar-origem").textContent = state.nome;
  const nomes = new Set([...(state.lista.publicadas || []), ...(state.lista.rascunhos || [])]
    .map((item) => item.nome));
  let sugestao = state.nome + "_copia";
  for (let n = 2; nomes.has(sugestao); n++) sugestao = state.nome + "_copia" + n;
  el("duplicar-nome").value = sugestao;
  el("duplicar-erro").hidden = true;
  el("dlg-duplicar").showModal();
  el("duplicar-nome").select();
}

export async function duplicar(evento) {
  evento.preventDefault();
  const origem = state.nome;
  const novo = el("duplicar-nome").value.trim();
  const caixa = el("duplicar-erro");
  if (!novo) {
    caixa.hidden = false;
    caixa.textContent = "informe o nome da cópia";
    return;
  }
  try {
    // A cópia parte do rascunho salvo: grava antes o que ainda está pendente.
    if (state.pendente) {
      cancelarSalvamentoAgendado();
      await salvar(false);
    }
    await consultas.duplicar(origem, novo);
    el("dlg-duplicar").close();
    await carregarLista();
    await abrir(novo);
    el("form-estado").textContent = "cópia criada a partir de " + origem + " (rascunho)";
  } catch (erro) {
    caixa.hidden = false;
    caixa.textContent = erro.message;
  }
}

export async function excluir() {
  if (!state.nome) return;
  const nome = state.nome;

  try {
    const refs = await consultas.referencias(nome);
    const usos = [];
    if ((refs.jobs || []).length) usos.push("jobs: " + refs.jobs.join(", "));
    if ((refs.consultas || []).length) usos.push("consultas: " + refs.consultas.join(", "));

    const aviso = usos.length
      ? "\n\nATENÇÃO: em uso por " + usos.join("; ") + ". Remover quebra essas execuções."
      : "";

    if (!window.confirm('Excluir "' + nome + '"?\n\nUm backup datado é guardado.' + aviso)) {
      return;
    }

    cancelarSalvamentoAgendado();
    state.geracao += 1;
    await state.fila;  // aguarda gravação em curso antes de apagar

    await consultas.excluir(nome, usos.length > 0);

    state.nome = null;
    state.esquema = null;
    state.valores = {};
    state.filtro = {};
    state.filtroPublicado = {};
    state.regras = [];
    state.erros = [];
    fecharAvancado();
    renderFormulario();
    renderErros([]);
    el("form-nome").textContent = "selecione uma consulta";
    el("form-estado").textContent = "—";
    el("btn-publicar").disabled = true;
    el("btn-excluir").disabled = true;
    el("btn-duplicar").disabled = true;
    el("btn-descartar").disabled = true;
    el("estrutura").innerHTML = "";
    el("preview-tabela").innerHTML = "";
    mostrarMetricas(null);
    el("preview-info").textContent = "";
    marcarPendente(false);
    renderFaixa();
    renderEtapas();
    await carregarLista();
  } catch (erro) {
    mostrarErroGeral("Não foi possível excluir: " + erro.message);
  }
}

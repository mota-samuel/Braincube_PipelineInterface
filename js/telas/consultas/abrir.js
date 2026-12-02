import { encerrarEdicao, iniciarEdicao } from "./edicao.js";
import { renderHistorico } from "./historico.js";
import * as consultas from "../../servicos/consultas.js";
import { el, state } from "./contexto.js";
import { renderFormulario } from "./controles.js";
import { renderLista } from "./lista.js";
import { mostrarMetricas } from "./preview.js";
import { mostrarAvisoRascunho } from "./publicar.js";
import { cancelarSalvamentoAgendado, marcarPendente, renderErros } from "./salvamento.js";

// --- abrir -------------------------------------------------------------

export async function abrir(nome, { recarregar = false } = {}) {
  if (!recarregar && state.pendente && state.nome && state.nome !== nome) {
    const continuar = window.confirm(
      "Há alterações não salvas em " + state.nome + ". Trocar de consulta agora?"
    );
    if (!continuar) return;
  }

  try {
    const dados = await consultas.formulario(nome);

    // A partir daqui, salvamentos pendentes da consulta anterior são
    // descartados: a tela passa a representar a consulta nova.
    cancelarSalvamentoAgendado();
    state.geracao += 1;
    if (state.nome && state.nome !== nome) encerrarEdicao(state.nome);

    state.nome = nome;
    state.erros = [];
    if (dados.esquema) state.esquema = dados.esquema;
    state.valores = dados.valores || {};
    state.filtro = dados.filtro || {};
    state.filtroPublicado = dados.filtro_publicado || {};
    state.regras = dados.regras || [];
    state.variaveis = dados.variaveis || [];
    state.etapaAtiva = null;
    state.filtroArvore = null;
    state.erroFiltro = null;
    state.publicado = Boolean(dados.tem_publicado) && !dados.tem_rascunho;

    el("form-nome").textContent = nome;
    el("form-estado").textContent = dados.tem_rascunho
      ? "rascunho carregado" : "versão publicada";
    el("btn-publicar").disabled = !dados.tem_rascunho;
    el("btn-descartar").disabled = !dados.tem_rascunho;
    el("btn-excluir").disabled = !dados.tem_publicado;
    el("btn-duplicar").disabled = false;
    el("btn-exportar").disabled = false;
    marcarPendente(false);

    mostrarAvisoRascunho(dados.rascunho_desatualizado);

    const caixa = el("aviso");
    if (dados.aviso_filtro) {
      caixa.hidden = false;
      caixa.textContent = dados.aviso_filtro;
    } else if (dados.aviso_formatacao) {
      caixa.hidden = false;
      caixa.textContent = dados.aviso_formatacao;
    }

    renderFormulario();
    renderErros(dados.erros || []);
    renderLista();
    mostrarErroGeral("");
    el("estrutura").innerHTML = "";
    el("preview-info").textContent = "";
    el("preview-tabela").innerHTML = "";
    mostrarMetricas(null);
    renderHistorico(dados.historico);
    await iniciarEdicao(nome);
  } catch (erro) {
    mostrarErroGeral("Não foi possível abrir " + nome + ": " + erro.message);
  }
}

export function mostrarErroGeral(msg) {
  const caixa = el("erro-geral");
  caixa.hidden = !msg;
  caixa.textContent = msg || "";
}

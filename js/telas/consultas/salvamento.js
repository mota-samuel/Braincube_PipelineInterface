import { tratarRecusaDeEdicao } from "./edicao.js";
import { renderHistorico } from "./historico.js";
import * as consultas from "../../servicos/consultas.js";
import { gruposComErro, renderResumoAvancado } from "./avancado.js";
import { DEBOUNCE_SALVAR, el, esc, qs, qsa, state } from "./contexto.js";
import { mostrarEtapaAtiva } from "./etapa.js";
import { renderEtapas } from "./faixa.js";
import { carregarLista } from "./lista.js";

// --- coletar e sincronizar ---------------------------------------------

export function lerValorControle(control) {
  if (control.tagName === "SELECT" && control.dataset.sub) {
    if (control.value === "true") return true;
    if (control.value === "false") return false;
  }
  if (control.type === "checkbox") return control.checked;
  return control.value;
}

export function coletar() {
  const valores = {};
  qsa("input[data-chave], select[data-chave], textarea[data-chave]")
    .forEach((control) => {
      valores[control.dataset.chave] = lerValorControle(control);
    });

  qsa(".objetos[data-chave]").forEach((bloco) => {
    const chave = bloco.dataset.chave;
    if (chave.startsWith("rules.")) return;
    valores[chave] = Array.from(bloco.querySelectorAll(".objeto")).map((linha) => {
      const registro = {};
      linha.querySelectorAll("[data-sub]").forEach((control) => {
        registro[control.dataset.sub] = lerValorControle(control);
      });
      return registro;
    });
  });

  /* Filtro como JSON. Objeto vazio e texto vazio significam "sem filtro",
   * que o backend traduz removendo a chave do arquivo. Essa remoção só é
   * liberada depois de confirmação, em executarSalvar(interativo). */
  let filtro = {};
  let erroFiltro = null;
  const area = qs("[data-filtro]");
  if (area) {
    const texto = area.value.trim();
    if (texto) {
      try {
        const lido = JSON.parse(texto);
        if (typeof lido !== "object" || lido === null || Array.isArray(lido)) {
          erroFiltro = "o filtro precisa ser um objeto JSON, como " +
            '{"BETWEEN": ["dataset", "{window.start}", "{window.end}"]}';
        } else {
          filtro = lido;
        }
      } catch (erro) {
        erroFiltro = "JSON do filtro inválido: " + erro.message;
      }
    }
    // Editor visual com condição incompleta: não salva um filtro pela metade.
    if (!erroFiltro && area.dataset.erroVisual) erroFiltro = area.dataset.erroVisual;
  }

  const regras = [];
  qsa('.grupo[data-grupo="rules"] .regra').forEach((bloco) => {
    const indice = Number(bloco.dataset.indice);
    const original = state.regras[indice] || {};
    const seletor = bloco.querySelector("[data-regra-tipo]");
    const tipo = (seletor && seletor.value) || original.type;
    const regra = { type: tipo };

    bloco.querySelectorAll("[data-regra-campo]").forEach((control) => {
      const chave = control.dataset.regraCampo;
      if (control.dataset.tipo === "lista") {
        regra[chave] = control.value.split("\n").map((v) => v.trim()).filter(Boolean);
      } else {
        regra[chave] = control.value;
      }
    });

    bloco.querySelectorAll(".objetos[data-chave]").forEach((sub) => {
      const partes = sub.dataset.chave.split(".");
      const nomeCampo = partes[partes.length - 1];
      regra[nomeCampo] = Array.from(sub.querySelectorAll(".objeto")).map((linha) => {
        const registro = {};
        linha.querySelectorAll("[data-sub]").forEach((control) => {
          registro[control.dataset.sub] = lerValorControle(control);
        });
        return registro;
      });
    });

    regras.push(regra);
  });

  return { valores, filtro, regras, erroFiltro };
}

export function sincronizarTela() {
  const dados = coletar();
  state.valores = dados.valores;
  state.filtro = dados.filtro;
  state.regras = dados.regras;
  state.erroFiltro = dados.erroFiltro;
}

export function marcarPendente(valor) {
  state.pendente = Boolean(valor);
  if (valor) state.edicoes += 1;
  const alvo = el("form-estado");
  alvo.classList.toggle("pendente", state.pendente);
  if (state.pendente) alvo.textContent = "alterações não salvas…";
}

// O pop-up cobre o formulário: o estado de salvamento é espelhado nele.
export function espelharEstado() {
  const origem = el("form-estado");
  if (!origem) return;
  ["avancado-estado", "etapa-estado"].forEach((id) => {
    const destino = el(id);
    if (!destino) return;
    destino.textContent = origem.textContent;
    destino.classList.toggle("pendente", origem.classList.contains("pendente"));
  });
}

export function agendarSalvar() {
  if (state.somenteLeitura) return;  // outra pessoa edita: nada é gravado
  clearTimeout(state.timer);
  state.timer = setTimeout(() => salvar(false), DEBOUNCE_SALVAR);
}

export function cancelarSalvamentoAgendado() {
  clearTimeout(state.timer);
  state.timer = null;
}

/* Enfileira: cada salvamento espera o anterior. Captura a geração atual:
 * se a consulta mudar antes de ele rodar, ele não faz nada. */
export function salvar(interativo = false) {
  if (state.somenteLeitura) return Promise.resolve(false);
  const geracao = state.geracao;
  const tarefa = state.fila.then(() => executarSalvar(interativo, geracao));
  state.fila = tarefa.catch(() => false);
  return tarefa;
}

/* interativo=false vem do debounce: nunca abre diálogo. Quando a remoção
 * do filtro exigiria confirmação, ele aborta e o rascunho mantém o filtro
 * anterior. interativo=true vem de Executar e Publicar: aí sim pergunta. */
export async function executarSalvar(interativo, geracao) {
  if (geracao !== state.geracao || !state.nome || !state.esquema) return false;

  const nome = state.nome;
  const dados = coletar();
  state.valores = dados.valores;
  state.filtro = dados.filtro;
  state.regras = dados.regras;
  state.erroFiltro = dados.erroFiltro;

  if (dados.erroFiltro) {
    renderErros([{ campo: "filter", mensagem: dados.erroFiltro }]);
    el("btn-publicar").disabled = true;
    el("form-estado").textContent = "filtro inválido";
    return false;
  }

  const publicado = state.filtroPublicado || {};
  const tinhaFiltro = Object.keys(publicado).length > 0;
  const semFiltro = Object.keys(dados.filtro).length === 0;
  let confirmarRemocao = false;

  if (tinhaFiltro && semFiltro) {
    if (!interativo) {
      el("form-estado").textContent =
        "remoção do filtro pendente: use Executar ou Publicar para confirmar";
      el("btn-publicar").disabled = true;
      return false;
    }
    const ok = window.confirm(
      "O filtro desta consulta será removido do rascunho.\n\n" +
      "Versão publicada: " + JSON.stringify(publicado) + "\n\n" +
      "Sem filtro a consulta costuma falhar na API. Confirmar remoção?"
    );
    if (!ok) {
      el("form-estado").textContent = "remoção do filtro cancelada";
      return false;
    }
    confirmarRemocao = true;
  }

  const edicoesNoEnvio = state.edicoes;

  try {
    const resultado = await consultas.salvarFormulario(nome, {
        valores: dados.valores,
        filtro: dados.filtro,
        regras: dados.regras,
        confirmar_remocao_filtro: confirmarRemocao,
      }
    );

    // Trocou de consulta durante o envio: a gravação já ocorreu para a
    // consulta antiga, mas a tela atual não deve ser alterada por ela.
    if (geracao !== state.geracao) return Boolean(resultado.ok);

    const alteracoes = resultado.alteracoes || {};
    state.alteracoes = alteracoes.linhas || [];
    state.publicado = false;

    renderErros(resultado.erros || []);
    renderEstrutura(resultado.estrutura);
    if (resultado.historico) renderHistorico(resultado.historico);

    const semMudanca = Boolean(alteracoes.igual) && Boolean(alteracoes.tem_publicado);
    el("btn-publicar").disabled = !resultado.ok || semMudanca;
    el("btn-descartar").disabled = !alteracoes.tem_rascunho;

    // Se o usuário editou durante o envio, o aviso "não salvo" permanece.
    if (state.edicoes === edicoesNoEnvio) marcarPendente(false);
    el("form-estado").textContent = resultado.ok
      ? (semMudanca ? "sem alterações" : "rascunho salvo")
      : "corrija os erros";

    renderResumoAvancado();

    if (resultado.aviso_formatacao) {
      const caixa = el("aviso");
      caixa.hidden = false;
      caixa.textContent = resultado.aviso_formatacao;
    }

    if (!(state.lista.rascunhos || []).some((r) => r.nome === nome)) {
      carregarLista();
    }

    return Boolean(resultado.ok);
  } catch (erro) {
    if (geracao !== state.geracao) return false;
    if (tratarRecusaDeEdicao(erro)) {
      el("form-estado").textContent = "não salvo: " + erro.message;
      return false;
    }
    el("form-estado").textContent = "falha ao salvar: " + erro.message;
    renderErros([{ campo: null, mensagem: erro.message }]);
    return false;
  }
}

export function renderErros(erros) {
  state.erros = erros || [];
  const html = state.erros.length
    ? "<ul>" + state.erros.map((e) =>
        "<li>" + (e.campo ? "<b>" + esc(e.campo) + "</b>: " : "") + esc(e.mensagem) + "</li>"
      ).join("") + "</ul>"
    : "";
  ["erros", "avancado-erros-lista"].forEach((id) => {
    const caixa = el(id);
    caixa.hidden = !html;
    caixa.innerHTML = html;
  });

  // Selo no botão e marca nas abas que têm erro.
  const comErro = gruposComErro();
  const selo = el("avancado-erros");
  selo.hidden = comErro.size === 0;
  selo.textContent = comErro.size ? String(comErro.size) : "";
  selo.title = comErro.size ? comErro.size + " seção(ões) com erro" : "";
  el("avancado-abas").querySelectorAll("[data-aba]").forEach((b) => {
    b.classList.toggle("com-erro", comErro.has(b.dataset.aba));
  });
  renderResumoAvancado();
  renderEtapas();
  if (el("dlg-etapa").open) mostrarEtapaAtiva();
}

export function renderEstrutura(estrutura) {
  const alvo = el("estrutura");
  if (!estrutura) {
    alvo.innerHTML = "";
    return;
  }
  const etapas = (estrutura.regras || []).map((r, i) =>
    '<span class="etapa"><b>' + (i + 1) + ".</b> " + esc(r.tipo) + "</span>");
  const meta = [
    estrutura.colunas_saida.length + " coluna(s) de saída",
    "janela " + (estrutura.janela || (estrutura.janela_anos + " ano(s)")),
  ];
  if (estrutura.compose) meta.push("composta");
  else if (estrutura.data_source) meta.push("origem " + estrutura.data_source);
  alvo.innerHTML = (etapas.join("") || '<span class="meta">sem regras</span>') +
    '<span class="meta">' + esc(meta.join(" · ")) + "</span>" +
    (estrutura.avisos || []).map((a) =>
      '<span class="meta">⚠ ' + esc(a) + "</span>").join("");
}

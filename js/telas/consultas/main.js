import { sessao } from "../../nucleo/sessao.js";
import { exigirPermissao } from "../../componentes/acesso.js";
import { ligarEdicao } from "./edicao.js";
import { ligarExportacao } from "./exportar.js";
import { trocarExtensao } from "./tipo-arquivo.js";
import { renderHistorico } from "./historico.js";
/* Editor de consultas por formulário.
 *
 * O front não conhece campo nenhum: recebe o esquema do backend e monta a
 * tela. O YAML nunca é exibido — o usuário só aplica mudanças.
 *
 * Fluxo: escolher consulta → editar campos → salvar (vira rascunho) →
 * pré-visualizar → publicar com resumo das alterações.
 *
 * Regras contra perda de dados:
 *   1. antes de qualquer re-render, a tela é sincronizada para o state —
 *      senão o redesenho descarta o que foi digitado;
 *   2. o filtro é editado como JSON e a remoção total exige confirmação,
 *      porque a API do Braincube responde HTTP 500 sem filtro;
 *   3. o salvamento automático nunca abre diálogo: quando a remoção exige
 *      confirmação, ele aborta e espera uma ação explícita;
 *   4. salvamentos são enfileirados, nunca concorrentes;
 *   5. ao trocar de consulta, descartar ou excluir, os salvamentos pendentes
 *      da consulta anterior são invalidados por "geração" e não tocam a
 *      tela nova.
 *
 * Etapas (regras): editadas no pop-up #dlg-etapa, aberto pela lista "Etapas
 * aplicadas" ou ao adicionar uma etapa. Todas as etapas ficam renderizadas
 * em #campos-etapas (a coleta lê todas); só a ativa aparece. Assim a coluna
 * central fica livre para a pré-visualização, como no Power Query.
 *
 * Configurações avançadas: grupos marcados com `avancado` no esquema são
 * desenhados no pop-up #dlg-avancado (em #campos-avancados) em vez de no
 * formulário principal (#campos). O pop-up é fixo no HTML, então redesenhar
 * o formulário não o fecha. Coleta, eventos e ajuda olham as duas áreas.
 *
 * Módulos (js/telas/consultas/):
 *   contexto.js    estado da tela, áreas do formulário, grupos avançados
 *   lista.js       consultas publicadas e rascunhos
 *   controles.js   campos do esquema, filtro visual e seletor de definições
 *   avancado.js    pop-up de configurações avançadas
 *   faixa.js       faixa de ações (estilo Power Query) e lista de etapas
 *   etapa.js       pop-up de edição de uma etapa
 *   salvamento.js  coletar, sincronizar e salvar (fila e geração)
 *   abrir.js       abrir uma consulta
 *   preview.js     pré-visualização e rodapé de métricas
 *   publicar.js    publicar e descartar
 *   duplicar.js    duplicar e excluir
 *   ajuda.js       painel de ajuda
 *   main.js        eventos e inicialização
 */
import { montarMenu } from "../../componentes/menu.js";
import { ligarPastas, prepararNovaConsulta } from "./pastas.js";
import * as consultas from "../../servicos/consultas.js";
import { abrir } from "./abrir.js";
import { mostrarAjudaDoAlvo } from "./ajuda.js";
import { abrirAvancado, aplicarDependencias, fecharAvancado, renderResumoAvancado, selecionarAba } from "./avancado.js";
import { areas, el, qs, state } from "./contexto.js";
import { importarDefinicoesDoArquivo, renderFormulario } from "./controles.js";
import { abrirDuplicar, duplicar, excluir } from "./duplicar.js";
import { abrirEtapa, adicionarRegra, moverRegra, removerRegra } from "./etapa.js";
import { CHAVE_FAIXA, aplicarFaixaRecolhida, carregarEsquemaFaixa, renderEtapas, renderFaixa } from "./faixa.js";
import { carregarLista, renderLista } from "./lista.js";
import { previsualizar } from "./preview.js";
import { abrirPublicacao, descartar, publicar } from "./publicar.js";
import { agendarSalvar, cancelarSalvamentoAgendado, espelharEstado, marcarPendente, salvar, sincronizarTela } from "./salvamento.js";

// --- eventos -----------------------------------------------------------

/* Listeners do formulário. Ligados em #campos e em #campos-avancados:
 * as duas áreas compartilham o mesmo state e o mesmo salvamento. */
export function ligarEventosDaArea(area) {
  area.addEventListener("input", () => {
    marcarPendente(true);
    agendarSalvar();
    const filtro = qs("[data-filtro]");
    if (filtro && document.activeElement === filtro) {
      try {
        if (filtro.value.trim()) JSON.parse(filtro.value);
        filtro.classList.remove("invalido");
      } catch (_) {
        filtro.classList.add("invalido");
      }
    }
  });

  // Um único listener de change
  area.addEventListener("change", (evento) => {
    const seletor = evento.target.closest("[data-regra-tipo]");
    if (seletor) {
      sincronizarTela();
      state.regras[Number(seletor.dataset.regraTipo)] = { type: seletor.value };
      renderFormulario();
      marcarPendente(true);
      agendarSalvar();
      return;
    }
    // A extensão do arquivo acompanha o tipo escolhido (o back faz o mesmo).
    if (evento.target.matches('[data-chave="output.format"]')) {
      const arquivo = qs('[data-chave="output.file"]');
      if (arquivo && arquivo.value) arquivo.value = trocarExtensao(arquivo.value, evento.target.value);
    }
    aplicarDependencias();
    marcarPendente(true);
    agendarSalvar();
  });

  // Ajuda por mouse e por teclado
  area.addEventListener("mouseover", mostrarAjudaDoAlvo);
  area.addEventListener("focusin", mostrarAjudaDoAlvo);

  area.addEventListener("click", (evento) => {
    if (evento.target.closest("[data-importar-definicoes]")) {
      importarDefinicoesDoArquivo();
      return;
    }
    if (evento.target.closest("#btn-add-regra")) {
      const primeiro = Object.keys((state.esquema && state.esquema.regras) || {})[0];
      adicionarRegra(primeiro);
      return;
    }

    const botaoRemover = evento.target.closest("[data-remover-regra]");
    if (botaoRemover) {
      removerRegra(Number(botaoRemover.dataset.removerRegra));
      return;
    }

    const mover = evento.target.closest("[data-mover]");
    if (mover) {
      moverRegra(Number(mover.dataset.mover), Number(mover.dataset.dir));
      return;
    }

    const removerObjeto = evento.target.closest("[data-remover-objeto]");
    if (removerObjeto) {
      sincronizarTela();
      const chave = removerObjeto.dataset.removerObjeto;
      const indice = Number(removerObjeto.dataset.indice);
      if (chave.startsWith("rules.")) {
        const partes = chave.split(".");
        const regra = state.regras[Number(partes[1])];
        const nomeCampo = partes[2];
        if (regra && Array.isArray(regra[nomeCampo])) regra[nomeCampo].splice(indice, 1);
      } else if (Array.isArray(state.valores[chave])) {
        state.valores[chave].splice(indice, 1);
      }
      renderFormulario();
      marcarPendente(true);
      agendarSalvar();
      return;
    }

    const addObjeto = evento.target.closest("[data-add-objeto]");
    if (addObjeto) {
      sincronizarTela();
      const chave = addObjeto.dataset.addObjeto;
      if (chave.startsWith("rules.")) {
        const partes = chave.split(".");
        const regra = state.regras[Number(partes[1])];
        const nomeCampo = partes[2];
        if (regra) {
          regra[nomeCampo] = Array.isArray(regra[nomeCampo]) ? regra[nomeCampo] : [];
          regra[nomeCampo].push({});
        }
      } else {
        state.valores[chave] = Array.isArray(state.valores[chave]) ? state.valores[chave] : [];
        state.valores[chave].push({});
      }
      renderFormulario();
      marcarPendente(true);
      agendarSalvar();
    }
  });
}

export function ligarEventosAvancado() {
  el("btn-avancado").addEventListener("click", () => abrirAvancado());
  el("btn-avancado-fechar").addEventListener("click", fecharAvancado);
  el("btn-avancado-ok").addEventListener("click", fecharAvancado);

  el("resumo-avancado").addEventListener("click", (evento) => {
    const item = evento.target.closest("[data-abrir-aba]");
    if (item) abrirAvancado(item.dataset.abrirAba);
  });

  const nav = el("avancado-abas");
  nav.addEventListener("click", (evento) => {
    const aba = evento.target.closest("[data-aba]");
    if (aba) selecionarAba(aba.dataset.aba, true);
  });
  // Setas, Home e End entre as abas (padrão WAI-ARIA de tablist vertical).
  nav.addEventListener("keydown", (evento) => {
    const abas = Array.from(nav.querySelectorAll("[data-aba]"));
    const atual = abas.findIndex((b) => b.dataset.aba === state.abaAvancada);
    let novo = null;
    if (evento.key === "ArrowDown" || evento.key === "ArrowRight") novo = (atual + 1) % abas.length;
    else if (evento.key === "ArrowUp" || evento.key === "ArrowLeft") novo = (atual - 1 + abas.length) % abas.length;
    else if (evento.key === "Home") novo = 0;
    else if (evento.key === "End") novo = abas.length - 1;
    if (novo == null || !abas.length) return;
    evento.preventDefault();
    selecionarAba(abas[novo].dataset.aba, true);
  });

  // Ao fechar, grava logo o que estiver pendente em vez de esperar o debounce.
  el("dlg-avancado").addEventListener("close", () => {
    if (state.pendente && state.nome) {
      cancelarSalvamentoAgendado();
      salvar(false);
    }
    renderResumoAvancado();
    el("btn-avancado").focus();
  });

  // Mantém o estado de salvamento visível dentro do pop-up.
  new MutationObserver(espelharEstado).observe(el("form-estado"), {
    childList: true, characterData: true, subtree: true,
    attributes: true, attributeFilter: ["class"],
  });
}

export function ligarEventos() {
  ligarPastas();

  el("lista-rascunhos").addEventListener("click", (evento) => {
    const b = evento.target.closest("button[data-nome]");
    if (b) abrir(b.dataset.nome);
  });

  // Faixa de opções: adicionar etapa
  el("faixa").addEventListener("click", (evento) => {
    const add = evento.target.closest("[data-add-regra]");
    if (add) adicionarRegra(add.dataset.addRegra);
  });

  // Etapas aplicadas: abrir, mover e excluir, como no Power Query
  el("etapas").addEventListener("click", (evento) => {
    const mover = evento.target.closest("[data-mover-etapa]");
    if (mover) {
      moverRegra(Number(mover.dataset.moverEtapa), Number(mover.dataset.dir));
      return;
    }
    const remover = evento.target.closest("[data-remover-etapa]");
    if (remover) {
      removerRegra(Number(remover.dataset.removerEtapa));
      return;
    }
    const item = evento.target.closest("[data-ir-regra]");
    if (item) abrirEtapa(Number(item.dataset.irRegra));
  });

  el("btn-etapa-fechar").addEventListener("click", () => el("dlg-etapa").close());
  el("btn-etapa-ok").addEventListener("click", () => el("dlg-etapa").close());
  el("btn-etapa-anterior").addEventListener("click", () => abrirEtapa(state.etapaAtiva - 1));
  el("btn-etapa-proxima").addEventListener("click", () => abrirEtapa(state.etapaAtiva + 1));
  el("btn-etapa-excluir").addEventListener("click", () => {
    if (state.etapaAtiva == null) return;
    const nome = el("etapa-titulo").textContent;
    if (!window.confirm("Excluir " + nome + "?")) return;
    removerRegra(state.etapaAtiva);
  });
  el("dlg-etapa").addEventListener("close", () => {
    if (state.pendente && state.nome) {
      cancelarSalvamentoAgendado();
      salvar(false);
    }
    state.etapaAtiva = null;
    renderEtapas();
  });

  areas().forEach((area) => ligarEventosDaArea(area));
  ligarEventosAvancado();

  el("btn-faixa-executar").addEventListener("click", previsualizar);
  el("btn-recolher-faixa").addEventListener("click", () =>
    aplicarFaixaRecolhida(!el("faixa").classList.contains("recolhida")));
  el("btn-publicar").addEventListener("click", abrirPublicacao);
  el("btn-descartar").addEventListener("click", descartar);
  el("btn-usar-publicado").addEventListener("click", () => {
    if (window.confirm('Descartar o rascunho de "' + state.nome + '" e abrir a versão publicada?')) {
      descartar(null, { semConfirmar: true });
    }
  });
  el("btn-excluir").addEventListener("click", excluir);
  el("btn-duplicar").addEventListener("click", abrirDuplicar);
  el("form-duplicar").addEventListener("submit", duplicar);
  el("btn-duplicar-cancelar").addEventListener("click", () => el("dlg-duplicar").close());
  el("form-publicar").addEventListener("submit", publicar);
  el("btn-publicar-cancelar").addEventListener("click", () => el("dlg-publicar").close());

  el("btn-nova").addEventListener("click", () => {
    el("nova-erro").hidden = true;
    el("nova-nome").value = "";
    prepararNovaConsulta();
    el("dlg-nova").showModal();
    el("nova-nome").focus();
  });
  el("btn-nova-cancelar").addEventListener("click", () => el("dlg-nova").close());

  el("form-nova").addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const nome = el("nova-nome").value.trim();

    if (!nome) {
      el("nova-erro").hidden = false;
      el("nova-erro").textContent = "informe o nome";
      return;
    }

    const existe = (state.lista.publicadas || []).some((p) => p.nome === nome);
    if (existe) {
      el("nova-erro").hidden = false;
      el("nova-erro").textContent = "já existe consulta publicada com esse nome";
      return;
    }

    try {
      await consultas.criarRascunho(nome,
        "name: " + nome + "\nenabled: true\n\noutput:\n  file: saida/" +
          nome + ".csv\n  columns: []\n", el("nova-pasta").value);
      el("dlg-nova").close();
      await carregarLista();
      await abrir(nome);
    } catch (erro) {
      el("nova-erro").hidden = false;
      el("nova-erro").textContent = erro.message;
    }
  });
}

export async function iniciar() {
  montarMenu();
  // Operador, Admin e Desenvolvedor. User não usa esta tela.
  if (!(await exigirPermissao("consultas", "Consultas"))) return;
  sessao().then((s) => { state.usuario = s.usuario; renderLista(); }).catch(() => {});
  ligarEdicao(abrir);
  ligarExportacao();
  renderHistorico(null);
  let recolhida = false;
  try { recolhida = localStorage.getItem(CHAVE_FAIXA) === "1"; } catch (_) { /* sem storage */ }
  aplicarFaixaRecolhida(recolhida);
  ligarEventos();
  carregarEsquemaFaixa();
  renderFaixa();
  renderEtapas();
  carregarLista();
}

iniciar();

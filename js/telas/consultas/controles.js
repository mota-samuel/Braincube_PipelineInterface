import * as DefinicoesVisual from "../../componentes/definicoes-visual.js";
import * as FiltroVisual from "../../componentes/filtro-visual.js";
import * as consultas from "../../servicos/consultas.js";
import { mostrarErroGeral } from "./abrir.js";
import { aplicarDependencias, renderAbasAvancadas, renderResumoAvancado } from "./avancado.js";
import { ehAvancado, el, esc, qs, state } from "./contexto.js";
import { mostrarEtapaAtiva } from "./etapa.js";
import { renderEtapas, renderFaixa } from "./faixa.js";
import { agendarSalvar, cancelarSalvamentoAgendado, marcarPendente, salvar } from "./salvamento.js";

// --- controles ---------------------------------------------------------

export function idDoCampo(chave) {
  return "c-" + chave.replace(/[.]/g, "-");
}

export function idDaRegra(indice, chave) {
  return "r-" + indice + "-" + chave.replace(/[.]/g, "-");
}

export function criarControle(campo, valor) {
  const tipo = campo.tipo;
  const id = idDoCampo(campo.chave);
  const bloqueado = campo.somente_leitura ? " disabled" : "";

  if (tipo === "booleano") {
    return '<div class="campo check"><input type="checkbox" id="' + id +
      '" data-chave="' + esc(campo.chave) + '" data-tipo="booleano"' +
      (valor ? " checked" : "") + bloqueado + ">" +
      '<label for="' + id + '">' + esc(campo.rotulo) + "</label></div>";
  }

  if (tipo === "selecao") {
    // `rotulos` (opcional no esquema) troca o texto exibido, não o valor gravado.
    const rotulos = campo.rotulos || {};
    const opcoes = (campo.opcoes || []).map((o) =>
      '<option value="' + esc(o) + '"' + (String(valor) === String(o) ? " selected" : "") +
      ">" + esc(rotulos[o] || o) + "</option>").join("");
    return '<div class="campo"><label for="' + id + '">' + esc(campo.rotulo) + "</label>" +
      '<select id="' + id + '" data-chave="' + esc(campo.chave) + '"' + bloqueado + ">" +
      opcoes + "</select></div>";
  }

  if (tipo === "lista" && campo.chave === "definitions.values") {
    // Seletor de variáveis (js/definicoes-visual.js), montado depois em
    // montarDefinicoes; a textarea escondida guarda os códigos salvos.
    const texto = Array.isArray(valor) ? valor.join("\n") : (valor == null ? "" : String(valor));
    return '<div class="campo"><label>' + esc(campo.rotulo) + "</label>" +
      '<div class="dv" data-dv-raiz="1" data-chave-ajuda="definitions.values"></div>' +
      '<textarea id="' + id + '" data-chave="' + esc(campo.chave) + '" data-tipo="lista" hidden>' +
      esc(texto) + "</textarea></div>";
  }

  if (tipo === "lista") {
    const texto = Array.isArray(valor) ? valor.join("\n") : (valor == null ? "" : String(valor));
    return '<div class="campo"><label for="' + id + '">' + esc(campo.rotulo) + "</label>" +
      '<textarea id="' + id + '" data-chave="' + esc(campo.chave) + '" data-tipo="lista"' +
      bloqueado + ">" + esc(texto) + "</textarea>" +
      '<span class="dica">um item por linha</span></div>';
  }

  if (tipo === "numero") {
    return '<div class="campo"><label for="' + id + '">' + esc(campo.rotulo) + "</label>" +
      '<input type="number" id="' + id + '" data-chave="' + esc(campo.chave) + '"' +
      (campo.min != null ? ' min="' + esc(campo.min) + '"' : "") +
      (campo.max != null ? ' max="' + esc(campo.max) + '"' : "") +
      ' value="' + esc(valor == null ? "" : valor) + '"' + bloqueado + "></div>";
  }

  if (tipo === "json") {
    const texto = valor == null || Object.keys(valor).length === 0
      ? "" : JSON.stringify(valor, null, 2);
    // A textarea guarda o JSON que é salvo; o editor visual (montado depois,
    // em montarFiltroVisual) a preenche e a esconde no modo visual.
    return '<div class="campo campo-filtro"><label for="' + id + '">' + esc(campo.rotulo) + "</label>" +
      '<div class="fv" data-fv-raiz="1"></div>' +
      '<textarea id="' + id + '" class="editor-json" data-filtro="1" spellcheck="false" ' +
      'placeholder=\'{"BETWEEN": ["dataset", "{window.start}", "{window.end}"]}\'>' +
      esc(texto) + "</textarea></div>";
  }

  if (tipo === "objetos") {
    return '<div class="campo"><label>' + esc(campo.rotulo) + "</label>" +
      '<div class="objetos" data-chave="' + esc(campo.chave) + '"></div>' +
      '<button type="button" class="item-acao" data-add-objeto="' + esc(campo.chave) +
      '">adicionar</button></div>';
  }

  return '<div class="campo"><label for="' + id + '">' + esc(campo.rotulo) + "</label>" +
    '<input type="text" id="' + id + '" data-chave="' + esc(campo.chave) + '" value="' +
    esc(valor == null ? "" : valor) + '"' + bloqueado + "></div>";
}

export function controlesDeObjeto(campo, item, indice, prefixo) {
  return (campo.subcampos || []).map((sub) => {
    const valor = item ? item[sub.chave] : null;
    if (sub.tipo === "booleano") {
      return '<select data-sub="' + esc(sub.chave) + '" data-indice="' + indice + '">' +
        '<option value="true"' + (valor === true ? " selected" : "") + ">sim</option>" +
        '<option value="false"' + (valor !== true ? " selected" : "") + ">não</option></select>";
    }
    if (sub.tipo === "selecao") {
      return '<select data-sub="' + esc(sub.chave) + '" data-indice="' + indice + '">' +
        (sub.opcoes || []).map((o) =>
          '<option value="' + esc(o) + '"' + (String(valor) === String(o) ? " selected" : "") +
          ">" + esc(o) + "</option>").join("") + "</select>";
    }
    return '<input type="text" data-sub="' + esc(sub.chave) + '" data-indice="' + indice +
      '" value="' + esc(valor == null ? "" : valor) + '" placeholder="' +
      esc(sub.rotulo) + '">';
  }).join("") +
    '<button type="button" class="item-acao perigo" data-remover-objeto="' + esc(prefixo) +
    '" data-indice="' + indice + '">×</button>';
}

export function renderObjetosEm(alvo, campo, itens, prefixo) {
  if (!alvo) return;
  const colunas = (campo.subcampos || []).length || 1;
  const lista = Array.isArray(itens) ? itens : [];
  alvo.innerHTML = lista.length
    ? lista.map((item, indice) =>
        '<div class="objeto" data-indice="' + indice + '" style="--colunas:' + colunas + '">' +
        controlesDeObjeto(campo, item, indice, prefixo) + "</div>"
      ).join("")
    : '<span class="dica">nenhum item</span>';
}

export function rotuloRegra(indice, campo) {
  return '<label for="' + idDaRegra(indice, campo.chave) + '">' + esc(campo.rotulo) + "</label>";
}

export function renderRegras() {
  const alvo = qs('.grupo[data-grupo="rules"] .regras');
  if (!alvo || !state.esquema) return;
  const tiposConhecidos = Object.keys(state.esquema.regras || {});

  alvo.innerHTML = state.regras.map((regra, indice) => {
    const def = (state.esquema.regras || {})[regra.type] ||
      { rotulo: regra.type, campos: [] };

    // Tipo que não existe no esquema (vindo do YAML) aparece com o nome
    // original, para não ser trocado em silêncio pelo primeiro tipo.
    const opcaoDesconhecida = tiposConhecidos.includes(regra.type)
      ? ""
      : '<option value="' + esc(regra.type) + '" selected>' + esc(regra.type) +
        " (desconhecido)</option>";

    const seletor = '<select data-regra-tipo="' + indice + '" aria-label="tipo da regra">' +
      opcaoDesconhecida +
      tiposConhecidos.map((t) => '<option value="' + esc(t) + '"' +
        (regra.type === t ? " selected" : "") + ">" +
        esc(state.esquema.regras[t].rotulo) + "</option>").join("") + "</select>";

    const campos = (def.campos || []).map((campo) => {
      const valor = regra[campo.chave];
      const prefixo = "rules." + indice + "." + campo.chave;

      if (campo.tipo === "objetos") {
        return '<div class="campo"><label>' + esc(campo.rotulo) + "</label>" +
          '<div class="objetos" data-chave="' + esc(prefixo) + '"></div>' +
          '<button type="button" class="item-acao" data-add-objeto="' + esc(prefixo) +
          '">adicionar</button></div>';
      }
      if (campo.tipo === "lista") {
        const texto = Array.isArray(valor) ? valor.join("\n") : (valor == null ? "" : String(valor));
        return '<div class="campo">' + rotuloRegra(indice, campo) +
          '<textarea id="' + idDaRegra(indice, campo.chave) + '" data-regra-campo="' +
          esc(campo.chave) + '" data-regra-indice="' + indice + '" data-tipo="lista">' +
          esc(texto) + "</textarea></div>";
      }
      if (campo.tipo === "selecao") {
        return '<div class="campo">' + rotuloRegra(indice, campo) +
          '<select id="' + idDaRegra(indice, campo.chave) + '" data-regra-campo="' +
          esc(campo.chave) + '" data-regra-indice="' + indice + '">' +
          (campo.opcoes || []).map((o) => '<option value="' + esc(o) + '"' +
            (String(valor) === String(o) ? " selected" : "") + ">" + esc(o) +
            "</option>").join("") + "</select></div>";
      }
      if (campo.tipo === "numero") {
        return '<div class="campo">' + rotuloRegra(indice, campo) +
          '<input type="number" id="' + idDaRegra(indice, campo.chave) +
          '" data-regra-campo="' + esc(campo.chave) + '" data-regra-indice="' + indice +
          '" value="' + esc(valor == null ? "" : valor) + '"></div>';
      }
      return '<div class="campo">' + rotuloRegra(indice, campo) +
        '<input type="text" id="' + idDaRegra(indice, campo.chave) +
        '" data-regra-campo="' + esc(campo.chave) + '" data-regra-indice="' + indice +
        '" value="' + esc(valor == null ? "" : valor) + '"></div>';
    }).join("");

    return '<div class="regra" data-indice="' + indice + '">' +
      '<div class="regra-topo"><span class="indice">' + (indice + 1) + "</span>" + seletor +
      '<button type="button" class="item-acao" data-mover="' + indice +
      '" data-dir="-1" aria-label="mover para cima">↑</button>' +
      '<button type="button" class="item-acao" data-mover="' + indice +
      '" data-dir="1" aria-label="mover para baixo">↓</button>' +
      '<button type="button" class="item-acao perigo" data-remover-regra="' + indice +
      '" aria-label="remover regra">×</button></div>' +
      (def.ajuda ? '<p class="dica">' + esc(def.ajuda) + "</p>" : "") +
      campos + "</div>";
  }).join("") ||
    '<p class="dica">Nenhuma regra. A consulta devolve os dados como vêm da origem.</p>';

  state.regras.forEach((regra, indice) => {
    const def = (state.esquema.regras || {})[regra.type];
    if (!def) return;
    (def.campos || []).filter((c) => c.tipo === "objetos").forEach((campo) => {
      const prefixo = "rules." + indice + "." + campo.chave;
      const alvoSub = alvo.querySelector('.objetos[data-chave="' + prefixo + '"]');
      renderObjetosEm(alvoSub, campo, regra[campo.chave], prefixo);
    });
  });
  mostrarEtapaAtiva();
}

export function htmlDoGrupo(grupo) {
  if (grupo.tipo === "regras") {
    return '<section class="grupo" data-grupo="rules"><h3>' + esc(grupo.titulo) +
      "</h3>" + '<div class="regras"></div>' +
      '<button type="button" id="btn-add-regra" class="item-acao">adicionar regra</button>' +
      "</section>";
  }
  const campos = (grupo.campos || []).map((campo) => {
    if (campo.tipo === "json") return criarControle(campo, state.filtro);
    return criarControle(campo, state.valores ? state.valores[campo.chave] : null);
  }).join("");
  return '<section class="grupo" data-grupo="' + esc(grupo.id) + '"' +
    (ehAvancado(grupo) ? ' role="tabpanel" aria-labelledby="aba-' + esc(grupo.id) + '"' : "") +
    "><h3>" + esc(grupo.titulo) + "</h3>" + campos + "</section>";
}

export function renderFormulario() {
  const principal = el("campos");
  const avancado = el("campos-avancados");
  if (!state.esquema) {
    principal.innerHTML = "";
    avancado.innerHTML = "";
    el("campos-etapas").innerHTML = "";
    principal.hidden = true;
    if (el("dlg-etapa").open) el("dlg-etapa").close();
    renderAbasAvancadas();
    renderResumoAvancado();
    renderFaixa();
    renderEtapas();
    return;
  }

  const grupos = state.esquema.grupos || [];
  // Regras vão para o pop-up de etapa; o resto não avançado (se o back
  // declarar algum) continua na coluna central.
  principal.innerHTML = grupos.filter((g) => !ehAvancado(g) && g.tipo !== "regras")
    .map(htmlDoGrupo).join("");
  principal.hidden = !principal.innerHTML;
  avancado.innerHTML = grupos.filter(ehAvancado).map(htmlDoGrupo).join("");
  el("campos-etapas").innerHTML = grupos.filter((g) => g.tipo === "regras").map(htmlDoGrupo).join("");

  grupos.forEach((grupo) => {
    (grupo.campos || []).filter((c) => c.tipo === "objetos").forEach((campo) => {
      const alvoObj = qs('.objetos[data-chave="' + campo.chave + '"]');
      renderObjetosEm(alvoObj, campo, state.valores[campo.chave], campo.chave);
    });
  });

  renderRegras();
  montarFiltroVisual();
  montarDefinicoes();
  aplicarDependencias();
  renderAbasAvancadas();
  renderResumoAvancado();
  renderFaixa();
  renderEtapas();
}

/* Variáveis já conhecidas (catálogo local do back) dão nome às selecionadas
 * antes mesmo de a lista do Braincube chegar. */
export function montarDefinicoes() {
  const raiz = qs("[data-dv-raiz]");
  const area = qs('textarea[data-chave="definitions.values"]');
  if (!raiz || !area) return;
  const nomes = {};
  (state.variaveis || []).forEach((v) => { nomes[v.uuid] = v.nome; });
  state.defVisual = DefinicoesVisual.montar(raiz, area, {
    mbPadrao: String((state.valores && state.valores.data_source) || "mb15"),
    nomesIniciais: nomes,
    buscarMbs: () => consultas.memoryBases(),
    buscarVariaveis: (mb, atualizar) => consultas.variaveis(mb, atualizar),
    aoAlterar: () => {
      marcarPendente(true);
      agendarSalvar();
    },
  });

  // Consulta que lê as variáveis de um CSV: oferece passar para a lista.
  const caminho = qs('[data-chave="definitions.path"]');
  const bloco = caminho && caminho.closest(".campo");
  if (bloco && !bloco.querySelector("[data-importar-definicoes]")) {
    bloco.insertAdjacentHTML("beforeend",
      '<div class="dv-importar"><button type="button" class="fv-mini" data-importar-definicoes="1">' +
      "Editar pela lista</button><span class=\"dica\">Carrega as variáveis deste arquivo no seletor " +
      "e passa a consulta para origem <b>list</b>. O arquivo deixa de ser usado.</span></div>");
  }
}

export async function importarDefinicoesDoArquivo() {
  if (!state.nome) return;
  try {
    if (state.pendente) {
      cancelarSalvamentoAgendado();
      await salvar(false);
    }
    const atuais = await consultas.definicoes(state.nome);
    const area = qs('textarea[data-chave="definitions.values"]');
    const origem = qs('[data-chave="definitions.source"]');
    area.value = atuais.variaveis.map((v) => v.codigo).join("\n");
    const nomes = {};
    atuais.variaveis.forEach((v) => { if (v.nome) nomes[v.codigo] = v.nome; });
    origem.value = "list";
    origem.dispatchEvent(new Event("change", { bubbles: true }));  // dependências + salvar
    if (state.defVisual) state.defVisual.recarregar(nomes);
  } catch (erro) {
    mostrarErroGeral("Não foi possível ler as variáveis do arquivo: " + erro.message);
  }
}

export function montarFiltroVisual() {
  const raiz = qs("[data-fv-raiz]");
  const area = qs("[data-filtro]");
  if (!raiz || !area) return;
  FiltroVisual.montar(raiz, area, {
    variaveis: state.variaveis,
    modo: state.filtroModo,
    arvore: state.filtroArvore,
    aoAlterar: () => {
      marcarPendente(true);
      agendarSalvar();
    },
    aoMudarModo: (modo, arvore) => {
      state.filtroModo = modo;
      state.filtroArvore = arvore;
    },
  });
}

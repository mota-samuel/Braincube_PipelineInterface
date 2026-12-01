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
 */
(() => {
  const BASE = (window.ETL_API || "").replace(/\/+$/, "");
  const API = "/api/v1";
  const DEBOUNCE_SALVAR = 900;
  const SELETOR_AJUDA = "[data-chave],[data-regra-campo],[data-filtro],[data-fv-raiz],[data-dv-raiz]";

  /* Usado só se o back-end ainda não declarar `avancado` nos grupos. */
  const GRUPOS_AVANCADOS_PADRAO = new Set([
    "basico", "order", "window", "definitions", "rename", "filter", "output", "compose",
  ]);

  const state = {
    lista: { publicadas: [], rascunhos: [], aviso: null },
    nome: null,
    esquema: null,
    valores: {},
    filtro: {},
    filtroPublicado: {},
    // Editor visual do filtro (js/filtro-visual.js)
    variaveis: [],
    filtroModo: "visual",
    filtroArvore: null,
    regras: [],
    publicado: false,
    alteracoes: [],
    pendente: false,
    edicoes: 0,
    geracao: 0,
    erroFiltro: null,
    timer: null,
    fila: Promise.resolve(false),
    abaAvancada: null,
    etapaAtiva: null,
    esquemaFaixa: null,
    erros: [],
  };

  const el = (id) => document.getElementById(id);

  // Áreas de formulário: principal e pop-up de configurações avançadas.
  const areas = () => [el("campos"), el("campos-avancados"), el("campos-etapas")].filter(Boolean);
  const qsa = (seletor) => areas().flatMap((a) => Array.from(a.querySelectorAll(seletor)));
  const qs = (seletor) => qsa(seletor)[0] || null;

  function ehAvancado(grupo) {
    if (!grupo || grupo.tipo === "regras") return false;
    return "avancado" in grupo
      ? Boolean(grupo.avancado)
      : GRUPOS_AVANCADOS_PADRAO.has(grupo.id);
  }

  function gruposAvancados() {
    return ((state.esquema && state.esquema.grupos) || []).filter(ehAvancado);
  }

  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"]/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]
  ));

  async function req(metodo, caminho, corpo) {
    const r = await fetch(BASE + API + caminho, {
      method: metodo,
      credentials: "include",
      headers: corpo ? { "Content-Type": "application/json" } : undefined,
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    if (r.status === 401) { location.href = "login.html"; throw new Error("sessao expirada"); }
    if (r.status === 204) return null;
    let dados = null;
    try { dados = await r.json(); } catch (_) { dados = null; }
    if (!r.ok) throw new Error((dados && dados.erro) || ("HTTP " + r.status));
    return dados;
  }

  // --- lista -------------------------------------------------------------

  async function carregarLista() {
    try {
      state.lista = await req("GET", "/queries");
      el("dir-consultas").textContent = "pasta: " + state.lista.dir_consultas;
      const caixa = el("aviso");
      caixa.hidden = !state.lista.aviso;
      caixa.textContent = state.lista.aviso || "";
      renderLista();
    } catch (erro) {
      mostrarErroGeral("Não foi possível carregar as consultas: " + erro.message);
    }
  }

  function renderLista() {
    const pub = state.lista.publicadas || [];
    const rasc = state.lista.rascunhos || [];
    el("contagem-pub").textContent = pub.length;
    el("contagem-rasc").textContent = rasc.length;

    el("lista-publicadas").innerHTML = pub.length
      ? pub.map((item) => {
          const classes = item.valido ? "" : "invalida";
          const atual = item.nome === state.nome ? ' aria-current="true"' : "";
          return '<li><button type="button" class="' + classes + '"' + atual +
            ' data-nome="' + esc(item.nome) + '">' + esc(item.nome) + "</button></li>";
        }).join("")
      : '<li><span class="fraco">nenhuma publicada</span></li>';

    el("lista-rascunhos").innerHTML = rasc.length
      ? rasc.map((item) => {
          const atual = item.nome === state.nome ? ' aria-current="true"' : "";
          return '<li><button type="button"' + atual +
            ' data-nome="' + esc(item.nome) + '">' + esc(item.nome) + "</button></li>";
        }).join("")
      : '<li><span class="fraco">nenhum rascunho</span></li>';
  }

  // --- controles ---------------------------------------------------------

  function idDoCampo(chave) {
    return "c-" + chave.replace(/[.]/g, "-");
  }

  function idDaRegra(indice, chave) {
    return "r-" + indice + "-" + chave.replace(/[.]/g, "-");
  }

  function criarControle(campo, valor) {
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

  function controlesDeObjeto(campo, item, indice, prefixo) {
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

  function renderObjetosEm(alvo, campo, itens, prefixo) {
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

  function rotuloRegra(indice, campo) {
    return '<label for="' + idDaRegra(indice, campo.chave) + '">' + esc(campo.rotulo) + "</label>";
  }

  function renderRegras() {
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

  function htmlDoGrupo(grupo) {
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

  function renderFormulario() {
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
  function montarDefinicoes() {
    const raiz = qs("[data-dv-raiz]");
    const area = qs('textarea[data-chave="definitions.values"]');
    if (!raiz || !area || !window.DefinicoesVisual) return;
    const nomes = {};
    (state.variaveis || []).forEach((v) => { nomes[v.uuid] = v.nome; });
    state.defVisual = window.DefinicoesVisual.montar(raiz, area, {
      mbPadrao: String((state.valores && state.valores.data_source) || "mb15"),
      nomesIniciais: nomes,
      buscarMbs: () => req("GET", "/queries/-/memory-bases").then((r) => r.mbs || []),
      buscarVariaveis: (mb, atualizar) => req("GET", "/queries/-/variaveis?mb=" +
        encodeURIComponent(mb) + (atualizar ? "&atualizar=1" : "")),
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

  async function importarDefinicoesDoArquivo() {
    if (!state.nome) return;
    try {
      if (state.pendente) {
        cancelarSalvamentoAgendado();
        await salvar(false);
      }
      const atuais = await req("GET", "/queries/" + encodeURIComponent(state.nome) + "/definicoes");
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

  function montarFiltroVisual() {
    const raiz = qs("[data-fv-raiz]");
    const area = qs("[data-filtro]");
    if (!raiz || !area || !window.FiltroVisual) return;
    window.FiltroVisual.montar(raiz, area, {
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

  // --- configurações avançadas (pop-up) ----------------------------------

  function renderAbasAvancadas() {
    const nav = el("avancado-abas");
    const grupos = gruposAvancados();
    el("btn-avancado").disabled = !state.nome || !grupos.length;

    if (!grupos.length) {
      nav.innerHTML = "";
      if (el("dlg-avancado").open) el("dlg-avancado").close();
      return;
    }
    if (!grupos.some((g) => g.id === state.abaAvancada)) state.abaAvancada = grupos[0].id;

    const comErro = gruposComErro();
    nav.innerHTML = grupos.map((g) => {
      const ativa = g.id === state.abaAvancada;
      return '<button type="button" role="tab" id="aba-' + esc(g.id) + '" class="aba' +
        (comErro.has(g.id) ? " com-erro" : "") + '" data-aba="' + esc(g.id) + '"' +
        ' aria-selected="' + ativa + '" tabindex="' + (ativa ? "0" : "-1") + '">' +
        esc(g.titulo) + "</button>";
    }).join("");
    selecionarAba(state.abaAvancada, false);
  }

  function selecionarAba(id, focar) {
    state.abaAvancada = id;
    el("avancado-abas").querySelectorAll("[data-aba]").forEach((b) => {
      const ativa = b.dataset.aba === id;
      b.setAttribute("aria-selected", String(ativa));
      b.tabIndex = ativa ? 0 : -1;
      if (ativa && focar) b.focus();
    });
    el("campos-avancados").querySelectorAll(":scope > .grupo").forEach((sec) => {
      sec.hidden = sec.dataset.grupo !== id;
    });
    el("campos-avancados").scrollTop = 0;
  }

  function abrirAvancado(id) {
    if (!state.nome || !state.esquema || !gruposAvancados().length) return;
    if (id) selecionarAba(id, false);
    el("avancado-sub").textContent = state.nome;
    el("avancado-estado").textContent = el("form-estado").textContent;
    const dlg = el("dlg-avancado");
    if (!dlg.open) dlg.showModal();
    const primeiro = el("campos-avancados")
      .querySelector(':scope > .grupo:not([hidden]) :is(input,select,textarea):not([disabled])');
    if (primeiro) primeiro.focus();
  }

  function fecharAvancado() {
    const dlg = el("dlg-avancado");
    if (dlg.open) dlg.close();
  }

  /* Resumo das configurações avançadas no formulário principal: dá contexto
   * sem abrir o pop-up, e cada item leva direto para a aba correspondente. */
  function renderResumoAvancado() {
    const alvo = el("resumo-avancado");
    if (!state.esquema || !state.nome || !gruposAvancados().length) {
      alvo.hidden = true;
      alvo.innerHTML = "";
      return;
    }
    const v = state.valores || {};
    const ids = new Set(gruposAvancados().map((g) => g.id));
    const itens = [];
    const add = (grupo, rotulo, valor) => {
      if (ids.has(grupo)) itens.push([grupo, rotulo, valor]);
    };

    const colunas = Array.isArray(v["output.columns"])
      ? v["output.columns"].filter(Boolean).length
      : String(v["output.columns"] || "").split("\n").filter((x) => x.trim()).length;
    const condicoes = window.FiltroVisual ? window.FiltroVisual.contar(state.filtro) : null;
    const operadores = Object.keys(state.filtro || {});

    add("basico", "status", v.enabled === false ? "inativa" : "ativa");
    add("basico", "origem", v.data_source || "—");
    add("window", "janela", textoJanela(v));
    add("filter", "filtro", !operadores.length ? "nenhum"
      : condicoes != null ? condicoes + (condicoes === 1 ? " condição" : " condições")
      : operadores.join(", "));
    add("output", "saída", v["output.file"] || "—");
    add("output", "colunas", String(colunas));
    if (v["compose.base.query"]) {
      const juncoes = Array.isArray(v["compose.joins"]) ? v["compose.joins"].length : 0;
      add("compose", "composição", v["compose.base.query"] + (juncoes ? " + " + juncoes : ""));
    }

    const comErro = gruposComErro();
    alvo.hidden = !itens.length;
    alvo.innerHTML = itens.map(([grupo, rotulo, valor]) =>
      '<button type="button" class="resumo-item' + (comErro.has(grupo) ? " com-erro" : "") +
      '" data-abrir-aba="' + esc(grupo) + '"><span class="r">' + esc(rotulo) +
      '</span><span class="v">' + esc(valor) + "</span></button>").join("");
  }

  /* "30 dias", "6 meses", "2 anos". Aceita o formato antigo (só anos). */
  function textoJanela(v) {
    const unidades = { days: ["dia", "dias"], months: ["mês", "meses"], years: ["ano", "anos"] };
    const qtd = v["window.lookback"] != null && v["window.lookback"] !== ""
      ? v["window.lookback"] : v["window.lookback_years"];
    if (qtd == null || qtd === "") return "—";
    const nomes = unidades[v["window.unit"]] || unidades.years;
    return qtd + " " + (Number(qtd) === 1 ? nomes[0] : nomes[1]);
  }

  /* Descobre a qual grupo um erro pertence: pela chave exata, por prefixo
   * ("output.columns.0" → output.columns) ou pelo primeiro segmento. */
  function grupoDoErro(campo) {
    if (!campo || !state.esquema) return null;
    const c = String(campo);
    for (const grupo of state.esquema.grupos || []) {
      for (const def of grupo.campos || []) {
        if (c === def.chave || c.startsWith(def.chave + ".")) return grupo.id;
      }
    }
    const raiz = c.split(".")[0];
    if (raiz === "rules") return "rules";
    const porId = (state.esquema.grupos || []).find((g) => g.id === raiz);
    return porId ? porId.id : null;
  }

  function gruposComErro() {
    const ids = new Set(gruposAvancados().map((g) => g.id));
    const saida = new Set();
    (state.erros || []).forEach((e) => {
      const g = grupoDoErro(e.campo);
      if (g && ids.has(g)) saida.add(g);
    });
    return saida;
  }

  function valorDoControle(control) {
    return control.type === "checkbox" ? String(control.checked) : String(control.value);
  }

  function aplicarDependencias() {
    if (!state.esquema) return;
    state.esquema.grupos.forEach((grupo) => {
      (grupo.campos || []).forEach((campo) => {
        if (!campo.depende) return;
        const pai = document.getElementById(idDoCampo(campo.depende.campo));
        const bloco = document.getElementById(idDoCampo(campo.chave));
        if (!pai || !bloco) return;
        const wrapper = bloco.closest(".campo");
        if (wrapper) wrapper.hidden = valorDoControle(pai) !== String(campo.depende.valor);
      });
    });
  }

  // --- faixa de ações e lista de etapas ---------------------------------

  /* Faixa de opções no estilo do Power Query. Os tipos de etapa vêm do
   * esquema; aqui só se decide ícone e em qual grupo cada um aparece.
   * Tipo novo no back-end, sem entrada no mapa, cai em "Outras". */
  const ICONES = {
    split_column: '<rect x="3" y="4" width="18" height="16" rx="2"/><path class="ac" d="M12 4v16"/><path d="M8 10l-2 2 2 2M16 10l2 2-2 2"/>',
    conditional_column: '<path d="M12 3l8 9-8 9-8-9z"/><path class="ac" d="M10 9.5a2 2 0 1 1 2.5 2c-.4.2-.5.5-.5 1V14M12 16.5v.5"/>',
    period_column: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path class="ac" d="M7 14h4M7 17h7"/>',
    date_shift: '<circle cx="11" cy="12" r="7"/><path d="M11 8v4l2.5 2"/><path class="ac" d="M18 5l3 0M21 5l-2-2M21 5l-2 2"/>',
    trim: '<path d="M4 7h16M4 12h10M4 17h13"/><path class="ac" d="M18 10l4 4M22 10l-4 4"/>',
    fillna: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/><rect class="ac ac-cheio" x="10.5" y="10.5" width="9" height="3" rx=".5"/>',
    parse_attribute: '<path d="M3 12V4h8l10 10-8 7z"/><circle class="ac" cx="7.5" cy="8.5" r="1.5"/>',
    melt: '<rect x="3" y="3" width="8" height="8" rx="1"/><path d="M14 4h7M14 7.5h7M14 11h4"/><path class="ac" d="M7 14v3a3 3 0 0 0 3 3h8M15 17l3 3-3 3"/>',
    groupby: '<path d="M18 4H6l7 8-7 8h12"/><path class="ac" d="M21 9v6"/>',
    outra: '<rect x="4" y="4" width="16" height="16" rx="2"/><path class="ac" d="M12 8v8M8 12h8"/>',
  };

  const CATEGORIAS = [
    { titulo: "Colunas", tipos: ["split_column", "conditional_column", "period_column", "date_shift"] },
    { titulo: "Valores", tipos: ["trim", "fillna", "parse_attribute"] },
    { titulo: "Tabela", tipos: ["melt", "groupby"], grande: true },
  ];

  const icone = (tipo) =>
    '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' +
    (ICONES[tipo] || ICONES.outra) + "</svg>";

  function botaoRegra(tipo, def, grande, bloqueado) {
    return '<button type="button" class="bf' + (grande ? " bf-grande" : "") +
      '" data-add-regra="' + esc(tipo) + '"' + (bloqueado ? " disabled" : "") +
      ' title="' + esc(def.ajuda || ("Adicionar etapa: " + (def.rotulo || tipo))) + '">' +
      icone(tipo) + "<span>" + esc(def.rotulo || tipo) + "</span></button>";
  }

  function renderFaixa() {
    const alvo = el("botoes-regras");
    if (!alvo) return;
    const semConsulta = !state.nome;
    el("btn-faixa-executar").disabled = semConsulta;

    const esquema = state.esquema || state.esquemaFaixa;
    const tipos = (esquema && esquema.regras) || {};
    const conhecidos = new Set(CATEGORIAS.flatMap((c) => c.tipos));
    const grupos = CATEGORIAS
      .map((c) => Object.assign({}, c, { tipos: c.tipos.filter((t) => tipos[t]) }))
      .concat([{ titulo: "Outras", tipos: Object.keys(tipos).filter((t) => !conhecidos.has(t)) }])
      .filter((c) => c.tipos.length);

    alvo.innerHTML = grupos.map((c, n) => {
      let corpo;
      if (c.grande) {
        corpo = c.tipos.map((t) => botaoRegra(t, tipos[t], true, semConsulta)).join("");
      } else {
        // Botões pequenos empilhados de 3 em 3, como no Power Query.
        const pilhas = [];
        for (let i = 0; i < c.tipos.length; i += 3) pilhas.push(c.tipos.slice(i, i + 3));
        corpo = pilhas.map((p) => '<div class="pilha">' +
          p.map((t) => botaoRegra(t, tipos[t], false, semConsulta)).join("") + "</div>").join("");
      }
      return '<section class="grupo-faixa" aria-labelledby="gf-regras-' + n + '">' +
        '<div class="botoes-faixa">' + corpo + "</div>" +
        '<h2 id="gf-regras-' + n + '" class="rotulo-grupo">' + esc(c.titulo) + "</h2></section>";
    }).join("");
  }

  /* Os tipos de etapa aparecem na faixa antes de abrir qualquer consulta.
   * A rota de esquema não depende do nome; "-" é só um marcador. */
  async function carregarEsquemaFaixa() {
    try {
      state.esquemaFaixa = await req("GET", "/queries/-/esquema");
      if (!state.esquema) renderFaixa();
    } catch (_) {
      // Sem esquema agora: os botões aparecem quando uma consulta for aberta.
    }
  }

  const CHAVE_FAIXA = "consultas.faixaRecolhida";

  function aplicarFaixaRecolhida(recolhida) {
    el("faixa").classList.toggle("recolhida", recolhida);
    const botao = el("btn-recolher-faixa");
    botao.setAttribute("aria-expanded", String(!recolhida));
    botao.title = recolhida ? "Expandir a faixa de opções" : "Recolher a faixa de opções";
    try { localStorage.setItem(CHAVE_FAIXA, recolhida ? "1" : "0"); } catch (_) { /* sem storage */ }
  }

  /* Índices das etapas com erro de validação ("rules.2.column" → 2). */
  function etapasComErro() {
    const saida = new Set();
    (state.erros || []).forEach((e) => {
      const m = /^rules\.(\d+)/.exec(String(e.campo || ""));
      if (m) saida.add(Number(m[1]));
    });
    return saida;
  }

  function renderEtapas() {
    const alvo = el("etapas");
    if (!alvo) return;
    const tipos = (state.esquema && state.esquema.regras) || {};
    const comErro = etapasComErro();
    const total = state.regras.length;
    alvo.innerHTML = total
      ? state.regras.map((r, i) => {
          const nome = (tipos[r.type] && tipos[r.type].rotulo) || r.type;
          const ativa = el("dlg-etapa").open && state.etapaAtiva === i;
          return '<li class="etapa-linha' + (comErro.has(i) ? " com-erro" : "") +
            (ativa ? " ativa" : "") + '">' +
            '<button type="button" class="etapa-item" data-ir-regra="' + i + '" title="Editar etapa">' +
            '<span class="n">' + (i + 1) + "</span><span class=\"nome\">" + esc(nome) + "</span>" +
            '<span class="engrenagem" aria-hidden="true">⚙</span></button>' +
            '<span class="etapa-acoes">' +
            '<button type="button" class="item-acao" data-mover-etapa="' + i + '" data-dir="-1"' +
            (i === 0 ? " disabled" : "") + ' aria-label="mover etapa ' + (i + 1) + ' para cima" title="Mover para cima">↑</button>' +
            '<button type="button" class="item-acao" data-mover-etapa="' + i + '" data-dir="1"' +
            (i === total - 1 ? " disabled" : "") + ' aria-label="mover etapa ' + (i + 1) + ' para baixo" title="Mover para baixo">↓</button>' +
            '<button type="button" class="item-acao perigo" data-remover-etapa="' + i +
            '" aria-label="excluir etapa ' + (i + 1) + '" title="Excluir etapa">×</button>' +
            "</span></li>";
        }).join("")
      : '<li class="fraco">Nenhuma etapa. Adicione pela faixa de opções.</li>';
  }

  // --- pop-up de etapa ---------------------------------------------------

  function mostrarEtapaAtiva() {
    const area = el("campos-etapas");
    if (!area) return;
    const total = state.regras.length;
    if (state.etapaAtiva != null && state.etapaAtiva >= total) state.etapaAtiva = total ? total - 1 : null;
    area.querySelectorAll(".regra").forEach((bloco) => {
      bloco.hidden = Number(bloco.dataset.indice) !== state.etapaAtiva;
    });

    const dlg = el("dlg-etapa");
    if (state.etapaAtiva == null) {
      if (dlg.open) dlg.close();
      return;
    }
    const regra = state.regras[state.etapaAtiva] || {};
    const tipos = (state.esquema && state.esquema.regras) || {};
    el("etapa-titulo").textContent = "Etapa " + (state.etapaAtiva + 1) + " de " + total + ": " +
      ((tipos[regra.type] && tipos[regra.type].rotulo) || regra.type || "");
    el("etapa-sub").textContent = state.nome || "—";
    el("btn-etapa-anterior").disabled = state.etapaAtiva === 0;
    el("btn-etapa-proxima").disabled = state.etapaAtiva >= total - 1;

    // Erros desta etapa e os sem campo (ex.: "regra split_column: campo
    // obrigatório Coluna", que o back recusa antes de saber o índice).
    const erros = (state.erros || []).filter((e) => !e.campo ||
      new RegExp("^rules\\." + state.etapaAtiva + "(\\.|$)").test(String(e.campo)));
    const caixa = el("etapa-erros-lista");
    caixa.hidden = !erros.length;
    caixa.innerHTML = erros.length ? "<ul>" + erros.map((e) =>
      "<li>" + (e.campo ? "<b>" + esc(e.campo) + "</b>: " : "") + esc(e.mensagem) + "</li>").join("") +
      "</ul>" : "";
  }

  function abrirEtapa(indice) {
    if (!state.nome || indice == null || indice < 0 || indice >= state.regras.length) return;
    state.etapaAtiva = indice;
    mostrarEtapaAtiva();
    const dlg = el("dlg-etapa");
    el("etapa-estado").textContent = el("form-estado").textContent;
    if (!dlg.open) dlg.showModal();
    renderEtapas();
    const primeiro = el("campos-etapas").querySelector(
      '.regra:not([hidden]) :is(input,select,textarea):not([disabled]):not([data-regra-tipo])');
    if (primeiro) primeiro.focus();
  }

  function removerRegra(indice) {
    if (indice < 0 || indice >= state.regras.length) return;
    sincronizarTela();
    state.regras.splice(indice, 1);
    // Excluiu a etapa aberta: fecha o pop-up. Excluiu uma anterior: a
    // aberta continua a mesma, uma posição acima.
    if (state.etapaAtiva === indice) state.etapaAtiva = null;
    else if (state.etapaAtiva != null && state.etapaAtiva > indice) state.etapaAtiva -= 1;
    renderFormulario();
    marcarPendente(true);
    agendarSalvar();
  }

  function moverRegra(indice, direcao) {
    const destino = indice + direcao;
    if (destino < 0 || destino >= state.regras.length) return;
    sincronizarTela();
    const tmp = state.regras[indice];
    state.regras[indice] = state.regras[destino];
    state.regras[destino] = tmp;
    // A etapa aberta acompanha a troca.
    if (state.etapaAtiva === indice) state.etapaAtiva = destino;
    else if (state.etapaAtiva === destino) state.etapaAtiva = indice;
    renderFormulario();
    marcarPendente(true);
    agendarSalvar();
  }

  function adicionarRegra(tipo) {
    if (!state.nome || !state.esquema) {
      mostrarErroGeral("Selecione ou crie uma consulta antes de adicionar etapas.");
      return;
    }
    if (!tipo || !(state.esquema.regras || {})[tipo]) return;
    sincronizarTela();
    state.regras.push({ type: tipo });
    renderFormulario();
    marcarPendente(true);
    agendarSalvar();
    abrirEtapa(state.regras.length - 1);
  }

  // --- coletar e sincronizar ---------------------------------------------

  function lerValorControle(control) {
    if (control.tagName === "SELECT" && control.dataset.sub) {
      if (control.value === "true") return true;
      if (control.value === "false") return false;
    }
    if (control.type === "checkbox") return control.checked;
    return control.value;
  }

  function coletar() {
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

  function sincronizarTela() {
    const dados = coletar();
    state.valores = dados.valores;
    state.filtro = dados.filtro;
    state.regras = dados.regras;
    state.erroFiltro = dados.erroFiltro;
  }

  function marcarPendente(valor) {
    state.pendente = Boolean(valor);
    if (valor) state.edicoes += 1;
    const alvo = el("form-estado");
    alvo.classList.toggle("pendente", state.pendente);
    if (state.pendente) alvo.textContent = "alterações não salvas…";
  }

  // O pop-up cobre o formulário: o estado de salvamento é espelhado nele.
  function espelharEstado() {
    const origem = el("form-estado");
    if (!origem) return;
    ["avancado-estado", "etapa-estado"].forEach((id) => {
      const destino = el(id);
      if (!destino) return;
      destino.textContent = origem.textContent;
      destino.classList.toggle("pendente", origem.classList.contains("pendente"));
    });
  }

  function agendarSalvar() {
    clearTimeout(state.timer);
    state.timer = setTimeout(() => salvar(false), DEBOUNCE_SALVAR);
  }

  function cancelarSalvamentoAgendado() {
    clearTimeout(state.timer);
    state.timer = null;
  }

  /* Enfileira: cada salvamento espera o anterior. Captura a geração atual:
   * se a consulta mudar antes de ele rodar, ele não faz nada. */
  function salvar(interativo = false) {
    const geracao = state.geracao;
    const tarefa = state.fila.then(() => executarSalvar(interativo, geracao));
    state.fila = tarefa.catch(() => false);
    return tarefa;
  }

  /* interativo=false vem do debounce: nunca abre diálogo. Quando a remoção
   * do filtro exigiria confirmação, ele aborta e o rascunho mantém o filtro
   * anterior. interativo=true vem de Executar e Publicar: aí sim pergunta. */
  async function executarSalvar(interativo, geracao) {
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
      const resultado = await req(
        "PUT", "/queries/" + encodeURIComponent(nome) + "/form", {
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
      el("form-estado").textContent = "falha ao salvar: " + erro.message;
      renderErros([{ campo: null, mensagem: erro.message }]);
      return false;
    }
  }

  function renderErros(erros) {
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

  function renderEstrutura(estrutura) {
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

  // --- abrir -------------------------------------------------------------

  async function abrir(nome) {
    if (state.pendente && state.nome && state.nome !== nome) {
      const continuar = window.confirm(
        "Há alterações não salvas em " + state.nome + ". Trocar de consulta agora?"
      );
      if (!continuar) return;
    }

    try {
      const dados = await req("GET", "/queries/" + encodeURIComponent(nome) + "/form");

      // A partir daqui, salvamentos pendentes da consulta anterior são
      // descartados: a tela passa a representar a consulta nova.
      cancelarSalvamentoAgendado();
      state.geracao += 1;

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
    } catch (erro) {
      mostrarErroGeral("Não foi possível abrir " + nome + ": " + erro.message);
    }
  }

  function mostrarErroGeral(msg) {
    const caixa = el("erro-geral");
    caixa.hidden = !msg;
    caixa.textContent = msg || "";
  }

  // --- preview -----------------------------------------------------------

  async function previsualizar() {
    if (!state.nome) return;

    const ok = await salvar(true);
    if (!ok) {
      el("preview-tabela").innerHTML =
        '<p class="vazio">Corrija o formulário (ou confirme a remoção do filtro) antes de executar.</p>';
      return;
    }

    // Executar fica só na faixa de opções; enquanto roda, o botão avisa.
    const botao = el("btn-faixa-executar");
    const rotulo = botao.querySelector("span");
    botao.disabled = true;
    rotulo.textContent = "Executando…";
    el("preview-info").textContent = "executando, isso pode demorar…";
    mostrarMetricas(null);

    try {
      const atual = await req("GET", "/queries/" + encodeURIComponent(state.nome));
      const texto = (atual.rascunho && atual.rascunho.texto) || atual.publicada;
      if (!texto) throw new Error("sem conteúdo para executar");

      const dados = await req(
        "POST", "/queries/" + encodeURIComponent(state.nome) + "/preview",
        { texto, limite: Number(el("limite").value) || 50 }
      );
      renderPreview(dados);
      renderEstrutura(dados.estrutura);
    } catch (erro) {
      el("preview-tabela").innerHTML = '<p class="vazio">' + esc(erro.message) + "</p>";
      el("preview-info").textContent = "";
    } finally {
      rotulo.textContent = "Executar";
      botao.disabled = !state.nome;
    }
  }

  function mostrarMetricas(metricas, duracao) {
    const rodape = el("preview-metricas");
    const html = metricas && window.MetricasPreview ? window.MetricasPreview.montar(metricas, duracao) : "";
    rodape.innerHTML = html;
    rodape.hidden = !html;
  }

  function renderPreview(dados) {
    const colunas = dados.colunas || [];
    const linhas = dados.linhas || [];

    el("preview-info").textContent = dados.linhas_totais + " linha(s) · " +
      dados.duracao_s + "s" + (dados.parcial ? " · exibindo " + linhas.length : "");
    mostrarMetricas(dados.metricas, dados.duracao_s);

    if (!colunas.length) {
      el("preview-tabela").innerHTML = '<p class="vazio">A consulta não retornou colunas.</p>';
      return;
    }

    const cabecalho = colunas.map((c) => "<th>" + esc(c) + "</th>").join("");
    const corpo = linhas.map((linha) =>
      "<tr>" + colunas.map((_, i) =>
        "<td>" + esc(linha[i] == null ? "" : linha[i]) + "</td>").join("") + "</tr>"
    ).join("");

    el("preview-tabela").innerHTML =
      "<table><thead><tr>" + cabecalho + "</tr></thead><tbody>" +
      (corpo || '<tr><td class="vazio" colspan="' + colunas.length + '">nenhuma linha</td></tr>') +
      "</tbody></table>";
  }

  // --- publicar ----------------------------------------------------------

  async function abrirPublicacao() {
    if (!state.nome) return;

    const ok = await salvar(true);
    if (!ok) {
      mostrarErroGeral("Resolva o formulário antes de publicar.");
      return;
    }

    try {
      const resumo = await req(
        "GET", "/queries/" + encodeURIComponent(state.nome) + "/alteracoes"
      );
      state.alteracoes = resumo.linhas || [];

      if (!state.alteracoes.length && !resumo.consulta_nova) {
        el("form-estado").textContent = "sem alterações para publicar";
        return;
      }

      const alvo = el("lista-alteracoes");
      alvo.innerHTML = state.alteracoes.length
        ? state.alteracoes.map((l) =>
            '<div class="linha"><span class="tag ' + esc(l.mudanca) + '">' +
            esc(l.mudanca) + "</span>" +
            '<span class="campo-nome">' + esc(l.campo) + "</span>" +
            '<span class="valores">' + esc(l.antes == null ? "—" : l.antes) + " → " +
            esc(l.depois == null ? "—" : l.depois) + "</span></div>").join("")
        : "";

      el("publicar-erro").hidden = true;

      if (resumo.consulta_nova) {
        alvo.insertAdjacentHTML("afterbegin",
          '<p class="fraco">Consulta nova: o arquivo ainda não existe em config/queries.</p>');
      }

      el("dlg-publicar").showModal();
    } catch (erro) {
      mostrarErroGeral("Não foi possível comparar: " + erro.message);
    }
  }

  async function publicar(evento) {
    evento.preventDefault();
    el("publicar-erro").hidden = true;
    const nome = state.nome;

    try {
      await req("POST", "/queries/" + encodeURIComponent(nome) + "/publicar", {});
      el("dlg-publicar").close();
      await carregarLista();
      await abrir(nome);
      el("form-estado").textContent = "publicado";
    } catch (erro) {
      const caixa = el("publicar-erro");
      caixa.hidden = false;
      caixa.textContent = erro.message;
    }
  }

  /* Rascunho criado a partir de uma versão publicada que mudou depois
   * (git pull, edição manual do YAML): a tela abre o rascunho, então sem
   * este aviso a correção publicada ficava escondida, e a pré-visualização
   * executava a versão velha. */
  function mostrarAvisoRascunho(info) {
    const caixa = el("aviso-rascunho");
    if (!info || !info.desatualizado) {
      caixa.hidden = true;
      return;
    }
    const quando = (iso) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "?");
    el("aviso-rascunho-texto").textContent =
      "A versão publicada desta consulta mudou em " + quando(info.publicado_alterado_em) +
      ", depois que este rascunho foi criado (" + quando(info.rascunho_criado_em) + "). " +
      "A tela e a pré-visualização estão usando o rascunho, sem essa mudança. " +
      "Para manter suas edições, use Publicar (ele mostra as diferenças antes de confirmar).";
    caixa.hidden = false;
  }

  async function descartar(evento, { semConfirmar = false } = {}) {
    if (!state.nome) return;
    if (!semConfirmar && !window.confirm('Descartar o rascunho de "' + state.nome + '"?')) return;

    const nome = state.nome;
    cancelarSalvamentoAgendado();
    state.geracao += 1;

    try {
      await state.fila;  // aguarda gravação em curso para não recriar o rascunho
      await req("DELETE", "/queries/" + encodeURIComponent(nome) + "/rascunho");
      await carregarLista();
      await abrir(nome);
    } catch (erro) {
      mostrarErroGeral("Não foi possível descartar: " + erro.message);
    }
  }

  // --- duplicar ----------------------------------------------------------

  function abrirDuplicar() {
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

  async function duplicar(evento) {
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
      await req("POST", "/queries/" + encodeURIComponent(origem) + "/duplicar", { novo_nome: novo });
      el("dlg-duplicar").close();
      await carregarLista();
      await abrir(novo);
      el("form-estado").textContent = "cópia criada a partir de " + origem + " (rascunho)";
    } catch (erro) {
      caixa.hidden = false;
      caixa.textContent = erro.message;
    }
  }

  async function excluir() {
    if (!state.nome) return;
    const nome = state.nome;

    try {
      const refs = await req(
        "GET", "/queries/" + encodeURIComponent(nome) + "/referencias"
      );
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

      await req(
        "DELETE",
        "/queries/" + encodeURIComponent(nome) + (usos.length ? "?forcar=1" : "")
      );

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

  // --- ajuda -------------------------------------------------------------

  function encontrarAjuda(chave, tipoRegra) {
    if (!state.esquema) return null;

    if (tipoRegra) {
      const campos = ((state.esquema.regras || {})[tipoRegra] || {}).campos || [];
      const campo = campos.find((c) => c.chave === chave);
      return campo ? [campo.rotulo, campo.ajuda || "Campo da regra."] : null;
    }

    for (const grupo of state.esquema.grupos || []) {
      for (const campo of grupo.campos || []) {
        if (campo.chave === chave) {
          return [campo.rotulo, campo.ajuda || "Sem descrição."];
        }
      }
    }
    return null;
  }

  function mostrarAjuda(chave, tipoRegra) {
    const info = encontrarAjuda(chave, tipoRegra);
    if (!info) return;
    const html = '<p class="ajuda-campo">' + esc(info[0]) + "</p><p>" + esc(info[1]) + "</p>";
    el("ajuda").innerHTML = html;
    el("ajuda-avancado").innerHTML = html;
    el("ajuda-etapa").innerHTML = html;
  }

  function mostrarAjudaDoAlvo(evento) {
    const alvo = evento.target.closest(SELETOR_AJUDA);
    if (!alvo) return;

    if (alvo.dataset.regraCampo) {
      const bloco = alvo.closest(".regra");
      const seletor = bloco && bloco.querySelector("[data-regra-tipo]");
      mostrarAjuda(alvo.dataset.regraCampo, seletor ? seletor.value : null);
      return;
    }
    mostrarAjuda(alvo.dataset.chave || alvo.dataset.chaveAjuda || "filter", null);
  }

  // --- eventos -----------------------------------------------------------

  /* Listeners do formulário. Ligados em #campos e em #campos-avancados:
   * as duas áreas compartilham o mesmo state e o mesmo salvamento. */
  function ligarEventosDaArea(area) {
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

  function ligarEventosAvancado() {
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

  function ligarEventos() {
    el("lista-publicadas").addEventListener("click", (evento) => {
      const b = evento.target.closest("button[data-nome]");
      if (b) abrir(b.dataset.nome);
    });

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
        await req("POST", "/queries/" + encodeURIComponent(nome) + "/rascunho", {
          texto: "name: " + nome + "\nenabled: true\n\noutput:\n  file: saida/" +
            nome + ".csv\n  columns: []\n",
        });
        el("dlg-nova").close();
        await carregarLista();
        await abrir(nome);
      } catch (erro) {
        el("nova-erro").hidden = false;
        el("nova-erro").textContent = erro.message;
      }
    });
  }

  function iniciar() {
    let recolhida = false;
    try { recolhida = localStorage.getItem(CHAVE_FAIXA) === "1"; } catch (_) { /* sem storage */ }
    aplicarFaixaRecolhida(recolhida);
    ligarEventos();
    carregarEsquemaFaixa();
    renderFaixa();
    renderEtapas();
    carregarLista();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", iniciar);
  } else {
    iniciar();
  }
})();
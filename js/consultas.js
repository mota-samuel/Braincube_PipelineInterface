/* Editor de consultas por formulário.
 *
 * O front não conhece campo nenhum: recebe o esquema do backend e monta a
 * tela. O YAML nunca é exibido — o usuário só aplica mudanças.
 *
 * Fluxo: escolher consulta → editar campos → salvar (vira rascunho) →
 * pré-visualizar → publicar com resumo das alterações.
 *
 * Três regras contra perda de dados:
 *   1. antes de qualquer re-render, a tela é sincronizada para o state —
 *      senão o redesenho descarta o que foi digitado;
 *   2. o filtro é editado como JSON e a remoção total exige confirmação,
 *      porque a API do Braincube responde HTTP 500 sem filtro;
 *   3. o salvamento automático nunca abre diálogo: quando a remoção exige
 *      confirmação, ele aborta e espera uma ação explícita.
 */
(() => {
  const BASE = resolverBase();
  const API = "/api/v1";
  const DEBOUNCE_SALVAR = 900;

  const state = {
    lista: { publicadas: [], rascunhos: [], aviso: null },
    nome: null,
    esquema: null,
    valores: {},
    filtro: {},
    filtroPublicado: {},
    regras: [],
    publicado: false,
    alteracoes: [],
    pendente: false,
    erroFiltro: null,
    timer: null,
  };

  const el = (id) => document.getElementById(id);

  function resolverBase() {
    const candidatos = [
      window.ETL_API,
      window.API_BASE, window.API_URL,
      window.API && window.API.base, window.API && window.API.baseUrl,
      window.CONFIG && window.CONFIG.apiBase, window.config && window.config.apiBase,
    ];
    const achado = candidatos.find((v) => typeof v === "string" && v.trim());
    if (achado) return achado.trim().replace(/\/+$/, "");
    if (location.port === "8765") return "";
    return location.protocol + "//" + location.hostname + ":8765";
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
      const opcoes = (campo.opcoes || []).map((o) =>
        '<option value="' + esc(o) + '"' + (String(valor) === String(o) ? " selected" : "") +
        ">" + esc(o) + "</option>").join("");
      return '<div class="campo"><label for="' + id + '">' + esc(campo.rotulo) + "</label>" +
        '<select id="' + id + '" data-chave="' + esc(campo.chave) + '"' + bloqueado + ">" +
        opcoes + "</select></div>";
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
        (campo.min != null ? ' min="' + campo.min + '"' : "") +
        (campo.max != null ? ' max="' + campo.max + '"' : "") +
        ' value="' + esc(valor == null ? "" : valor) + '"' + bloqueado + "></div>";
    }

    if (tipo === "json") {
      const texto = valor == null || Object.keys(valor).length === 0
        ? "" : JSON.stringify(valor, null, 2);
      return '<div class="campo"><label for="' + id + '">' + esc(campo.rotulo) + "</label>" +
        '<textarea id="' + id + '" class="editor-json" data-filtro="1" spellcheck="false" ' +
        'placeholder=\'{"BETWEEN": ["dataset", "{window.start}", "{window.end}"]}\'>' +
        esc(texto) + "</textarea>" +
        '<span class="dica">objeto JSON: chave é o operador, valor é a lista de argumentos. ' +
        "BETWEEN exige exatamente 3. Vazio remove o filtro do arquivo.</span></div>";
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
    const cols = (campo.subcampos || []).length;
    const lista = Array.isArray(itens) ? itens : [];

    alvo.innerHTML = lista.length
      ? lista.map((item, indice) =>
          '<div class="objeto" data-indice="' + indice + '" style="grid-template-columns:repeat(' +
          cols + ',1fr) auto">' + controlesDeObjeto(campo, item, indice, prefixo) + "</div>"
        ).join("")
      : '<span class="dica">nenhum item</span>';
  }

  function renderRegras() {
    const alvo = el("campos").querySelector('.grupo[data-grupo="rules"] .regras');
    if (!alvo || !state.esquema) return;

    const tipos = Object.keys(state.esquema.regras || {});

    alvo.innerHTML = state.regras.map((regra, indice) => {
      const def = state.esquema.regras[regra.type] || { rotulo: regra.type, campos: [] };

      const seletor = '<select data-regra-tipo="' + indice + '">' +
        tipos.map((t) => '<option value="' + esc(t) + '"' +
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
          return '<div class="campo"><label>' + esc(campo.rotulo) + "</label>" +
            '<textarea data-regra-campo="' + esc(campo.chave) + '" data-regra-indice="' + indice +
            '" data-tipo="lista">' + esc(texto) + "</textarea></div>";
        }

        if (campo.tipo === "selecao") {
          return '<div class="campo"><label>' + esc(campo.rotulo) + "</label>" +
            '<select data-regra-campo="' + esc(campo.chave) + '" data-regra-indice="' + indice + '">' +
            (campo.opcoes || []).map((o) => '<option value="' + esc(o) + '"' +
              (String(valor) === String(o) ? " selected" : "") + ">" + esc(o) +
              "</option>").join("") + "</select></div>";
        }

        if (campo.tipo === "numero") {
          return '<div class="campo"><label>' + esc(campo.rotulo) + "</label>" +
            '<input type="number" data-regra-campo="' + esc(campo.chave) +
            '" data-regra-indice="' + indice + '" value="' +
            esc(valor == null ? "" : valor) + '"></div>';
        }

        return '<div class="campo"><label>' + esc(campo.rotulo) + "</label>" +
          '<input type="text" data-regra-campo="' + esc(campo.chave) +
          '" data-regra-indice="' + indice + '" value="' +
          esc(valor == null ? "" : valor) + '"></div>';
      }).join("");

      return '<div class="regra" data-indice="' + indice + '">' +
        '<div class="regra-topo"><span class="indice">' + (indice + 1) + "</span>" + seletor +
        '<button type="button" class="item-acao" data-mover="' + indice +
        '" data-dir="-1">↑</button>' +
        '<button type="button" class="item-acao" data-mover="' + indice +
        '" data-dir="1">↓</button>' +
        '<button type="button" class="item-acao perigo" data-remover-regra="' + indice +
        '">×</button></div>' +
        (def.ajuda ? '<p class="dica">' + esc(def.ajuda) + "</p>" : "") +
        campos + "</div>";
    }).join("") ||
      '<p class="dica">Nenhuma regra. A consulta devolve os dados como vêm da origem.</p>';

    state.regras.forEach((regra, indice) => {
      const def = state.esquema.regras[regra.type];
      if (!def) return;
      (def.campos || []).filter((c) => c.tipo === "objetos").forEach((campo) => {
        const prefixo = "rules." + indice + "." + campo.chave;
        const alvoSub = alvo.querySelector('.objetos[data-chave="' + prefixo + '"]');
        renderObjetosEm(alvoSub, campo, regra[campo.chave], prefixo);
      });
    });
  }

  function renderFormulario() {
    const alvo = el("campos");
    if (!state.esquema) { alvo.innerHTML = ""; return; }

    alvo.innerHTML = state.esquema.grupos.map((grupo) => {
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
      return '<section class="grupo" data-grupo="' + esc(grupo.id) + '"><h3>' +
        esc(grupo.titulo) + "</h3>" + campos + "</section>";
    }).join("");

    state.esquema.grupos.forEach((grupo) => {
      (grupo.campos || []).filter((c) => c.tipo === "objetos").forEach((campo) => {
        const alvoObj = alvo.querySelector('.objetos[data-chave="' + campo.chave + '"]');
        renderObjetosEm(alvoObj, campo, state.valores[campo.chave], campo.chave);
      });
    });

    renderRegras();
    aplicarDependencias();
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
        if (wrapper) wrapper.hidden = String(pai.value) !== String(campo.depende.valor);
      });
    });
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

    el("campos")
      .querySelectorAll("input[data-chave], select[data-chave], textarea[data-chave]")
      .forEach((control) => {
        valores[control.dataset.chave] = lerValorControle(control);
      });

    el("campos").querySelectorAll(".objetos[data-chave]").forEach((bloco) => {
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
     * liberada depois de confirmação, em salvar(interativo). */
    let filtro = {};
    let erroFiltro = null;
    const area = el("campos").querySelector("[data-filtro]");

    if (area) {
      const texto = area.value.trim();
      if (texto) {
        try {
          const lido = JSON.parse(texto);
          if (typeof lido !== "object" || lido === null || Array.isArray(lido)) {
            erroFiltro = 'o filtro precisa ser um objeto JSON, como ' +
              '{"BETWEEN": ["dataset", "{window.start}", "{window.end}"]}';
          } else {
            filtro = lido;
          }
        } catch (erro) {
          erroFiltro = "JSON do filtro inválido: " + erro.message;
        }
      }
    }

    const regras = [];
    el("campos").querySelectorAll('.grupo[data-grupo="rules"] .regra').forEach((bloco) => {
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
    const alvo = el("form-estado");
    alvo.classList.toggle("pendente", state.pendente);
    if (state.pendente) alvo.textContent = "alterações não salvas…";
  }

  function agendarSalvar() {
    clearTimeout(state.timer);
    state.timer = setTimeout(() => salvar(false), DEBOUNCE_SALVAR);
  }

  /* interativo=false vem do debounce: nunca abre diálogo. Quando a remoção
   * do filtro exigiria confirmação, ele aborta e o rascunho mantém o filtro
   * anterior. interativo=true vem de Executar e Publicar: aí sim pergunta. */
  async function salvar(interativo = false) {
    if (!state.nome || !state.esquema) return false;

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

    try {
      const resultado = await req(
        "PUT", "/queries/" + encodeURIComponent(state.nome) + "/form", {
          valores: dados.valores,
          filtro: dados.filtro,
          regras: dados.regras,
          confirmar_remocao_filtro: confirmarRemocao,
        }
      );

      const alteracoes = resultado.alteracoes || {};
      state.alteracoes = alteracoes.linhas || [];
      state.publicado = false;

      renderErros(resultado.erros || []);
      renderEstrutura(resultado.estrutura);

      const semMudanca = Boolean(alteracoes.igual) && Boolean(alteracoes.tem_publicado);
      el("btn-publicar").disabled = !resultado.ok || semMudanca;
      el("btn-descartar").disabled = !alteracoes.tem_rascunho;

      marcarPendente(false);
      el("form-estado").textContent = resultado.ok
        ? (semMudanca ? "sem alterações" : "rascunho salvo")
        : "corrija os erros";

      if (resultado.aviso_formatacao) {
        const caixa = el("aviso");
        caixa.hidden = false;
        caixa.textContent = resultado.aviso_formatacao;
      }

      if (!(state.lista.rascunhos || []).some((r) => r.nome === state.nome)) {
        carregarLista();
      }

      return Boolean(resultado.ok);
    } catch (erro) {
      el("form-estado").textContent = "falha ao salvar: " + erro.message;
      renderErros([{ campo: null, mensagem: erro.message }]);
      return false;
    }
  }

  function renderErros(erros) {
    const caixa = el("erros");
    if (!erros || !erros.length) { caixa.hidden = true; caixa.innerHTML = ""; return; }
    caixa.hidden = false;
    caixa.innerHTML = "<ul>" + erros.map((e) =>
      "<li>" + (e.campo ? "<b>" + esc(e.campo) + "</b>: " : "") + esc(e.mensagem) + "</li>"
    ).join("") + "</ul>";
  }

  function renderEstrutura(estrutura) {
    const alvo = el("estrutura");
    if (!estrutura) { alvo.innerHTML = ""; return; }

    const etapas = (estrutura.regras || []).map((r, i) =>
      '<span class="etapa"><b>' + (i + 1) + ".</b> " + esc(r.tipo) + "</span>");

    const meta = [
      estrutura.colunas_saida.length + " coluna(s) de saída",
      "janela " + estrutura.janela_anos + " ano(s)",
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

      state.nome = nome;
      if (dados.esquema) state.esquema = dados.esquema;
      state.valores = dados.valores || {};
      state.filtro = dados.filtro || {};
      state.filtroPublicado = dados.filtro_publicado || {};
      state.regras = dados.regras || [];
      state.erroFiltro = null;
      state.publicado = Boolean(dados.tem_publicado) && !dados.tem_rascunho;

      el("form-nome").textContent = nome;
      el("form-estado").textContent = dados.tem_rascunho
        ? "rascunho carregado" : "versão publicada";
      el("btn-publicar").disabled = !dados.tem_rascunho;
      el("btn-descartar").disabled = !dados.tem_rascunho;
      el("btn-excluir").disabled = !dados.tem_publicado;
      marcarPendente(false);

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

    const botao = el("btn-preview");
    botao.disabled = true;
    botao.textContent = "executando…";
    el("preview-info").textContent = "executando, isso pode demorar…";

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
      botao.disabled = false;
      botao.textContent = "Executar";
    }
  }

  function renderPreview(dados) {
    const colunas = dados.colunas || [];
    const linhas = dados.linhas || [];

    el("preview-info").textContent = dados.linhas_totais + " linha(s) · " +
      dados.duracao_s + "s" + (dados.parcial ? " · exibindo " + linhas.length : "");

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

      const alvo = el("lista-alteracoes");
      alvo.innerHTML = state.alteracoes.length
        ? state.alteracoes.map((l) =>
            '<div class="linha"><span class="tag ' + esc(l.mudanca) + '">' +
            esc(l.mudanca) + "</span>" +
            '<span class="campo-nome">' + esc(l.campo) + "</span>" +
            '<span class="valores">' + esc(l.antes == null ? "—" : l.antes) + " → " +
            esc(l.depois == null ? "—" : l.depois) + "</span></div>").join("")
        : '<p class="fraco">Nenhuma diferença entre rascunho e versão publicada.</p>';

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

    try {
      await req("POST", "/queries/" + encodeURIComponent(state.nome) + "/publicar", {});
      el("dlg-publicar").close();
      await carregarLista();
      await abrir(state.nome);
      el("form-estado").textContent = "publicado";
    } catch (erro) {
      const caixa = el("publicar-erro");
      caixa.hidden = false;
      caixa.textContent = erro.message;
    }
  }

  async function descartar() {
    if (!state.nome) return;
    if (!window.confirm('Descartar o rascunho de "' + state.nome + '"?')) return;

    try {
      await req("DELETE", "/queries/" + encodeURIComponent(state.nome) + "/rascunho");
      await carregarLista();
      await abrir(state.nome);
    } catch (erro) {
      mostrarErroGeral("Não foi possível descartar: " + erro.message);
    }
  }

  async function excluir() {
    if (!state.nome) return;

    try {
      const refs = await req(
        "GET", "/queries/" + encodeURIComponent(state.nome) + "/referencias"
      );
      const usos = [];
      if ((refs.jobs || []).length) usos.push("jobs: " + refs.jobs.join(", "));
      if ((refs.consultas || []).length) usos.push("consultas: " + refs.consultas.join(", "));

      const aviso = usos.length
        ? "\n\nATENÇÃO: em uso por " + usos.join("; ") + ". Remover quebra essas execuções."
        : "";

      if (!window.confirm('Excluir "' + state.nome + '"?\n\nUm backup datado é guardado.' + aviso)) {
        return;
      }

      await req(
        "DELETE",
        "/queries/" + encodeURIComponent(state.nome) + (usos.length ? "?forcar=1" : "")
      );

      state.nome = null;
      el("campos").innerHTML = "";
      el("form-nome").textContent = "selecione uma consulta";
      el("form-estado").textContent = "—";
      el("btn-publicar").disabled = true;
      el("btn-excluir").disabled = true;
      el("btn-descartar").disabled = true;
      el("estrutura").innerHTML = "";
      el("preview-tabela").innerHTML = "";
      el("preview-info").textContent = "";
      marcarPendente(false);
      await carregarLista();
    } catch (erro) {
      mostrarErroGeral("Não foi possível excluir: " + erro.message);
    }
  }

  // --- ajuda -------------------------------------------------------------

  function encontrarAjuda(chave) {
    if (!state.esquema) return null;

    for (const grupo of state.esquema.grupos || []) {
      for (const campo of grupo.campos || []) {
        if (campo.chave === chave) {
          return [campo.rotulo, campo.ajuda || "Sem descrição."];
        }
      }
    }

    for (const tipo of Object.keys(state.esquema.regras || {})) {
      for (const campo of state.esquema.regras[tipo].campos || []) {
        if (campo.chave === chave) return [campo.rotulo, campo.ajuda || "Campo da regra."];
      }
    }

    return null;
  }

  function mostrarAjuda(chave) {
    const info = encontrarAjuda(chave);
    if (!info) return;
    el("ajuda").innerHTML =
      '<p class="ajuda-campo">' + esc(info[0]) + "</p><p>" + esc(info[1]) + "</p>";
  }

  // --- eventos -----------------------------------------------------------

  function ligarEventos() {
    el("lista-publicadas").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-nome]");
      if (b) abrir(b.dataset.nome);
    });

    el("lista-rascunhos").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-nome]");
      if (b) abrir(b.dataset.nome);
    });

    el("campos").addEventListener("input", () => {
      marcarPendente(true);
      agendarSalvar();

      const area = el("campos").querySelector("[data-filtro]");
      if (area && document.activeElement === area) {
        try {
          if (area.value.trim()) JSON.parse(area.value);
          area.classList.remove("invalido");
        } catch (_) {
          area.classList.add("invalido");
        }
      }
    });

    el("campos").addEventListener("change", () => {
      aplicarDependencias();
      marcarPendente(true);
      agendarSalvar();
    });

    el("campos").addEventListener("mouseover", (evento) => {
      const alvo = evento.target.closest("[data-chave],[data-regra-campo],[data-filtro]");
      if (!alvo) return;
      mostrarAjuda(alvo.dataset.chave || alvo.dataset.regraCampo || "filter");
    });

    el("campos").addEventListener("click", (evento) => {
      if (evento.target.id === "btn-add-regra") {
        sincronizarTela();
        const tipos = Object.keys(state.esquema.regras || {});
        if (!tipos.length) return;
        state.regras.push({ type: tipos[0] });
        renderFormulario();
        marcarPendente(true);
        agendarSalvar();
        return;
      }

      const removerRegra = evento.target.closest("[data-remover-regra]");
      if (removerRegra) {
        sincronizarTela();
        state.regras.splice(Number(removerRegra.dataset.removerRegra), 1);
        renderFormulario();
        marcarPendente(true);
        agendarSalvar();
        return;
      }

      const mover = evento.target.closest("[data-mover]");
      if (mover) {
        sincronizarTela();
        const i = Number(mover.dataset.mover);
        const j = i + Number(mover.dataset.dir);
        if (j >= 0 && j < state.regras.length) {
          const tmp = state.regras[i];
          state.regras[i] = state.regras[j];
          state.regras[j] = tmp;
          renderFormulario();
          marcarPendente(true);
          agendarSalvar();
        }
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
          state.valores[chave] = Array.isArray(state.valores[chave])
            ? state.valores[chave] : [];
          state.valores[chave].push({});
        }

        renderFormulario();
        marcarPendente(true);
        agendarSalvar();
      }
    });

    el("campos").addEventListener("change", (evento) => {
      const seletor = evento.target.closest("[data-regra-tipo]");
      if (!seletor) return;
      sincronizarTela();
      const indice = Number(seletor.dataset.regraTipo);
      state.regras[indice] = { type: seletor.value };
      renderFormulario();
      marcarPendente(true);
      agendarSalvar();
    });

    el("btn-preview").addEventListener("click", previsualizar);
    el("btn-publicar").addEventListener("click", abrirPublicacao);
    el("btn-descartar").addEventListener("click", descartar);
    el("btn-excluir").addEventListener("click", excluir);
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
    ligarEventos();
    carregarLista();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", iniciar);
  } else {
    iniciar();
  }
})();
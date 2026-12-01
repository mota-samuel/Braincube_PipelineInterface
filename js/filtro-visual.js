/* Editor visual do filtro da consulta (operadores da API do Braincube).
 *
 * O filtro continua sendo o objeto JSON da API — {"OPERADOR": [args]} —
 * gravado na textarea [data-filtro], que o consultas.js lê e salva como
 * sempre. Este módulo só oferece uma forma de montar esse objeto sem
 * escrever JSON: condições (variável, operador, valor) combinadas por
 * "todas" (AND) ou "qualquer" (OR), com grupos aninhados.
 *
 * Fidelidade: o JSON gerado a partir de um filtro lido é equivalente ao
 * original. Filtro que o editor não representa sem perda (operadores
 * aritméticos, NOT de grupo, texto solto em comparação…) abre no modo JSON.
 *
 * AND/OR com mais de duas condições são gerados aninhados de dois em dois,
 * como nos exemplos da documentação: {"AND": [a, {"AND": [b, c]}]}.
 */
(function () {
  "use strict";

  const OPERADORES = [
    { id: "EQ", rotulo: "é igual a", api: "EQUALS", valores: 1 },
    { id: "NEQ", rotulo: "é diferente de", api: "EQUALS", negado: true, valores: 1 },
    { id: "GT", rotulo: "é maior que", api: "GREAT", valores: 1 },
    { id: "GTE", rotulo: "é maior ou igual a", api: "GREAT_EQUALS", valores: 1 },
    { id: "LT", rotulo: "é menor que", api: "LESS", valores: 1 },
    { id: "LTE", rotulo: "é menor ou igual a", api: "LESS_EQUALS", valores: 1 },
    { id: "BETWEEN", rotulo: "está entre", api: "BETWEEN", valores: 2 },
    { id: "IN", rotulo: "é um destes", api: "IN", valores: "lista" },
    { id: "NOTIN", rotulo: "não é nenhum destes", api: "IN", negado: true, valores: "lista" },
    { id: "NOTNULL", rotulo: "não está vazio", api: "NOTNULL", valores: 0 },
    { id: "NULL", rotulo: "está vazio", api: "NULL", valores: 0 },
  ];
  const POR_ID = Object.fromEntries(OPERADORES.map((o) => [o.id, o]));
  const POR_API = {
    EQUALS: "EQ", GREAT: "GT", GREAT_EQUALS: "GTE", LESS: "LT", LESS_EQUALS: "LTE",
    BETWEEN: "BETWEEN", IN: "IN", NOTNULL: "NOTNULL", NULL: "NULL",
  };

  const UUID = /^mb\d*\/d\d+$/;
  const UUID_NO_TEXTO = /mb\d*\/d\d+/;
  const DATA_API = /^(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})$/;
  const DATA_BR = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
  const NUMERO = /^-?\d+(?:[.,]\d+)?$/;
  const JANELA = { "{window.start}": "início da janela", "{window.end}": "fim da janela" };
  const JANELA_INV = { "início da janela": "{window.start}", "inicio da janela": "{window.start}",
    "fim da janela": "{window.end}" };

  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"]/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]
  ));
  const objetoSimples = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const umaChave = (v) => objetoSimples(v) && Object.keys(v).length === 1;

  // --- valores: API <-> texto do campo ----------------------------------

  /* Valor da API → texto mostrado no campo. null = não representável. */
  function valorParaTexto(valor, op) {
    if (typeof valor === "number") return String(valor);
    if (typeof valor === "boolean") return valor ? "verdadeiro" : "falso";
    if (Array.isArray(valor)) {
      // Discreto: ["texto"], só em igual/diferente (como na documentação).
      if ((op === "EQ" || op === "NEQ") && valor.length === 1 && typeof valor[0] === "string") {
        return valor[0];
      }
      return null;
    }
    if (typeof valor !== "string") return null;
    if (JANELA[valor]) return JANELA[valor];
    const d = DATA_API.exec(valor);
    if (d) return d[3] + "/" + d[2] + "/" + d[1] + " " + d[4] + ":" + d[5] + ":" + d[6];
    if (UUID.test(valor)) return valor;
    return null;  // texto solto: ambíguo (discreto ou variável?), fica no JSON
  }

  /* Texto do campo → valor da API. Devolve { valor } ou { erro }. */
  function textoParaValor(texto, op) {
    const t = String(texto == null ? "" : texto).trim();
    if (!t) return { erro: "informe o valor" };
    const chave = t.toLowerCase();
    if (JANELA_INV[chave]) return { valor: JANELA_INV[chave] };
    if (JANELA[t]) return { valor: t };
    if (NUMERO.test(t)) return { valor: Number(t.replace(",", ".")) };
    if (chave === "verdadeiro" || chave === "true") return { valor: true };
    if (chave === "falso" || chave === "false") return { valor: false };
    if (UUID.test(t)) return { valor: t };
    if (DATA_API.test(t)) return { valor: t };
    const d = DATA_BR.exec(t);
    if (d) {
      const p2 = (n) => String(n || 0).padStart(2, "0");
      const [, dia, mes, ano, h, mi, s] = d;
      if (Number(mes) < 1 || Number(mes) > 12 || Number(dia) < 1 || Number(dia) > 31) {
        return { erro: "data inválida: " + t };
      }
      return { valor: ano + p2(mes) + p2(dia) + "_" + p2(h) + p2(mi) + p2(s) };
    }
    if (op === "EQ" || op === "NEQ") return { valor: [t] };
    return { erro: "use número, data (dd/mm/aaaa hh:mm) ou janela de datas" };
  }

  // --- JSON da API <-> árvore ---------------------------------------------

  const novaCondicao = () => ({ tipo: "cond", variavel: "", op: "NOTNULL", textos: [] });
  const novoGrupo = (comb) => ({ tipo: "grupo", comb: comb || "AND", itens: [] });

  function lerCondicao(no) {
    if (!umaChave(no)) return null;
    let chave = Object.keys(no)[0];
    let args = no[chave];
    let negado = false;

    if (chave === "NOT") {
      const interno = Array.isArray(args) ? (args.length === 1 ? args[0] : null) : args;
      if (!umaChave(interno)) return null;
      chave = Object.keys(interno)[0];
      if (chave !== "EQUALS" && chave !== "IN") return null;
      args = interno[chave];
      negado = true;
    }

    let op = POR_API[chave];
    if (!op) return null;
    if (negado) op = op === "EQ" ? "NEQ" : "NOTIN";
    const def = POR_ID[op];

    if (!Array.isArray(args) || typeof args[0] !== "string") return null;
    const variavel = args[0];
    let textos = [];

    if (def.valores === 0) {
      if (args.length !== 1) return null;
    } else if (def.valores === "lista") {
      if (args.length !== 2 || !Array.isArray(args[1])) return null;
      if (!args[1].every((v) => typeof v === "string" && !v.includes(";"))) return null;
      textos = [args[1].join("; ")];
    } else {
      if (args.length !== def.valores + 1) return null;
      for (const v of args.slice(1)) {
        const t = valorParaTexto(v, op);
        if (t == null) return null;
        textos.push(t);
      }
    }
    return { tipo: "cond", variavel, op, textos };
  }

  function lerNo(no) {
    if (umaChave(no)) {
      const chave = Object.keys(no)[0];
      if (chave === "AND" || chave === "OR") {
        const args = no[chave];
        if (!Array.isArray(args) || args.length < 1) return null;
        const grupo = novoGrupo(chave);
        for (const arg of args) {
          const filho = lerNo(arg);
          if (!filho) return null;
          // a AND (b AND c) = a AND b AND c: achata a cadeia da documentação.
          if (filho.tipo === "grupo" && filho.comb === chave) grupo.itens.push(...filho.itens);
          else grupo.itens.push(filho);
        }
        return grupo;
      }
    }
    return lerCondicao(no);
  }

  /* Objeto do filtro → árvore (grupo raiz), ou null se não representável. */
  function paraArvore(filtro) {
    if (filtro == null || (objetoSimples(filtro) && !Object.keys(filtro).length)) return novoGrupo("AND");
    const no = lerNo(filtro);
    if (!no) return null;
    if (no.tipo === "grupo") return no;
    const raiz = novoGrupo("AND");
    raiz.itens.push(no);
    return raiz;
  }

  /* Árvore → { filtro, erros }. Erros: [{ caminho, mensagem }]. */
  function paraFiltro(raiz) {
    const erros = [];

    function gerarCondicao(c, caminho) {
      const def = POR_ID[c.op];
      const uuid = (UUID_NO_TEXTO.exec(c.variavel || "") || [])[0];
      if (!uuid) {
        erros.push({ caminho, mensagem: c.variavel ? "variável não reconhecida" : "escolha a variável" });
        return null;
      }
      const args = [uuid];
      if (def.valores === "lista") {
        const itens = String(c.textos[0] || "").split(/[;\n]/).map((s) => s.trim()).filter(Boolean);
        if (!itens.length) { erros.push({ caminho, mensagem: "informe ao menos um valor" }); return null; }
        args.push(itens);
      } else {
        for (let i = 0; i < def.valores; i++) {
          const r = textoParaValor(c.textos[i], c.op);
          if (r.erro) { erros.push({ caminho, mensagem: r.erro }); return null; }
          args.push(r.valor);
        }
      }
      const base = { [def.api]: args };
      return def.negado ? { NOT: [base] } : base;
    }

    function gerar(no, caminho) {
      if (no.tipo === "cond") return gerarCondicao(no, caminho);
      const filhos = no.itens.map((f, i) => gerar(f, caminho.concat(i))).filter(Boolean);
      if (!filhos.length) {
        if (caminho.length) erros.push({ caminho, mensagem: "grupo sem condições" });
        return null;
      }
      // Encadeia de dois em dois, da direita: [a, b, c] → OP[a, OP[b, c]].
      return filhos.reduceRight((acc, f) => (acc ? { [no.comb]: [f, acc] } : f), null);
    }

    const filtro = gerar(raiz, []) || {};
    return { filtro, erros };
  }

  function contarCondicoes(no) {
    if (!no) return 0;
    return no.tipo === "cond" ? 1 : no.itens.reduce((n, f) => n + contarCondicoes(f), 0);
  }

  // --- resumo em português -------------------------------------------------

  function nomeVariavel(texto, nomes) {
    const uuid = (UUID_NO_TEXTO.exec(texto || "") || [])[0];
    if (!uuid) return texto || "(variável)";
    return nomes[uuid] || uuid;
  }

  function resumo(no, nomes, raiz) {
    if (no.tipo === "cond") {
      const def = POR_ID[no.op];
      let txt = "<b>" + esc(nomeVariavel(no.variavel, nomes)) + "</b> " + esc(def.rotulo);
      if (def.valores === 1) txt += " <b>" + esc(no.textos[0] || "…") + "</b>";
      if (def.valores === 2) {
        txt += " <b>" + esc(no.textos[0] || "…") + "</b> e <b>" + esc(no.textos[1] || "…") + "</b>";
      }
      if (def.valores === "lista") txt += " <b>" + esc(no.textos[0] || "…") + "</b>";
      return txt;
    }
    if (!no.itens.length) return "";
    const ligacao = no.comb === "AND" ? " <i>e</i> " : " <i>ou</i> ";
    const partes = no.itens.map((f) => resumo(f, nomes, false)).filter(Boolean);
    const texto = partes.join(ligacao);
    return raiz || partes.length < 2 ? texto : "(" + texto + ")";
  }

  // --- tela ----------------------------------------------------------------

  function opcoesOperador(atual) {
    return OPERADORES.map((o) => '<option value="' + o.id + '"' + (o.id === atual ? " selected" : "") +
      ">" + esc(o.rotulo) + "</option>").join("");
  }

  function textoVariavel(valor, nomes) {
    const uuid = (UUID_NO_TEXTO.exec(valor || "") || [])[0];
    if (uuid && nomes[uuid]) return nomes[uuid] + " — " + uuid;
    return valor || "";
  }

  function htmlCondicao(c, caminho, nomes, idLista) {
    const def = POR_ID[c.op];
    const cam = caminho.join(".");
    const campoValor = (i, ph) => '<input type="text" class="fv-valor" data-fv="valor" data-i="' + i +
      '" list="fv-valores" value="' + esc(c.textos[i] || "") + '" placeholder="' + esc(ph) +
      '" aria-label="valor ' + (i + 1) + '">';

    let valores = "";
    if (def.valores === 1) valores = campoValor(0, "valor");
    else if (def.valores === 2) {
      valores = campoValor(0, "de") + '<span class="fv-e">e</span>' + campoValor(1, "até") +
        '<button type="button" class="fv-mini" data-fv="usar-janela" title="Preencher com o início e o fim da janela de datas">janela de datas</button>';
    } else if (def.valores === "lista") {
      valores = '<input type="text" class="fv-valor fv-lista" data-fv="valor" data-i="0" value="' +
        esc(c.textos[0] || "") + '" placeholder="valores separados por ;" aria-label="valores">';
    }

    return '<div class="fv-cond" data-caminho="' + cam + '">' +
      '<input type="text" class="fv-var" data-fv="variavel" list="' + idLista + '" value="' +
      esc(textoVariavel(c.variavel, nomes)) + '" placeholder="variável: digite o nome ou o código" ' +
      'aria-label="variável" spellcheck="false">' +
      '<select class="fv-op" data-fv="op" aria-label="operador">' + opcoesOperador(c.op) + "</select>" +
      '<div class="fv-valores">' + valores + "</div>" +
      '<button type="button" class="fv-remover" data-fv="remover" aria-label="remover condição" title="Remover condição">×</button>' +
      '<p class="fv-erro" hidden></p></div>';
  }

  function htmlGrupo(g, caminho, nomes, idLista) {
    const raiz = !caminho.length;
    const itens = g.itens.map((f, i) => f.tipo === "cond"
      ? htmlCondicao(f, caminho.concat(i), nomes, idLista)
      : htmlGrupo(f, caminho.concat(i), nomes, idLista)).join("");
    return '<div class="fv-grupo' + (raiz ? " fv-raiz" : "") + '" data-caminho="' + caminho.join(".") + '">' +
      '<div class="fv-grupo-topo"><select data-fv="comb" aria-label="combinação">' +
      '<option value="AND"' + (g.comb === "AND" ? " selected" : "") + ">Atender a todas as condições (E)</option>" +
      '<option value="OR"' + (g.comb === "OR" ? " selected" : "") + ">Atender a qualquer condição (OU)</option>" +
      "</select>" +
      (raiz ? "" : '<button type="button" class="fv-remover" data-fv="remover" aria-label="remover grupo" title="Remover grupo">×</button>') +
      "</div>" +
      '<div class="fv-itens">' + (itens || (raiz
        ? '<p class="fv-vazio">Nenhuma condição. Sem filtro a API costuma falhar; adicione ao menos uma.</p>'
        : "")) + "</div>" +
      '<p class="fv-erro" hidden></p>' +
      '<div class="fv-acoes">' +
      '<button type="button" class="fv-mini" data-fv="add-cond">+ condição</button>' +
      '<button type="button" class="fv-mini" data-fv="add-grupo">+ grupo</button>' +
      (raiz ? '<button type="button" class="fv-mini" data-fv="add-janela" title="Adiciona: Timestamp está entre o início e o fim da janela de datas">+ janela de datas</button>' : "") +
      "</div></div>";
  }

  function noPorCaminho(raiz, caminho) {
    return caminho.reduce((no, i) => (no ? no.itens[i] : null), raiz);
  }
  const lerCaminho = (el) => {
    const texto = el.closest("[data-caminho]").dataset.caminho;
    return texto === "" ? [] : texto.split(".").map(Number);
  };

  let contador = 0;

  /* Monta o editor em `container`, sincronizando com `textarea`.
   * opcoes: { variaveis: [{uuid, nome}], modo, arvore, aoAlterar(), aoMudarModo(modo, arvore) } */
  function montar(container, textarea, opcoes) {
    const idLista = "fv-variaveis-" + (++contador);
    const variaveis = opcoes.variaveis || [];
    const nomes = Object.fromEntries(variaveis.map((v) => [v.uuid, v.nome]));
    const aoAlterar = opcoes.aoAlterar || (() => {});
    const aoMudarModo = opcoes.aoMudarModo || (() => {});

    let lido = null;
    let erroJson = null;
    try {
      lido = textarea.value.trim() ? JSON.parse(textarea.value) : {};
    } catch (e) {
      erroJson = e.message;
    }

    // Árvore guardada (ex.: condição ainda incompleta) vale se gerar o mesmo filtro.
    let arvore = null;
    if (opcoes.arvore && lido && JSON.stringify(paraFiltro(opcoes.arvore).filtro) === JSON.stringify(lido)) {
      arvore = opcoes.arvore;
    } else if (lido) {
      arvore = paraArvore(lido);
    }
    let modo = "json";
    const avisoInicial = !arvore
      ? (erroJson ? "O JSON do filtro é inválido (" + erroJson + "). Corrija no modo JSON."
        : "Este filtro usa recursos que o editor visual não representa. Edite no modo JSON.")
      : "";

    container.innerHTML =
      '<div class="fv-modos" role="tablist" aria-label="modo de edição do filtro">' +
      '<button type="button" role="tab" data-fv="modo" data-modo="visual">Editor visual</button>' +
      '<button type="button" role="tab" data-fv="modo" data-modo="json">JSON (avançado)</button>' +
      "</div>" +
      '<p class="fv-aviso" hidden></p>' +
      '<div class="fv-visual"></div>' +
      '<datalist id="' + idLista + '">' + variaveis.map((v) =>
        '<option value="' + esc(v.nome + " — " + v.uuid) + '"></option>').join("") + "</datalist>" +
      '<datalist id="fv-valores"><option value="início da janela"></option>' +
      '<option value="fim da janela"></option></datalist>';

    const visual = container.querySelector(".fv-visual");
    const aviso = container.querySelector(".fv-aviso");

    function mostrarAviso(texto) {
      aviso.hidden = !texto;
      aviso.textContent = texto || "";
    }

    function desenhar() {
      visual.innerHTML = htmlGrupo(arvore, [], nomes, idLista) +
        '<div class="fv-resumo" aria-live="polite"></div>' +
        '<details class="fv-json"><summary>Ver JSON gerado</summary><pre></pre></details>';
      atualizar();
    }

    /* Regera o JSON na textarea, marca erros e atualiza resumo. */
    function atualizar() {
      const { filtro, erros } = paraFiltro(arvore);
      const texto = Object.keys(filtro).length ? JSON.stringify(filtro, null, 2) : "";
      textarea.value = texto;
      textarea.classList.remove("invalido");

      visual.querySelectorAll(".fv-erro").forEach((p) => { p.hidden = true; p.textContent = ""; });
      visual.querySelectorAll(".com-erro").forEach((n) => n.classList.remove("com-erro"));
      erros.forEach((e) => {
        const bloco = visual.querySelector('[data-caminho="' + e.caminho.join(".") + '"]');
        if (!bloco) return;
        bloco.classList.add("com-erro");
        const p = bloco.querySelector(":scope > .fv-erro");
        if (p) { p.hidden = false; p.textContent = e.mensagem; }
      });

      // Condição incompleta bloqueia o salvamento (ver coletar() no consultas.js).
      if (erros.length) {
        textarea.dataset.erroVisual = "filtro incompleto: " + erros.length + " condição(ões) a corrigir";
      } else {
        delete textarea.dataset.erroVisual;
      }

      const frase = resumo(arvore, nomes, true);
      visual.querySelector(".fv-resumo").innerHTML = frase
        ? "<span>Traz só as linhas em que</span> " + frase + "."
        : "<span>Sem condições: o filtro será removido do arquivo.</span>";
      visual.querySelector(".fv-json pre").textContent = texto || "(vazio)";
      aoMudarModo(modo, arvore);
    }

    function definirModo(novo) {
      modo = novo;
      textarea.hidden = modo === "visual";
      visual.hidden = modo !== "visual";
      container.querySelectorAll('[data-fv="modo"]').forEach((b) => {
        b.setAttribute("aria-selected", String(b.dataset.modo === modo));
      });
      if (modo === "visual") desenhar();
      else {
        delete textarea.dataset.erroVisual;
        aoMudarModo(modo, arvore);
      }
    }

    /* Troca pedida pelo usuário. Voltar ao visual relê o JSON digitado. */
    function aplicarModo(novo) {
      if (novo === modo) return;
      if (novo === "visual") {
        let obj;
        try {
          obj = textarea.value.trim() ? JSON.parse(textarea.value) : {};
        } catch (e) {
          mostrarAviso("JSON inválido (" + e.message + "). Corrija antes de voltar ao editor visual.");
          return;
        }
        const nova = paraArvore(obj);
        if (!nova) {
          mostrarAviso("Este filtro usa recursos que o editor visual não representa. Continue no modo JSON.");
          return;
        }
        arvore = nova;
      }
      mostrarAviso("");
      definirModo(novo);
    }

    container.addEventListener("click", (evento) => {
      const alvo = evento.target.closest("[data-fv]");
      if (!alvo) return;
      const acao = alvo.dataset.fv;
      if (acao === "modo") { aplicarModo(alvo.dataset.modo); return; }
      if (!["add-cond", "add-grupo", "add-janela", "remover", "usar-janela"].includes(acao)) return;

      const caminho = lerCaminho(alvo);
      const no = noPorCaminho(arvore, caminho);
      if (acao === "add-cond") no.itens.push(novaCondicao());
      else if (acao === "add-grupo") {
        const g = novoGrupo(no.comb === "AND" ? "OR" : "AND");
        g.itens.push(novaCondicao());
        no.itens.push(g);
      } else if (acao === "add-janela") {
        const tempo = variaveis.find((v) => /^timestamp$/i.test(v.nome)) ||
          variaveis.find((v) => /^data/i.test(v.nome));
        no.itens.push({ tipo: "cond", variavel: tempo ? tempo.uuid : "", op: "BETWEEN",
          textos: ["início da janela", "fim da janela"] });
      } else if (acao === "usar-janela") {
        no.textos = ["início da janela", "fim da janela"];
      } else if (acao === "remover") {
        const pai = noPorCaminho(arvore, caminho.slice(0, -1));
        pai.itens.splice(caminho[caminho.length - 1], 1);
      }
      desenhar();
      aoAlterar();
    });

    // Digitação: atualiza a árvore sem redesenhar (mantém o foco).
    container.addEventListener("input", (evento) => {
      const alvo = evento.target.closest("[data-fv]");
      if (!alvo || !visual.contains(alvo)) return;
      const no = noPorCaminho(arvore, lerCaminho(alvo));
      if (alvo.dataset.fv === "variavel") no.variavel = alvo.value;
      else if (alvo.dataset.fv === "valor") no.textos[Number(alvo.dataset.i)] = alvo.value;
      else return;
      atualizar();
    });

    container.addEventListener("change", (evento) => {
      const alvo = evento.target.closest("[data-fv]");
      if (!alvo || !visual.contains(alvo)) return;
      const no = noPorCaminho(arvore, lerCaminho(alvo));
      if (alvo.dataset.fv === "op") {
        const antes = POR_ID[no.op].valores;
        no.op = alvo.value;
        if (POR_ID[no.op].valores !== antes) no.textos = [];
        desenhar();
      } else if (alvo.dataset.fv === "comb") {
        no.comb = alvo.value;
        atualizar();
      } else if (alvo.dataset.fv === "variavel") {
        // Mostra "Nome — código" depois de escolher pelo código.
        alvo.value = textoVariavel(no.variavel, nomes);
      }
    });

    mostrarAviso(avisoInicial);
    definirModo(arvore && opcoes.modo !== "json" ? "visual" : "json");
  }

  /* Quantas condições o filtro tem (para o resumo da tela). null = não representável. */
  function contar(filtro) {
    const arvore = paraArvore(filtro);
    return arvore ? contarCondicoes(arvore) : null;
  }

  window.FiltroVisual = { montar, paraArvore, paraFiltro, contar, OPERADORES };
})();

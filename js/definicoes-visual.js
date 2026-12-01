/* Seletor das definitions (variáveis que a consulta pede ao Braincube).
 *
 * Substitui a caixa de texto "um código por linha" por duas listas:
 * disponíveis (do catálogo do Braincube, filtráveis por memory base e por
 * nome) e selecionadas. Os códigos escolhidos continuam na textarea
 * [data-chave="definitions.values"], um por linha: salvar e publicar não
 * mudam.
 */
(function () {
  "use strict";

  const LIMITE_LISTA = 300;
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"]/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]
  ));
  const semAcento = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const mbDoCodigo = (codigo) => String(codigo || "").split("/")[0].toLowerCase();

  /* Filtra por termos: todos precisam aparecer no nome ou no código.
   * Termo curto (1–2 letras, como o "J" de "Linha J") vale só no início de
   * uma palavra; senão "j" casaria com o j de "Ajinomoto". Termo maior vale
   * em qualquer parte (ex.: "1500002" dentro de "mb15/d1500002"). */
  function filtrar(variaveis, busca) {
    const termos = semAcento(busca).split(/\s+/).filter(Boolean);
    if (!termos.length) return variaveis;
    return variaveis.filter((v) => {
      const alvo = semAcento(v.nome + " " + v.codigo);
      const palavras = alvo.split(/[^a-z0-9]+/).filter(Boolean);
      return termos.every((t) => (t.length <= 2
        ? palavras.some((p) => p.startsWith(t))
        : alvo.includes(t)));
    });
  }

  function lerCodigos(textarea) {
    const vistos = new Set();
    return textarea.value.split(/\r?\n/).map((s) => s.trim()).filter((s) => {
      if (!s || vistos.has(s)) return false;
      vistos.add(s);
      return true;
    });
  }

  /* opcoes: { mbPadrao, buscarMbs(), buscarVariaveis(mb, atualizar), nomesIniciais, aoAlterar() } */
  function montar(container, textarea, opcoes) {
    const nomes = Object.assign({}, opcoes.nomesIniciais || {});
    const aoAlterar = opcoes.aoAlterar || (() => {});
    let selecionadas = lerCodigos(textarea);
    let disponiveis = [];
    let mb = (opcoes.mbPadrao || "mb15").toLowerCase();
    let busca = "";
    let pedido = 0;

    container.innerHTML =
      '<div class="dv-barra">' +
      '<label class="dv-campo">Memory base<input type="text" data-dv="mb" list="dv-mbs" value="' + esc(mb) +
      '" spellcheck="false" aria-label="memory base"></label>' +
      '<label class="dv-campo dv-busca">Buscar<input type="search" data-dv="busca" ' +
      'placeholder="nome ou código da variável" aria-label="buscar variável"></label>' +
      '<button type="button" class="fv-mini" data-dv="atualizar" title="Buscar de novo no Braincube, ignorando a lista guardada">Atualizar do Braincube</button>' +
      '<datalist id="dv-mbs"></datalist></div>' +
      '<p class="dv-aviso" hidden></p>' +
      '<div class="dv-paineis">' +
      '<section class="dv-painel"><header><b>Disponíveis</b><span class="dv-cont" data-dv="cont-disp"></span>' +
      '<button type="button" class="fv-mini" data-dv="todas">Selecionar as filtradas</button></header>' +
      '<ul class="dv-lista" data-dv="disponiveis"><li class="dv-vazio">carregando…</li></ul></section>' +
      '<section class="dv-painel"><header><b>Selecionadas</b><span class="dv-cont" data-dv="cont-sel"></span>' +
      '<button type="button" class="fv-mini" data-dv="limpar">Limpar</button></header>' +
      '<ol class="dv-lista dv-selecionadas" data-dv="selecionadas"></ol></section>' +
      "</div>";

    const q = (nome) => container.querySelector('[data-dv="' + nome + '"]');
    const aviso = container.querySelector(".dv-aviso");

    function gravar() {
      textarea.value = selecionadas.join("\n");
    }

    function desenharDisponiveis() {
      const filtradas = filtrar(disponiveis, busca);
      const marcadas = new Set(selecionadas);
      const mostradas = filtradas.slice(0, LIMITE_LISTA);
      q("cont-disp").textContent = filtradas.length + (filtradas.length === disponiveis.length ? "" : " de " + disponiveis.length);
      q("disponiveis").innerHTML = mostradas.length
        ? mostradas.map((v) =>
            '<li><label><input type="checkbox" data-dv="marcar" value="' + esc(v.codigo) + '"' +
            (marcadas.has(v.codigo) ? " checked" : "") + '><span class="dv-nome">' + esc(v.nome) +
            '</span><code>' + esc(v.codigo) + "</code></label></li>").join("") +
          (filtradas.length > LIMITE_LISTA
            ? '<li class="dv-vazio">mostrando ' + LIMITE_LISTA + " de " + filtradas.length + ": refine a busca</li>" : "")
        : '<li class="dv-vazio">' + (disponiveis.length ? "nenhuma variável com essa busca" : "nenhuma variável nesta memory base") + "</li>";
    }

    function desenharSelecionadas() {
      const fonte = (opcoes.mbPadrao || "").toLowerCase();
      q("cont-sel").textContent = selecionadas.length;
      q("selecionadas").innerHTML = selecionadas.length
        ? selecionadas.map((codigo, i) => {
            const outro = fonte && mbDoCodigo(codigo) !== fonte;
            return '<li class="' + (outro ? "dv-outro" : "") + '"><span class="dv-nome">' + esc(nomes[codigo] || "—") +
              "</span><code>" + esc(codigo) + "</code>" +
              (outro ? '<span class="dv-alerta" title="A consulta lê o dataset ' + esc(fonte) +
                '; esta variável é de outro e a API vai recusá-la">outro dataset</span>' : "") +
              '<button type="button" class="fv-remover" data-dv="remover" data-i="' + i +
              '" aria-label="remover ' + esc(codigo) + '" title="Remover">×</button></li>';
          }).join("")
        : '<li class="dv-vazio">nenhuma variável selecionada: a consulta não terá colunas</li>';
    }

    async function carregar(atualizar) {
      const meu = ++pedido;
      q("disponiveis").innerHTML = '<li class="dv-vazio">carregando ' + esc(mb) + "…</li>";
      aviso.hidden = true;
      try {
        const resposta = await opcoes.buscarVariaveis(mb, atualizar);
        if (meu !== pedido) return;  // o usuário já trocou de memory base
        mb = resposta.mb;
        q("mb").value = mb;
        disponiveis = resposta.variaveis || [];
        disponiveis.forEach((v) => { nomes[v.codigo] = v.nome; });
        if (resposta.aviso) { aviso.hidden = false; aviso.textContent = resposta.aviso; }
      } catch (erro) {
        if (meu !== pedido) return;
        disponiveis = [];
        aviso.hidden = false;
        aviso.textContent = "Não foi possível carregar as variáveis: " + erro.message;
      }
      desenharDisponiveis();
      desenharSelecionadas();
    }

    container.addEventListener("input", (evento) => {
      const alvo = evento.target.closest("[data-dv]");
      if (!alvo) return;
      if (alvo.dataset.dv === "busca") {
        evento.stopPropagation();  // buscar não é editar a consulta
        busca = alvo.value;
        desenharDisponiveis();
      } else if (alvo.dataset.dv === "mb") {
        evento.stopPropagation();
      }
    });

    container.addEventListener("change", (evento) => {
      const alvo = evento.target.closest("[data-dv]");
      if (!alvo) return;
      if (alvo.dataset.dv === "mb") {
        evento.stopPropagation();
        mb = alvo.value.trim().toLowerCase();
        if (mb) carregar(false);
        return;
      }
      if (alvo.dataset.dv === "marcar") {
        // O change sobe até a área do formulário, que agenda o salvamento.
        const codigo = alvo.value;
        selecionadas = alvo.checked
          ? (selecionadas.includes(codigo) ? selecionadas : selecionadas.concat(codigo))
          : selecionadas.filter((c) => c !== codigo);
        gravar();
        desenharSelecionadas();
      }
    });

    container.addEventListener("click", (evento) => {
      const alvo = evento.target.closest("button[data-dv]");
      if (!alvo) return;
      const acao = alvo.dataset.dv;
      if (acao === "atualizar") { carregar(true); return; }
      if (acao === "todas") {
        const novas = filtrar(disponiveis, busca).map((v) => v.codigo).filter((c) => !selecionadas.includes(c));
        if (!novas.length) return;
        selecionadas = selecionadas.concat(novas);
      } else if (acao === "limpar") {
        if (!selecionadas.length || !window.confirm("Remover as " + selecionadas.length + " variáveis selecionadas?")) return;
        selecionadas = [];
      } else if (acao === "remover") {
        selecionadas.splice(Number(alvo.dataset.i), 1);
      } else {
        return;
      }
      gravar();
      desenharDisponiveis();
      desenharSelecionadas();
      aoAlterar();
    });

    Promise.resolve(opcoes.buscarMbs ? opcoes.buscarMbs() : [])
      .then((mbs) => {
        container.querySelector("#dv-mbs").innerHTML =
          (mbs || []).map((m) => '<option value="' + esc(m) + '"></option>').join("");
      })
      .catch(() => {});
    desenharSelecionadas();
    carregar(false);

    return {
      /* Recarrega as selecionadas a partir da textarea (ex.: depois de importar do arquivo). */
      recarregar(novosNomes) {
        Object.assign(nomes, novosNomes || {});
        selecionadas = lerCodigos(textarea);
        desenharDisponiveis();
        desenharSelecionadas();
      },
    };
  }

  window.DefinicoesVisual = { montar, filtrar, lerCodigos };
})();

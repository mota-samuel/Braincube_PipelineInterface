/* Tela de Configuração (papel desenvolvedor).
 *
 * Mostra os parâmetros da instância por seção. Segredos nunca chegam aqui:
 * a API só informa se estão configurados (e os 4 últimos caracteres quando
 * permitido). Trocar um segredo abre um campo de senha; salvar pede a senha
 * do próprio desenvolvedor. Valores vindos da API entram por .value e
 * textContent, nunca por innerHTML.
 */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);

  // Campos editáveis por seção (a ordem é a da tela).
  const SECOES = [
    {
      id: "braincube", titulo: "Braincube", descricao: "API de onde as consultas leem os dados",
      teste: "braincube",
      campos: [
        { chave: "base_url", rotulo: "URL da API", tipo: "url", dica: "ex.: https://api.empresa.mybraincube.com" },
        { chave: "braincube", rotulo: "Nome do braincube", tipo: "text" },
        { chave: "timeout", rotulo: "Tempo limite (s)", tipo: "number", min: 1, max: 600 },
        { chave: "max_retries", rotulo: "Tentativas extras", tipo: "number", min: 0, max: 10 },
        { chave: "backoff_factor", rotulo: "Espera entre tentativas (s)", tipo: "number", min: 0, max: 60, passo: 0.5 },
      ],
    },
    {
      id: "smtp", titulo: "E-mail e Teams", descricao: "por onde saem os alertas e o resumo diário",
      teste: "smtp",
      campos: [
        { chave: "host", rotulo: "Servidor SMTP", tipo: "text", dica: "ex.: smtp.office365.com" },
        { chave: "porta", rotulo: "Porta", tipo: "number", min: 1, max: 65535 },
        { chave: "usuario", rotulo: "Usuário", tipo: "text" },
        { chave: "remetente", rotulo: "Remetente", tipo: "email" },
      ],
    },
    {
      id: "ambiente", titulo: "Ambiente", descricao: "fuso usado nas janelas de data e na agenda",
      campos: [
        { chave: "timezone", rotulo: "Fuso horário", tipo: "text", lista: "fusos", dica: "ex.: America/Sao_Paulo" },
      ],
    },
    {
      id: "identificacao", titulo: "Identificação", descricao: "como a instância se apresenta",
      campos: [
        { chave: "assinatura_email", rotulo: "Assinatura no rodapé dos e-mails", tipo: "text" },
      ],
    },
  ];
  const FUSOS = ["America/Sao_Paulo", "America/Manaus", "America/Fortaleza", "America/Recife",
    "America/Cuiaba", "America/Belem", "America/Porto_Velho", "America/Rio_Branco", "UTC"];

  let visao = null;
  let pendente = null;  // { secao, valores, segredos } aguardando a senha

  function quando(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  }

  function aviso(id, texto, tipo) {
    const el = $(id);
    el.textContent = texto || "";
    el.hidden = !texto;
    el.classList.toggle("erro", tipo === "erro");
    el.classList.toggle("ok", tipo === "ok");
  }

  function criar(tag, classe, texto) {
    const el = document.createElement(tag);
    if (classe) el.className = classe;
    if (texto != null) el.textContent = texto;
    return el;
  }

  /* ── montagem ─────────────────────────────────────────────────── */

  function montarSecao(def) {
    const valores = (visao.parametros || {})[def.id] || {};
    const cartao = criar("section", "cfg-cartao");
    cartao.dataset.secao = def.id;

    const topo = criar("header", "cfg-cartao-topo");
    const titulo = criar("div");
    titulo.append(criar("h2", null, def.titulo), criar("p", "fraco", def.descricao));
    topo.append(titulo);
    cartao.append(topo);

    const grade = criar("div", "cfg-campos");
    def.campos.forEach((c) => {
      const rotulo = criar("label", "cfg-campo");
      rotulo.append(criar("span", null, c.rotulo));
      const input = document.createElement("input");
      input.type = c.tipo;
      input.name = c.chave;
      input.dataset.campo = c.chave;
      input.autocomplete = "off";
      input.spellcheck = false;
      if (c.min != null) input.min = c.min;
      if (c.max != null) input.max = c.max;
      if (c.passo != null) input.step = c.passo;
      if (c.dica) input.placeholder = c.dica;
      if (c.lista) input.setAttribute("list", c.lista);
      input.value = valores[c.chave] == null ? "" : valores[c.chave];
      rotulo.append(input);
      grade.append(rotulo);
    });
    cartao.append(grade);

    const segredos = Object.entries(visao.segredos || {}).filter(([, s]) => s.secao === def.id);
    if (segredos.length) {
      const lista = criar("div", "cfg-segredos");
      segredos.forEach(([nome, s]) => lista.append(montarSegredo(nome, s)));
      cartao.append(lista);
    }

    const rodape = criar("footer", "cfg-cartao-rodape");
    const resultado = criar("span", "cfg-resultado");
    resultado.setAttribute("role", "status");
    if (def.teste) {
      if (def.teste === "braincube") {
        const mb = document.createElement("input");
        mb.className = "cfg-mb";
        mb.placeholder = "memory base (ex.: mb15)";
        mb.dataset.mb = "1";
        mb.setAttribute("aria-label", "memory base para o teste");
        rodape.append(mb);
      }
      const testar = criar("button", "botao-secundario", "Testar conexão");
      testar.type = "button";
      testar.dataset.acao = "testar";
      rodape.append(testar);
    }
    rodape.append(resultado);
    const salvar = criar("button", "botao", "Salvar " + def.titulo);
    salvar.type = "button";
    salvar.dataset.acao = "salvar";
    rodape.append(salvar);
    cartao.append(rodape);
    return cartao;
  }

  function montarSegredo(nome, s) {
    const linha = criar("div", "cfg-segredo");
    linha.dataset.segredo = nome;

    const info = criar("div", "cfg-segredo-info");
    info.append(criar("b", null, s.rotulo));
    let estado;
    if (!s.configurado) estado = criar("span", "selo vazio", "não configurado");
    else if (!s.legivel) estado = criar("span", "selo erro", "não legível: chave mestra diferente; cadastre de novo");
    else {
      estado = criar("span", "selo ok", "configurado" + (s.final ? " · termina em …" + s.final : ""));
    }
    info.append(estado);
    if (s.alterado_em) {
      info.append(criar("span", "fraco", "em " + quando(s.alterado_em) + (s.alterado_por ? " por " + s.alterado_por : "")));
    }
    linha.append(info);

    const edicao = criar("div", "cfg-segredo-edicao");
    const input = document.createElement("input");
    input.type = "password";
    input.autocomplete = "new-password";
    input.placeholder = s.configurado ? "novo valor" : "valor";
    input.dataset.novo = nome;
    input.hidden = true;
    input.setAttribute("aria-label", "novo valor de " + s.rotulo);
    const trocar = criar("button", "botao-secundario", s.configurado ? "Trocar" : "Definir");
    trocar.type = "button";
    trocar.dataset.acao = "trocar";
    edicao.append(input, trocar);
    if (s.configurado) {
      const remover = criar("button", "botao-secundario perigo", "Remover");
      remover.type = "button";
      remover.dataset.acao = "remover";
      edicao.append(remover);
    }
    linha.append(edicao);
    return linha;
  }

  function montarAuditoria() {
    const alvo = $("auditoria");
    alvo.replaceChildren();
    const itens = visao.auditoria || [];
    if (!itens.length) {
      alvo.append(criar("li", "fraco", "nenhuma alteração registrada"));
      return;
    }
    itens.forEach((a) => {
      const partes = [];
      if ((a.campos || []).length) partes.push("campos: " + a.campos.join(", "));
      if ((a.segredos || []).length) partes.push("segredos: " + a.segredos.join(", "));
      const li = criar("li");
      li.append(criar("span", "cfg-quando", quando(a.ts)),
        criar("b", null, a.usuario || "-"),
        criar("span", null, (a.secao === "*" ? "configuração inicial" : a.secao) + (partes.length ? " — " + partes.join("; ") : "")));
      alvo.append(li);
    });
  }

  function montar() {
    const alvo = $("secoes");
    alvo.replaceChildren(...SECOES.map(montarSecao));
    if (!document.getElementById("fusos")) {
      const lista = document.createElement("datalist");
      lista.id = "fusos";
      FUSOS.forEach((f) => { const o = document.createElement("option"); o.value = f; lista.append(o); });
      document.body.append(lista);
    }
    aviso("aviso-chave", visao.chave_mestra === "arquivo local"
      ? "A chave mestra que cifra os segredos está num arquivo local (instancia/chave_mestra.key). " +
        "Em produção, copie o conteúdo para a variável de ambiente ETL_CHAVE_MESTRA e apague o arquivo."
      : "");
    montarAuditoria();
  }

  /* ── coleta e ações ───────────────────────────────────────────── */

  function coletar(cartao) {
    const def = SECOES.find((s) => s.id === cartao.dataset.secao);
    const atuais = (visao.parametros || {})[def.id] || {};
    const valores = {};
    def.campos.forEach((c) => {
      const input = cartao.querySelector('[data-campo="' + c.chave + '"]');
      let v = input.value.trim();
      if (c.tipo === "number") v = v === "" ? null : Number(v);
      if (v !== atuais[c.chave]) valores[c.chave] = v;
    });
    const segredos = {};
    cartao.querySelectorAll("[data-segredo]").forEach((linha) => {
      const nome = linha.dataset.segredo;
      if (linha.dataset.remover === "1") { segredos[nome] = null; return; }
      const input = linha.querySelector("[data-novo]");
      if (!input.hidden && input.value) segredos[nome] = input.value;
    });
    return { secao: def.id, titulo: def.titulo, valores, segredos };
  }

  async function testar(cartao) {
    const dados = coletar(cartao);
    const resultado = cartao.querySelector(".cfg-resultado");
    const botao = cartao.querySelector('[data-acao="testar"]');
    const mb = cartao.querySelector("[data-mb]");
    botao.disabled = true;
    resultado.className = "cfg-resultado";
    resultado.textContent = "testando…";
    try {
      const r = await api.configuracao.testar({
        alvo: dados.secao, valores: dados.valores, segredos: dados.segredos,
        memory_base: mb ? mb.value.trim() : undefined,
      });
      resultado.className = "cfg-resultado " + (r.ok ? "ok" : "erro");
      resultado.textContent = (r.ok ? "✓ " : "✕ ") + r.mensagem + (r.duracao_ms ? " (" + r.duracao_ms + " ms)" : "");
    } catch (erro) {
      resultado.className = "cfg-resultado erro";
      resultado.textContent = "✕ " + erro.message;
    } finally {
      botao.disabled = false;
    }
  }

  function pedirSenha(cartao) {
    const dados = coletar(cartao);
    const campos = Object.keys(dados.valores);
    const segredos = Object.entries(dados.segredos).map(([n, v]) => (visao.segredos[n] || {}).rotulo + (v === null ? " (remover)" : ""));
    if (!campos.length && !segredos.length) {
      const r = cartao.querySelector(".cfg-resultado");
      r.className = "cfg-resultado";
      r.textContent = "nada mudou nesta seção";
      return;
    }
    pendente = dados;
    $("confirmar-resumo").textContent = dados.titulo + ": " +
      [campos.length ? campos.length + " campo(s)" : "", segredos.join(", ")].filter(Boolean).join(" e ") + ".";
    $("confirmar-senha").value = "";
    $("confirmar-erro").hidden = true;
    $("dlg-confirmar").showModal();
    $("confirmar-senha").focus();
  }

  $("form-confirmar").addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (!pendente) return;
    const botao = evento.target.querySelector('button[type="submit"]');
    botao.disabled = true;
    try {
      visao = await api.configuracao.salvar({
        secao: pendente.secao, valores: pendente.valores, segredos: pendente.segredos,
        senha: $("confirmar-senha").value,
      });
      $("dlg-confirmar").close();
      const secao = pendente.secao;
      pendente = null;
      montar();
      const r = document.querySelector('[data-secao="' + secao + '"] .cfg-resultado');
      if (r) { r.className = "cfg-resultado ok"; r.textContent = "✓ salvo; já vale para as próximas execuções"; }
    } catch (erro) {
      const el = $("confirmar-erro");
      el.textContent = erro.message;
      el.hidden = false;
    } finally {
      $("confirmar-senha").value = "";
      botao.disabled = false;
    }
  });

  $("confirmar-cancelar").addEventListener("click", () => {
    pendente = null;
    $("confirmar-senha").value = "";
    $("dlg-confirmar").close();
  });

  $("secoes").addEventListener("click", (evento) => {
    const botao = evento.target.closest("button[data-acao]");
    if (!botao) return;
    const cartao = botao.closest("[data-secao]");
    const acao = botao.dataset.acao;
    if (acao === "testar") testar(cartao);
    else if (acao === "salvar") pedirSenha(cartao);
    else if (acao === "trocar" || acao === "remover") {
      const linha = botao.closest("[data-segredo]");
      const input = linha.querySelector("[data-novo]");
      if (acao === "trocar") {
        delete linha.dataset.remover;
        linha.classList.remove("removendo");
        input.hidden = false;
        input.focus();
      } else {
        const removendo = linha.dataset.remover !== "1";
        linha.dataset.remover = removendo ? "1" : "";
        linha.classList.toggle("removendo", removendo);
        botao.textContent = removendo ? "Desfazer" : "Remover";
        input.hidden = true;
        input.value = "";
      }
    }
  });

  async function iniciar() {
    let sessao;
    try {
      sessao = await api.sessao();
    } catch (_) {
      return;  // 401: api.js já mandou para o login
    }
    if (sessao.papel !== "desenvolvedor") {
      $("restrito").hidden = false;
      return;
    }
    try {
      visao = await api.configuracao.ler();
    } catch (erro) {
      aviso("aviso-geral", "Não foi possível carregar a configuração: " + erro.message, "erro");
      $("conteudo").hidden = false;
      return;
    }
    $("conteudo").hidden = false;
    montar();
  }

  iniciar();
})();

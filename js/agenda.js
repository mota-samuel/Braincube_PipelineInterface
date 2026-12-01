/* Tela de agenda: cria, edita, pausa e exclui jobs do schedule.yaml,
 * além de disparar uma consulta isolada e acompanhar o resultado.
 *
 * Toda validação séria acontece no backend. Aqui só evitamos enviar
 * formulário claramente inválido, para a mensagem de erro vir do lugar
 * que é fonte de verdade.
 */
(() => {
  const DIAS = { mon: "segunda", tue: "terça", wed: "quarta", thu: "quinta", fri: "sexta", sat: "sábado", sun: "domingo" };
  const INTERVALO_POLL_MS = 2000;

  const state = {
    jobs: [],
    consultas: { nomes: [], aviso: null },
    arquivo: "",
    cooldown: 30,
    execucoes: [],
    jobEmEdicao: null,
    jobParaExecutar: null,
    timer: null,
  };

  const el = (id) => document.getElementById(id);

  function esc(valor) {
    return String(valor == null ? "" : valor).replace(/[&<>"]/g, (c) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]
    ));
  }

  function resolverBase() {
    // config.js é a fonte única do endereço da API; "" (mesmo endereço da
    // página) é um valor válido e não pode cair no palpite da porta 8765.
    if (typeof window.ETL_API === "string") return window.ETL_API.trim().replace(/\/+$/, "");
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

  const BASE = resolverBase();
  const API = "/api/v1";

  function mostrarErroGeral(mensagem) {
    const caixa = el("erro-geral");
    if (!mensagem) { caixa.hidden = true; caixa.textContent = ""; return; }
    caixa.hidden = false;
    caixa.textContent = mensagem;
  }

  async function req(metodo, caminho, corpo) {
    const resposta = await fetch(BASE + API + caminho, {
      method: metodo,
      credentials: "include",
      headers: corpo ? { "Content-Type": "application/json" } : undefined,
      body: corpo ? JSON.stringify(corpo) : undefined,
    });

    if (resposta.status === 401) {
      location.href = "login.html";
      throw new Error("sessao expirada");
    }
    if (resposta.status === 204) return null;

    let dados = null;
    try { dados = await resposta.json(); } catch (_) { dados = null; }

    if (!resposta.ok) {
      throw new Error((dados && dados.erro) || ("HTTP " + resposta.status));
    }
    return dados;
  }

  // --- agendamento ------------------------------------------------------

  function decomporSchedule(texto) {
    const t = String(texto || "").trim();
    let m;
    if ((m = t.match(/^daily\s+(\d{1,2}):(\d{2})$/i))) {
      return { tipo: "daily", hora: pad(m[1]) + ":" + m[2] };
    }
    if ((m = t.match(/^weekly\s+([a-z]{3})\s+(\d{1,2}):(\d{2})$/i))) {
      const dia = m[1].toLowerCase();
      return { tipo: "weekly", diaSemana: DIAS[dia] ? dia : "mon", hora: pad(m[2]) + ":" + m[3] };
    }
    if ((m = t.match(/^monthly\s+(\d{1,2})\s+(\d{1,2}):(\d{2})$/i))) {
      return { tipo: "monthly", diaMes: Number(m[1]), hora: pad(m[2]) + ":" + m[3] };
    }
    if ((m = t.match(/^every\s+(\d+)\s+minutes$/i))) {
      return { tipo: "every", intervalo: Number(m[1]) };
    }
    return { tipo: "daily", hora: "08:00", desconhecido: t };
  }

  function pad(valor) {
    return String(valor).padStart(2, "0");
  }

  function rotuloSchedule(texto) {
    const d = decomporSchedule(texto);
    if (d.desconhecido) return d.desconhecido;
    if (d.tipo === "daily") return "diário às " + d.hora;
    if (d.tipo === "weekly") return "toda " + DIAS[d.diaSemana] + " às " + d.hora;
    if (d.tipo === "monthly") return "dia " + d.diaMes + " de cada mês às " + d.hora;
    return "a cada " + d.intervalo + " min";
  }

  function montarSchedule() {
    const tipo = el("f-tipo").value;

    if (tipo === "every") {
      const minutos = Number(el("f-intervalo").value);
      if (!Number.isInteger(minutos) || minutos < 1) {
        throw new Error("intervalo precisa ser um número inteiro de minutos maior ou igual a 1");
      }
      return "every " + minutos + " minutes";
    }

    const hora = el("f-hora").value;
    if (!/^\d{2}:\d{2}$/.test(hora)) throw new Error("informe um horário válido");

    if (tipo === "daily") return "daily " + hora;
    if (tipo === "weekly") return "weekly " + el("f-dia-semana").value + " " + hora;

    const dia = Number(el("f-dia-mes").value);
    if (!Number.isInteger(dia) || dia < 1 || dia > 31) {
      throw new Error("dia do mês precisa estar entre 1 e 31");
    }
    return "monthly " + dia + " " + hora;
  }

  // --- carregar e renderizar --------------------------------------------

  async function carregar() {
    try {
      const dados = await req("GET", "/jobs");
      state.jobs = dados.jobs || [];
      state.consultas = dados.consultas || { nomes: [], aviso: null };
      state.arquivo = dados.arquivo || "";
      state.cooldown = dados.retry_cooldown_minutes;

      el("agenda-arquivo").textContent = state.arquivo
        ? "arquivo: " + state.arquivo
        : "arquivo do schedule não informado";

      renderAviso();
      renderJobs();
      mostrarErroGeral("");
    } catch (erro) {
      mostrarErroGeral("Não foi possível carregar a agenda: " + erro.message);
    }
  }

  function renderAviso() {
    const caixa = el("aviso");
    const aviso = state.consultas.aviso;
    if (!aviso) { caixa.hidden = true; caixa.textContent = ""; return; }
    caixa.hidden = false;
    caixa.textContent =
      "Lista de consultas indisponível — " + aviso +
      ". A validação de nomes está suspensa: o backend aceita qualquer nome digitado.";
  }

  function renderJobs() {
    const corpo = el("corpo-jobs");
    el("vazio").hidden = state.jobs.length > 0;

    corpo.innerHTML = state.jobs.map((job, indice) => {
      const ativo = job.enabled !== false;
      const consultas = (job.queries || []).map((q) => '<span class="chip">' + esc(q) + "</span>").join("");
      return (
        '<tr class="' + (ativo ? "" : "linha-parada") + '" data-indice="' + indice + '">' +
          '<td data-rotulo="Job"><span class="nome-job">' + esc(job.name) + "</span></td>" +
          '<td data-rotulo="Agendamento">' + esc(rotuloSchedule(job.schedule)) +
            ' <span class="fraco">(' + esc(job.schedule) + ")</span></td>" +
          '<td data-rotulo="Consultas"><div class="chips">' + (consultas || '<span class="fraco">nenhuma</span>') + "</div></td>" +
          '<td data-rotulo="Situação"><span class="selo ' + (ativo ? "ativo" : "pausado") + '">' +
            (ativo ? "ativo" : "pausado") + "</span></td>" +
          '<td data-rotulo="Ações"><div class="linha-acoes">' +
            '<button type="button" data-acao="editar">editar</button>' +
            '<button type="button" data-acao="pausar">' + (ativo ? "pausar" : "ativar") + "</button>" +
            '<button type="button" data-acao="executar">rodar</button>' +
            '<button type="button" data-acao="excluir" class="perigo">excluir</button>' +
          "</div></td>" +
        "</tr>"
      );
    }).join("");
  }

  function renderExecucoes() {
    const corpo = el("corpo-exec");
    el("exec-vazio").hidden = state.execucoes.length > 0;

    corpo.innerHTML = state.execucoes.map((r) => {
      const inicio = String(r.inicio || "").replace("T", " ").slice(0, 19);
      const duracao = r.duracao_s == null ? "—" : r.duracao_s + "s";
      const linhas = r.linhas == null ? "—" : String(r.linhas);
      return (
        "<tr>" +
          '<td data-rotulo="Início">' + esc(inicio) + "</td>" +
          '<td data-rotulo="Job">' + esc(r.job) + "</td>" +
          '<td data-rotulo="Consulta">' + esc(r.consulta) + "</td>" +
          '<td data-rotulo="Status"><span class="selo ' + esc(r.status) + '">' + esc(r.status) + "</span></td>" +
          '<td data-rotulo="Duração">' + esc(duracao) + "</td>" +
          '<td data-rotulo="Linhas">' + esc(linhas) + "</td>" +
          '<td data-rotulo="Detalhe">' + (r.erro ? esc(r.erro) : '<span class="fraco">—</span>') + "</td>" +
        "</tr>"
      );
    }).join("");
  }

  async function carregarExecucoes() {
    try {
      const dados = await req("GET", "/execucoes");
      state.execucoes = dados.execucoes || [];
      renderExecucoes();
      agendarPolling();
    } catch (_) {
      // silencioso: a lista é informativa e não deve poluir a tela
    }
  }

  function agendarPolling() {
    const emAndamento = state.execucoes.some((r) => r.status === "executando");
    if (emAndamento && !state.timer) {
      state.timer = setInterval(carregarExecucoes, INTERVALO_POLL_MS);
    } else if (!emAndamento && state.timer) {
      clearInterval(state.timer);
      state.timer = null;
    }
  }

  // --- formulário -------------------------------------------------------

  function atualizarCamposFrequencia() {
    const tipo = el("f-tipo").value;
    el("f-hora").hidden = tipo === "every";
    el("f-dia-semana").hidden = tipo !== "weekly";
    el("f-dia-mes").hidden = tipo !== "monthly";
    el("f-intervalo").hidden = tipo !== "every";

    try {
      el("f-preview").textContent = "Vai gravar: " + montarSchedule();
    } catch (erro) {
      el("f-preview").textContent = erro.message;
    }
  }

  function renderConsultas(selecionadas) {
    const alvo = el("f-consultas");
    const nomes = [...(state.consultas.nomes || [])];
    selecionadas.forEach((nome) => { if (!nomes.includes(nome)) nomes.push(nome); });

    if (!nomes.length) {
      alvo.innerHTML = '<p class="fraco">Nenhuma consulta encontrada na pasta configurada. Digite os nomes no campo abaixo.</p>';
      return;
    }

    alvo.innerHTML = nomes.map((nome) => (
      '<label class="opcao"><input type="checkbox" value="' + esc(nome) + '"' +
      (selecionadas.includes(nome) ? " checked" : "") +
      "><span>" + esc(nome) + "</span></label>"
    )).join("");
  }

  function consultasSelecionadas() {
    return Array.from(el("f-consultas").querySelectorAll("input[type=checkbox]:checked"))
      .map((i) => i.value);
  }

  function abrirFormulario(job) {
    state.jobEmEdicao = job || null;
    el("dlg-erro").hidden = true;

    const editando = Boolean(job);
    el("dlg-titulo").textContent = editando ? "Editar job" : "Novo job";
    el("f-nome").value = editando ? job.name : "";
    el("f-nome").disabled = editando;
    el("f-ativo").checked = editando ? job.enabled !== false : true;

    const d = decomporSchedule(editando ? job.schedule : "daily 08:00");
    el("f-tipo").value = d.tipo;
    el("f-hora").value = d.hora || "08:00";
    el("f-dia-semana").value = d.diaSemana || "mon";
    el("f-dia-mes").value = d.diaMes || 1;
    el("f-intervalo").value = d.intervalo || 60;

    renderConsultas(editando ? (job.queries || []) : []);
    atualizarCamposFrequencia();

    if (d.desconhecido) {
      mostrarErroDialogo(
        'O agendamento atual ("' + d.desconhecido + '") não segue o formato conhecido. ' +
        "Ao salvar, ele será substituído pelo que estiver no formulário."
      );
    }

    el("dlg-job").showModal();
    if (!editando) el("f-nome").focus();
  }

  function mostrarErroDialogo(mensagem) {
    const caixa = el("dlg-erro");
    caixa.hidden = false;
    caixa.textContent = mensagem;
  }

  async function salvar(evento) {
    evento.preventDefault();
    el("dlg-erro").hidden = true;

    let payload;
    try {
      const nome = el("f-nome").value.trim();
      if (!nome) throw new Error("informe o nome do job");
      if (nome.includes("/")) throw new Error("o nome não pode conter '/'");

      const queries = consultasSelecionadas();
      if (!queries.length) throw new Error("selecione ao menos uma consulta");

      payload = {
        name: nome,
        schedule: montarSchedule(),
        queries,
        enabled: el("f-ativo").checked,
      };
    } catch (erro) {
      mostrarErroDialogo(erro.message);
      return;
    }

    const botao = el("btn-salvar");
    botao.disabled = true;

    try {
      if (state.jobEmEdicao) {
        await req("PUT", "/jobs/" + encodeURIComponent(state.jobEmEdicao.name), {
          schedule: payload.schedule,
          queries: payload.queries,
          enabled: payload.enabled,
        });
      } else {
        await req("POST", "/jobs", payload);
      }
      el("dlg-job").close();
      await carregar();
    } catch (erro) {
      mostrarErroDialogo(erro.message);
    } finally {
      botao.disabled = false;
    }
  }

  // --- ações da tabela --------------------------------------------------

  async function alternarAtivo(job) {
    try {
      await req("PUT", "/jobs/" + encodeURIComponent(job.name), { enabled: job.enabled === false });
      await carregar();
    } catch (erro) {
      mostrarErroGeral("Não foi possível alterar o job " + job.name + ": " + erro.message);
    }
  }

  async function excluir(job) {
    const confirmado = window.confirm(
      "Excluir o job \"" + job.name + "\"?\n\n" +
      "O agendamento sai do schedule.yaml. O histórico já registrado é mantido."
    );
    if (!confirmado) return;

    try {
      await req("DELETE", "/jobs/" + encodeURIComponent(job.name));
      await carregar();
    } catch (erro) {
      mostrarErroGeral("Não foi possível excluir " + job.name + ": " + erro.message);
    }
  }

  function abrirExecucao(job) {
    state.jobParaExecutar = job;
    el("exec-erro").hidden = true;
    el("exec-alvo").textContent = job.name + " · " + rotuloSchedule(job.schedule);

    const select = el("e-consulta");
    select.innerHTML = (job.queries || [])
      .map((q) => '<option value="' + esc(q) + '">' + esc(q) + "</option>")
      .join("");

    el("btn-exec-rodar").disabled = job.enabled === false || !select.options.length;
    if (job.enabled === false) {
      mostrarErroExecucao("Este job está pausado. Ative-o antes de rodar uma consulta.");
    }

    el("dlg-executar").showModal();
  }

  function mostrarErroExecucao(mensagem) {
    const caixa = el("exec-erro");
    caixa.hidden = false;
    caixa.textContent = mensagem;
  }

  async function executar(evento) {
    evento.preventDefault();
    el("exec-erro").hidden = true;

    const job = state.jobParaExecutar;
    const consulta = el("e-consulta").value;
    if (!job || !consulta) return;

    const botao = el("btn-exec-rodar");
    botao.disabled = true;

    try {
      await req("POST", "/jobs/" + encodeURIComponent(job.name) + "/execucoes", { consulta });
      el("dlg-executar").close();
      await carregarExecucoes();
    } catch (erro) {
      mostrarErroExecucao(erro.message);
    } finally {
      botao.disabled = false;
    }
  }

  // --- eventos ----------------------------------------------------------

  function ligarEventos() {
    el("btn-atualizar").addEventListener("click", () => { carregar(); carregarExecucoes(); });
    el("btn-novo").addEventListener("click", () => abrirFormulario(null));
    el("btn-cancelar").addEventListener("click", () => el("dlg-job").close());
    el("btn-exec-cancelar").addEventListener("click", () => el("dlg-executar").close());
    el("form-job").addEventListener("submit", salvar);
    el("form-executar").addEventListener("submit", executar);

    ["f-tipo", "f-hora", "f-dia-semana", "f-dia-mes", "f-intervalo"]
      .forEach((id) => el(id).addEventListener("input", atualizarCamposFrequencia));

    el("btn-add-consulta").addEventListener("click", () => {
      const campo = el("f-consulta-manual");
      const nome = campo.value.trim();
      if (!nome) return;
      const selecionadas = consultasSelecionadas();
      if (!selecionadas.includes(nome)) selecionadas.push(nome);
      renderConsultas(selecionadas);
      campo.value = "";
    });

    el("f-consulta-manual").addEventListener("keydown", (evento) => {
      if (evento.key === "Enter") {
        evento.preventDefault();
        el("btn-add-consulta").click();
      }
    });

    el("corpo-jobs").addEventListener("click", (evento) => {
      const botao = evento.target.closest("button[data-acao]");
      if (!botao) return;

      const linha = botao.closest("tr");
      const job = state.jobs[Number(linha.dataset.indice)];
      if (!job) return;

      const acao = botao.dataset.acao;
      if (acao === "editar") abrirFormulario(job);
      else if (acao === "pausar") alternarAtivo(job);
      else if (acao === "executar") abrirExecucao(job);
      else if (acao === "excluir") excluir(job);
    });
  }

  function iniciar() {
    ligarEventos();
    carregar();
    carregarExecucoes();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", iniciar);
  } else {
    iniciar();
  }
})();
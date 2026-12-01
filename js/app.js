/* Painel: indicadores do dia, execução ao vivo, gráficos, jobs e eventos.
 *
 * Os gráficos vêm de js/graficos.js (SVG gerado por funções puras). Aqui
 * ficam a busca dos dados, o filtro de dia (que vale para tudo abaixo dele),
 * o tooltip e a atualização periódica. */
(function () {
  "use strict";

  const G = window.Graficos;
  const $ = (id) => document.getElementById(id);

  /* ── utilidades ──────────────────────────────────────────────── */

  const esc = (v) => String(v == null ? "" : v)
    .replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const num = (v) => (v == null ? "–" : Number(v).toLocaleString("pt-BR"));
  const pct = (v) => (Math.round((Number(v) || 0) * 10) / 10).toLocaleString("pt-BR") + "%";
  const dataBr = (iso) => (iso ? iso.split("-").reverse().join("/") : "");
  const compacto = (v) => {
    const n = Number(v) || 0;
    if (n >= 1e6) return (n / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mi";
    if (n >= 1e4) return (n / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mil";
    return n.toLocaleString("pt-BR");
  };
  const ICONE = { ok: "✓", falha: "✕", erro: "✕", executando: "●", nunca: "–" };
  const ROTULO = { ok: "OK", falha: "Falha", erro: "Falha", executando: "Executando", nunca: "Nunca executou" };
  const status = (s) => '<span class="status ' + esc(s) + '"><span class="ico" aria-hidden="true">' +
    esc(ICONE[s] || "•") + "</span>" + esc(ROTULO[s] || s || "-") + "</span>";

  /* ── estado local ────────────────────────────────────────────── */

  const estado = {
    dia: "",
    nivel: "",
    busca: "",
    filtroStatus: "",
    datas: [],
    serie: null,
    historico: null,
    duracoes: null,
    eventos: null,
    ultimoEstadoJson: "",
  };

  /* ── tooltip (mouse e teclado) ───────────────────────────────── */

  const tooltip = $("tooltip");

  function mostrarTooltip(alvo, x, y) {
    const linhas = (alvo.getAttribute("data-tip") || "").split("\n");
    tooltip.replaceChildren();
    const titulo = document.createElement("div");
    titulo.className = "tt-titulo";
    titulo.textContent = linhas[0];
    tooltip.appendChild(titulo);
    linhas.slice(1).forEach((linha) => {
      const [rotulo, valor] = linha.split("|");
      const div = document.createElement("div");
      div.className = "tt-linha";
      const s = document.createElement("span");
      s.textContent = rotulo;
      const b = document.createElement("b");
      b.textContent = valor == null ? "" : valor;
      div.append(s, b);
      tooltip.appendChild(div);
    });
    tooltip.hidden = false;
    posicionar(x, y);
  }

  function posicionar(x, y) {
    const r = tooltip.getBoundingClientRect();
    let left = x + 14, top = y + 14;
    if (left + r.width > window.innerWidth - 8) left = x - r.width - 14;
    if (top + r.height > window.innerHeight - 8) top = y - r.height - 14;
    tooltip.style.left = Math.max(8, left) + "px";
    tooltip.style.top = Math.max(8, top) + "px";
  }

  document.addEventListener("pointermove", (e) => {
    const alvo = e.target.closest && e.target.closest("[data-tip]");
    if (!alvo) { tooltip.hidden = true; return; }
    mostrarTooltip(alvo, e.clientX, e.clientY);
  });
  document.addEventListener("focusin", (e) => {
    const alvo = e.target.closest && e.target.closest("[data-tip]");
    if (!alvo) return;
    const r = alvo.getBoundingClientRect();
    mostrarTooltip(alvo, r.left + r.width / 2, r.top);
  });
  document.addEventListener("focusout", () => { tooltip.hidden = true; });
  window.addEventListener("scroll", () => { tooltip.hidden = true; }, { passive: true });

  /* ── conexão ─────────────────────────────────────────────────── */

  function conexao(online) {
    const el = $("status-conexao");
    el.dataset.estado = online ? "online" : "offline";
    el.textContent = online ? "Scheduler ativo" : "Sem resposta do scheduler";
  }

  /* ── execução ao vivo + jobs ─────────────────────────────────── */

  // "dd/mm HH:MM" do back → Date, para achar o próximo job.
  function dataProxima(texto, agora = new Date()) {
    const m = /^(\d{2})\/(\d{2}) (\d{2}):(\d{2})$/.exec(texto || "");
    if (!m) return null;
    const d = new Date(agora.getFullYear(), Number(m[2]) - 1, Number(m[1]), Number(m[3]), Number(m[4]));
    if (d - agora < -180 * 86400000) d.setFullYear(d.getFullYear() + 1);
    return d;
  }

  function pintarVivo(dados) {
    const resumo = dados.resumo || {};
    const jobs = dados.jobs || [];
    const consultas = dados.consultas || [];
    const cartao = $("vivo");
    const ativo = Boolean(resumo.ativo);
    cartao.classList.toggle("ativo", ativo);
    cartao.classList.toggle("ocioso", !ativo);

    if (ativo) {
      $("vivo-titulo").textContent = "Executando " + resumo.concluidas + " de " + resumo.total + " consultas";
      $("vivo-detalhe").textContent = resumo.decorrido + (resumo.falhas ? " · " + resumo.falhas + " com erro" : "");
    } else {
      const proximo = jobs
        .map((j) => ({ j, quando: dataProxima(j.proxima) }))
        .filter((x) => x.quando)
        .sort((a, b) => a.quando - b.quando)[0];
      $("vivo-titulo").textContent = "Nenhuma execução em andamento";
      $("vivo-detalhe").textContent = proximo
        ? "Próximo: " + proximo.j.nome + " " + proximo.j.faltam + " (" + proximo.j.proxima + ")"
        : (jobs.length ? "" : "Nenhum job habilitado na agenda");
    }

    $("vivo-barra").hidden = !ativo && !resumo.total;
    $("progresso").style.width = (resumo.percentual || 0) + "%";

    $("consultas").innerHTML = consultas.map((c) => {
      const extra = [c.duracao, c.linhas != null ? num(c.linhas) + " lin." : ""].filter(Boolean).join(" · ");
      return '<span class="chip ' + esc(c.estado) + '" title="' + esc(c.erro || c.estado) + '">' +
        esc(c.consulta) + (extra ? ' <span class="meta">' + esc(extra) + "</span>" : "") + "</span>";
    }).join("");
  }

  function pintarJobs(jobs) {
    const corpo = $("jobs");
    if (!jobs.length) {
      corpo.innerHTML = '<tr class="vazio-linha"><td colspan="6">Nenhum job habilitado na agenda.</td></tr>';
      $("jobs-resumo").textContent = "";
      return;
    }
    corpo.innerHTML = jobs.map((j) => {
      const consultas = j.consultas || [];
      return "<tr>" +
        '<td><div class="job-nome">' + esc(j.nome) + "</div>" +
        (j.erro && j.situacao === "falha" ? '<div class="job-erro" title="' + esc(j.erro) + '">' + esc(j.erro) + "</div>" : "") +
        "</td>" +
        "<td>" + status(j.situacao) + "</td>" +
        '<td class="hora">' + esc(j.ultimo || "-") + "</td>" +
        '<td class="num">' + esc(j.duracao || "-") + "</td>" +
        '<td class="proxima"><b>' + esc(j.proxima || "-") + "</b><span>" + esc(j.faltam || "") + "</span></td>" +
        '<td class="num" title="' + esc(consultas.join(", ")) + '">' + consultas.length + "</td>" +
        "</tr>";
    }).join("");

    const contar = (s) => jobs.filter((j) => j.situacao === s).length;
    const partes = [["ok", "OK"], ["falha", "com falha"], ["executando", "executando"], ["nunca", "nunca executou"]]
      .map(([s, r]) => [contar(s), r]).filter(([n]) => n).map(([n, r]) => n + " " + r);
    $("jobs-resumo").textContent = jobs.length + " jobs · " + partes.join(" · ");
  }

  function pintarEstado(dados) {
    $("agora").textContent = dados.agora ? "Atualizado em " + dados.agora : "";
    const json = JSON.stringify([dados.resumo, dados.consultas, dados.jobs]);
    if (json === estado.ultimoEstadoJson) return;  // nada mudou: não redesenha
    estado.ultimoEstadoJson = json;
    pintarVivo(dados);
    pintarJobs(dados.jobs || []);
  }

  /* ── indicadores ─────────────────────────────────────────────── */

  function pintarIndicadores() {
    const h = estado.historico || {};
    const registros = h.registros || [];
    const total = Number(h.total) || 0;
    const ok = Number(h.ok) || 0;
    const falhas = Number(h.falhas) || 0;
    const dias = (estado.serie && estado.serie.dias) || [];
    const i = dias.findIndex((d) => d.data === h.data);

    $("kpi-total").textContent = num(total);
    const anterior = i > 0 ? dias[i - 1] : null;
    if (anterior) {
      const delta = total - (anterior.total || 0);
      const sinal = delta > 0 ? "+" : "";
      $("kpi-total-nota").textContent = sinal + num(delta) + " vs " + dataBr(anterior.data).slice(0, 5);
    } else {
      $("kpi-total-nota").textContent = h.data ? "em " + dataBr(h.data) : "";
    }
    $("kpi-total-spark").innerHTML = G.sparkline(dias.map((d) => d.total), {
      destaque: i, largura: Math.max(80, $("kpi-total-spark").clientWidth || 120),
    });

    $("kpi-taxa").textContent = total ? pct(h.pct_ok) : "–";
    $("kpi-taxa-nota").textContent = total ? num(ok) + " de " + num(total) + " sem erro" : "sem execuções no dia";
    $("kpi-taxa-barra").innerHTML = G.segmentada([
      { nome: "OK", valor: ok, cor: "var(--graf-ok)" },
      { nome: "Falhas", valor: falhas, cor: "var(--graf-falha)" },
    ]);

    $("kpi-falha").textContent = num(falhas);
    $("kpi-falha").closest(".indicador").classList.toggle("alerta", falhas > 0);
    const ultimaFalha = registros.filter((r) => r.status !== "ok").sort((a, b) => (b.hora || "").localeCompare(a.hora || ""))[0];
    $("kpi-falha-nota").textContent = ultimaFalha
      ? "Última: " + ultimaFalha.job + " às " + (ultimaFalha.hora || "").slice(0, 5)
      : (total ? "Nenhuma falha no dia" : "");
    $("kpi-falha-nota").title = ultimaFalha && ultimaFalha.erro ? ultimaFalha.erro : "";

    const comDuracao = registros.filter((r) => r.duracao != null);
    if (comDuracao.length) {
      const media = comDuracao.reduce((s, r) => s + Number(r.duracao), 0) / comDuracao.length;
      const maior = comDuracao.reduce((a, b) => (Number(b.duracao) > Number(a.duracao) ? b : a));
      $("kpi-duracao").textContent = G.duracao(media);
      $("kpi-duracao-nota").textContent = "Maior: " + G.duracao(maior.duracao) + " (" + maior.job + ")";
    } else {
      $("kpi-duracao").textContent = "–";
      $("kpi-duracao-nota").textContent = "";
    }

    const comLinhas = registros.filter((r) => r.linhas != null);
    $("kpi-linhas").textContent = comLinhas.length ? compacto(comLinhas.reduce((s, r) => s + Number(r.linhas), 0)) : "–";
    $("kpi-linhas-nota").textContent = comLinhas.length ? "em " + comLinhas.length + " execuções" : "";
  }

  /* ── gráficos ────────────────────────────────────────────────── */

  const largura = (id) => Math.max(260, Math.floor($(id).clientWidth));

  // Só troca o SVG quando ele muda: a atualização periódica redesenhava
  // tudo e tirava o foco do teclado (e o tooltip) da marca selecionada.
  function pintarSe(id, html) {
    const alvo = $(id);
    if (alvo.dataset.html === html) return;
    alvo.dataset.html = html;
    alvo.innerHTML = html;
  }

  function pintarSerie() {
    if (!estado.serie) return;
    pintarSe("graf-serie", G.colunasPorDia(estado.serie.dias, {
      largura: largura("graf-serie"), selecionado: estado.dia || (estado.historico && estado.historico.data),
    }));
  }

  function pintarLinhaDoTempo() {
    if (!estado.historico) return;
    $("sub-linha").textContent = "Execuções de " + dataBr(estado.historico.data) + " por job";
    pintarSe("graf-linha", G.linhaDoTempo(estado.historico.registros, { largura: largura("graf-linha") }));
  }

  function pintarDuracao() {
    if (!estado.duracoes) return;
    const d = estado.duracoes;
    $("sub-duracao").textContent = (d.data ? "Média de " + dataBr(d.data) : "Média de todo o histórico") +
      "; traço do mínimo ao máximo";
    pintarSe("graf-duracao", G.duracaoPorJob(d.jobs, { largura: largura("graf-duracao") }));
  }

  function pintarGraficos() {
    pintarIndicadores();
    pintarSerie();
    pintarLinhaDoTempo();
    pintarDuracao();
  }

  // Clique numa coluna escolhe o dia (se houver registro dele).
  $("graf-serie").addEventListener("click", (e) => {
    const coluna = e.target.closest("[data-dia]");
    if (coluna) escolherDia(coluna.dataset.dia);
  });
  $("graf-serie").addEventListener("keydown", (e) => {
    const coluna = e.target.closest("[data-dia]");
    if (coluna && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      escolherDia(coluna.dataset.dia);
    }
  });

  let redimensionar = null;
  new ResizeObserver(() => {
    clearTimeout(redimensionar);
    redimensionar = setTimeout(pintarGraficos, 120);
  }).observe($("graf-serie"));

  /* ── execuções do dia ────────────────────────────────────────── */

  function pintarExecucoes() {
    const h = estado.historico || {};
    const filtro = estado.filtroStatus;
    const linhas = (h.registros || [])
      .filter((r) => !filtro || (filtro === "ok" ? r.status === "ok" : r.status !== "ok"))
      .sort((a, b) => (b.hora || "").localeCompare(a.hora || ""));
    $("sub-execucoes").textContent = h.data
      ? dataBr(h.data) + " · " + (h.registros || []).length + " execuções, mais recentes primeiro" : "";
    $("execucoes").innerHTML = linhas.length
      ? linhas.map((r) => {
          const s = r.status === "ok" ? "ok" : "falha";
          return '<tr title="' + esc(r.erro || "") + '">' +
            '<td class="hora">' + esc(r.hora || "-") + "</td>" +
            '<td class="job-nome">' + esc(r.job || "-") + "</td>" +
            "<td>" + status(s) + "</td>" +
            '<td class="num">' + esc(G.duracao(r.duracao)) + "</td>" +
            '<td class="num">' + (r.linhas == null ? "–" : num(r.linhas)) + "</td>" +
            "</tr>";
        }).join("")
      : '<tr class="vazio-linha"><td colspan="5">Nenhuma execução ' +
        (filtro ? "com esse status " : "") + "neste dia.</td></tr>";
  }

  document.querySelectorAll(".segmento button").forEach((botao) => {
    botao.addEventListener("click", () => {
      estado.filtroStatus = botao.dataset.status;
      document.querySelectorAll(".segmento button").forEach((b) =>
        b.setAttribute("aria-pressed", String(b === botao)));
      pintarExecucoes();
    });
  });

  /* ── eventos ─────────────────────────────────────────────────── */

  let niveisCarregados = false;

  function pintarEventos() {
    const dados = estado.eventos;
    if (!dados) return;
    if (!niveisCarregados && Array.isArray(dados.niveis)) {
      $("filtro-nivel").insertAdjacentHTML("beforeend",
        dados.niveis.map((n) => '<option value="' + esc(n) + '">' + esc(n) + "</option>").join(""));
      niveisCarregados = true;
    }
    const termo = estado.busca.trim().toLowerCase();
    const lista = (dados.eventos || []).filter((e) => !termo ||
      ((e.mensagem || "") + " " + (e.consulta || "") + " " + (e.job || "")).toLowerCase().includes(termo));

    $("sub-eventos").textContent = "Log de " + (dataBr(dados.data) || "hoje") + " · " + num(dados.total) + " eventos";
    const aviso = dados.truncado
      ? '<div class="aviso-eventos">Mostrando os ' + dados.eventos.length + " mais recentes de " + num(dados.total) + ".</div>" : "";
    $("eventos").innerHTML = lista.length
      ? aviso + lista.map((e) => {
          const classe = e.nivel === "ERROR" || e.nivel === "CRITICAL" ? "e" : (e.nivel === "WARNING" ? "w" : "");
          return '<div class="evento ' + classe + '"><span class="h">' + esc(e.hora) + "</span>" +
            '<span class="n">' + esc(e.nivel) + "</span>" +
            '<span class="m">' + (e.consulta ? '<span class="c">' + esc(e.consulta) + "</span> " : "") +
            esc(e.mensagem) + "</span></div>";
        }).join("")
      : '<div class="aviso-eventos">Nenhum evento para este filtro.</div>';
  }

  $("filtro-nivel").addEventListener("change", (e) => { estado.nivel = e.target.value; carregarEventos(); });
  $("busca-evento").addEventListener("input", (e) => { estado.busca = e.target.value; pintarEventos(); });

  /* ── filtro de dia ───────────────────────────────────────────── */

  function preencherDatas(datas) {
    if (!Array.isArray(datas) || !datas.length) return;
    if (datas.join() === estado.datas.join()) return;
    estado.datas = datas;
    const sel = $("filtro-data");
    sel.innerHTML = datas.map((d) => '<option value="' + esc(d) + '">' + esc(dataBr(d)) + "</option>").join("");
    sel.value = estado.dia && datas.includes(estado.dia) ? estado.dia : datas[0];
  }

  function escolherDia(dia) {
    if (!dia || dia === estado.dia) return;
    estado.dia = dia;
    const sel = $("filtro-data");
    if (![...sel.options].some((o) => o.value === dia)) {
      sel.insertAdjacentHTML("beforeend", '<option value="' + esc(dia) + '">' + esc(dataBr(dia)) + "</option>");
    }
    sel.value = dia;
    ["graf-linha", "graf-duracao"].forEach((id) => $(id).classList.add("recarregando"));
    carregarDia();
  }

  $("filtro-data").addEventListener("change", (e) => escolherDia(e.target.value));

  /* ── carregamentos ───────────────────────────────────────────── */

  const avisar = (onde) => (erro) => { if (erro.status !== 401) console.warn(onde + ":", erro.message); };

  async function carregarEstado() {
    try {
      pintarEstado(await api.estado());
      conexao(true);
    } catch (erro) {
      if (erro.status === 401) return;  // api.js já redirecionou
      conexao(false);
    }
  }

  async function carregarHistorico() {
    try {
      const dados = await api.historico(estado.dia);
      preencherDatas(dados.datas);
      if (!estado.dia && dados.data) estado.dia = dados.data;
      estado.historico = dados;
      pintarIndicadores();
      pintarLinhaDoTempo();
      pintarExecucoes();
      pintarSerie();
    } catch (erro) { avisar("historico")(erro); }
    $("graf-linha").classList.remove("recarregando");
  }

  async function carregarSerie() {
    try {
      estado.serie = await api.serie();
      pintarSerie();
      pintarIndicadores();
    } catch (erro) { avisar("serie")(erro); }
  }

  async function carregarDuracoes() {
    try {
      estado.duracoes = await api.duracoes(estado.dia);
      pintarDuracao();
    } catch (erro) { avisar("duracoes")(erro); }
    $("graf-duracao").classList.remove("recarregando");
  }

  async function carregarEventos() {
    try {
      estado.eventos = await api.eventos(estado.dia, estado.nivel);
      pintarEventos();
    } catch (erro) { avisar("eventos")(erro); }
  }

  const carregarDia = () => Promise.all([carregarHistorico(), carregarDuracoes(), carregarEventos()]);

  async function iniciarLogos() {
    const empresa = $("logo-empresa");
    const grupo = $("logo-grupo");
    [empresa, grupo].forEach((img) => {
      img.addEventListener("load", () => { img.hidden = false; }, { once: true });
      img.addEventListener("error", () => { img.hidden = true; }, { once: true });
    });
    empresa.src = api.logoEmpresa();
    grupo.src = api.logoGrupo();
  }

  async function iniciar() {
    try {
      await api.sessao();
    } catch (_) {
      return;  // 401: api.js já mandou para o login
    }
    iniciarLogos();
    window.ReinicioServico.ligar($("btn-reiniciar"));
    await carregarEstado();
    await carregarHistorico();
    await Promise.all([carregarSerie(), carregarDuracoes(), carregarEventos()]);

    setInterval(carregarEstado, 2000);
    setInterval(carregarDia, 10000);
    setInterval(carregarSerie, 60000);
  }

  window.Painel = { dataProxima };
  iniciar();
})();

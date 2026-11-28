/* ── utilidades ────────────────────────────────────────────────── */

const esc = (valor) => String(valor === null || valor === undefined ? "" : valor)
  .replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const num = (valor) => (valor === null || valor === undefined
  ? "-"
  : Number(valor).toLocaleString("pt-BR"));

const fmtPct = (valor) => {
  const n = Number(valor) || 0;
  return (Number.isInteger(n) ? n : n.toFixed(1)).toString().replace(".", ",") + "%";
};

function dur(segundos) {
  if (segundos === null || segundos === undefined) return "-";
  const s = Number(segundos);
  if (Number.isNaN(s)) return "-";
  if (s < 60) return s.toFixed(1).replace(".", ",") + "s";
  const minutos = Math.floor(s / 60);
  const resto = Math.round(s % 60);
  if (minutos < 60) return minutos + "min " + resto + "s";
  return Math.floor(minutos / 60) + "h " + (minutos % 60) + "min";
}

const dataBr = (iso) => (iso ? iso.split("-").reverse().join("/") : "");

/* ── estado local ──────────────────────────────────────────────── */

let dataAtual = "";
let nivelAtual = "";
let niveisCarregados = false;

/* ── sessão ────────────────────────────────────────────────────── */

async function iniciarSessao() {
  const sessao = await api.sessao();
  document.getElementById("nome-usuario").textContent = sessao.usuario || "";

  const empresa = document.getElementById("logo-empresa");
  const grupo = document.getElementById("logo-grupo");
  empresa.src = api.logoEmpresa();
  grupo.src = api.logoGrupo();
  empresa.hidden = false;
  grupo.hidden = false;
  [empresa, grupo].forEach((img) => {
    img.addEventListener("error", () => { img.hidden = true; }, { once: true });
  });
}

document.getElementById("sair").addEventListener("click", async () => {
  try { await api.sair(); } catch (_) { /* sessão já expirada */ }
  location.href = "login.html";
});

/* ── filtros ───────────────────────────────────────────────────── */

function preencherDatas(datas) {
  const sel = document.getElementById("filtro-data");
  if (!Array.isArray(datas) || !datas.length) return;

  const anterior = sel.value || dataAtual;
  sel.innerHTML = datas
    .map((d) => '<option value="' + esc(d) + '">' + esc(dataBr(d)) + "</option>")
    .join("");

  const alvo = anterior && datas.includes(anterior) ? anterior : datas[0];
  sel.value = alvo;
  dataAtual = alvo;
}

function preencherNiveis(niveis) {
  if (niveisCarregados || !Array.isArray(niveis)) return;
  const sel = document.getElementById("filtro-nivel");
  sel.innerHTML += niveis
    .map((n) => '<option value="' + esc(n) + '">' + esc(n) + "</option>")
    .join("");
  niveisCarregados = true;
}

document.getElementById("filtro-data").addEventListener("change", (evento) => {
  dataAtual = evento.target.value;
  carregarHistorico();
  carregarDuracoes();
  carregarEventos();
});

document.getElementById("filtro-nivel").addEventListener("change", (evento) => {
  nivelAtual = evento.target.value;
  carregarEventos();
});

/* ── estado ao vivo ────────────────────────────────────────────── */

function pintarEstado(dados) {
  document.getElementById("agora").textContent = dados.agora || "";

  const resumo = dados.resumo || {};
  document.getElementById("progresso").style.width = (resumo.percentual || 0) + "%";
  document.getElementById("resumo").textContent = resumo.total
    ? resumo.concluidas + "/" + resumo.total + " consultas, " + resumo.decorrido +
      (resumo.falhas ? ", " + resumo.falhas + " com erro" : "")
    : "nenhuma consulta em execucao";

  const alvoConsultas = document.getElementById("consultas");
  const consultas = dados.consultas || [];
  alvoConsultas.innerHTML = consultas.length
    ? consultas.map((c) => {
        const linhas = (c.linhas === null || c.linhas === undefined)
          ? "" : ", " + num(c.linhas) + " lin.";
        const worker = c.worker ? ", " + esc(c.worker) : "";
        const erro = c.erro ? '<div class="erro">' + esc(c.erro) + "</div>" : "";
        return '<div class="cartao ' + esc(c.estado) + '">' +
          '<div class="nome">' + esc(c.consulta) + "</div>" +
          '<div class="meta">' + esc(c.estado) + ", " + esc(c.duracao) +
          linhas + worker + "</div>" + erro + "</div>";
      }).join("")
    : '<div class="meta">aguardando o proximo tick</div>';

  const jobs = dados.jobs || [];

  document.getElementById("jobs").innerHTML = jobs.map((j) =>
    "<tr>" +
    "<td>" + esc(j.nome) + "</td>" +
    '<td><span class="tag ' + esc(j.situacao) + '">' + esc(j.situacao) + "</span></td>" +
    '<td class="meta">' + esc(j.ultimo) + "</td>" +
    '<td class="meta">' + esc(j.duracao) + "</td>" +
    '<td class="meta">' + esc(j.proxima) + "<br>" + esc(j.faltam) + "</td>" +
    '<td class="meta">' + esc((j.consultas || []).join(", ")) + "</td>" +
    "</tr>").join("");

  pintarCardsJobs(jobs);
}

function pintarCardsJobs(jobs) {
  const alvo = document.getElementById("jobs-cards");
  if (!jobs.length) {
    alvo.innerHTML = '<div class="meta">nenhum job habilitado</div>';
    return;
  }
  alvo.innerHTML = jobs.map((j) => {
    const erro = j.erro ? '<div class="erro">' + esc(j.erro) + "</div>" : "";
    return '<div class="job-card ' + esc(j.situacao) + '">' +
      '<div class="nome">' + esc(j.nome) + "</div>" +
      '<div class="linha"><span>ultimo</span><b>' + esc(j.ultimo) + "</b></div>" +
      '<div class="linha"><span>duracao</span><b>' + esc(j.duracao) + "</b></div>" +
      '<div class="linha"><span>proxima</span><b>' + esc(j.faltam) + "</b></div>" +
      '<div class="linha"><span>consultas</span><b>' +
      (j.consultas || []).length + "</b></div>" +
      erro + "</div>";
  }).join("");
}

/* ── KPIs ──────────────────────────────────────────────────────── */

function pintarKpis(dados) {
  const total = Number(dados.total) || 0;

  document.getElementById("nota-dia").textContent = dados.data
    ? "referencia: " + dataBr(dados.data) : "";

  document.getElementById("kpi-total").textContent = num(total);
  document.getElementById("kpi-total-pct").textContent =
    total ? "100% do dia" : "sem registros";
  document.getElementById("barra-total").style.width = total ? "100%" : "0%";

  document.getElementById("kpi-ok").textContent = num(dados.ok || 0);
  document.getElementById("kpi-ok-pct").textContent =
    total ? fmtPct(dados.pct_ok) + " do total" : "0%";
  document.getElementById("barra-ok").style.width =
    (total ? (dados.pct_ok || 0) : 0) + "%";

  document.getElementById("kpi-falha").textContent = num(dados.falhas || 0);
  document.getElementById("kpi-falha-pct").textContent =
    total ? fmtPct(dados.pct_falha) + " do total" : "0%";
  document.getElementById("barra-falha").style.width =
    (total ? (dados.pct_falha || 0) : 0) + "%";
}

/* ── gráfico: execuções por dia ────────────────────────────────── */

function pintarSerie(dados) {
  const alvo = document.getElementById("graf-serie");
  const dias = (dados && dados.dias) || [];

  if (!dias.length) {
    alvo.innerHTML = '<div class="vazio-graf">sem historico suficiente</div>';
    return;
  }

  const L = 340, A = 130, esq = 26, base = 18, topo = 8;
  const larguraUtil = L - esq - 6;
  const alturaUtil = A - base - topo;
  const maximo = Math.max(...dias.map((d) => d.total), 1);
  const passo = larguraUtil / dias.length;
  const larguraBarra = Math.max(4, Math.min(18, passo * 0.62));

  let barras = "";
  let rotulos = "";

  dias.forEach((dia, indice) => {
    const x = esq + indice * passo + (passo - larguraBarra) / 2;
    const hOk = (dia.ok / maximo) * alturaUtil;
    const hFalha = (dia.falhas / maximo) * alturaUtil;
    const yOk = topo + alturaUtil - hOk;
    const yFalha = yOk - hFalha;

    barras += '<rect x="' + x + '" y="' + yOk + '" width="' + larguraBarra +
      '" height="' + hOk + '" fill="var(--ok)" rx="1.5"></rect>';

    if (dia.falhas > 0) {
      barras += '<rect x="' + x + '" y="' + yFalha + '" width="' + larguraBarra +
        '" height="' + hFalha + '" fill="var(--erro)" rx="1.5"></rect>';
    }

    if (indice % 2 === 0 || dias.length <= 7) {
      const centro = x + larguraBarra / 2;
      rotulos += '<text x="' + centro + '" y="' + (A - 4) +
        '" font-size="9" fill="var(--fraco)" text-anchor="middle">' +
        esc(dataBr(dia.data).slice(0, 5)) + "</text>";
    }
  });

  const eixo =
    '<line x1="' + esq + '" y1="' + (topo + alturaUtil) + '" x2="' + (L - 6) +
    '" y2="' + (topo + alturaUtil) + '" stroke="var(--borda)" stroke-width="1"></line>' +
    '<text x="' + (esq - 6) + '" y="' + (topo + 4) +
    '" font-size="9" fill="var(--fraco)" text-anchor="end">' + maximo + "</text>" +
    '<text x="' + (esq - 6) + '" y="' + (topo + alturaUtil) +
    '" font-size="9" fill="var(--fraco)" text-anchor="end">0</text>';

  alvo.innerHTML = '<svg viewBox="0 0 ' + L + " " + A + '" role="img" ' +
    'aria-label="execucoes por dia">' + eixo + barras + rotulos + "</svg>";
}

/* ── gráfico: duração por job ──────────────────────────────────── */

function pintarDuracao(dados) {
  const alvo = document.getElementById("graf-duracao");
  const jobs = (dados && dados.jobs) || [];

  document.getElementById("sub-duracao").textContent = dados && dados.data
    ? "do dia " + dataBr(dados.data)
    : "de todo o historico";

  if (!jobs.length) {
    alvo.innerHTML = '<div class="vazio-graf">sem duracao registrada</div>';
    return;
  }

  const L = 340, linha = 26, topo = 6, esq = 108, dir = 44;
  const A = topo + jobs.length * linha + 6;
  const larguraUtil = L - esq - dir;
  const maximo = Math.max(...jobs.map((j) => j.maximo), 0.1);

  let corpo = "";

  jobs.forEach((job, indice) => {
    const y = topo + indice * linha;
    const centro = y + linha / 2;
    const larguraMedia = (job.media / maximo) * larguraUtil;
    const xMin = esq + (job.minimo / maximo) * larguraUtil;
    const xMax = esq + (job.maximo / maximo) * larguraUtil;
    const nome = job.job.length > 16 ? job.job.slice(0, 15) + "..." : job.job;

    corpo += '<text x="' + (esq - 8) + '" y="' + (centro + 3.5) +
      '" font-size="10" fill="var(--texto)" text-anchor="end">' +
      esc(nome) + "</text>";

    corpo += '<line x1="' + xMin + '" y1="' + centro + '" x2="' + xMax +
      '" y2="' + centro + '" stroke="var(--neutro)" stroke-width="2" opacity="0.55"></line>';

    corpo += '<rect x="' + esq + '" y="' + (centro - 5) + '" width="' + larguraMedia +
      '" height="10" fill="var(--vazio)" rx="2" opacity="0.85"></rect>';

    corpo += '<text x="' + (esq + larguraMedia + 6) + '" y="' + (centro + 3.5) +
      '" font-size="9.5" fill="var(--fraco)">' + esc(dur(job.media)) + "</text>";
  });

  alvo.innerHTML = '<svg viewBox="0 0 ' + L + " " + A + '" role="img" ' +
    'aria-label="duracao media por job">' + corpo + "</svg>";
}

/* ── eventos ───────────────────────────────────────────────────── */

function pintarEventos(dados) {
  preencherNiveis(dados.niveis);

  const alvo = document.getElementById("eventos");
  if (!dados.total) {
    alvo.innerHTML = '<div class="vazio">nenhum evento para este filtro</div>';
    return;
  }

  const aviso = dados.truncado
    ? '<div class="vazio">mostrando os ' + dados.eventos.length +
      " mais recentes de " + num(dados.total) + "</div>"
    : "";

  alvo.innerHTML = aviso + (dados.eventos || []).map((evento) => {
    const classe = evento.nivel === "ERROR" || evento.nivel === "CRITICAL"
      ? "e" : (evento.nivel === "WARNING" ? "w" : "");
    return '<div class="' + classe + '"><span class="h">' + esc(evento.hora) +
      "</span> " + '<span class="c">' + esc(evento.consulta || "-") + "</span> " +
      esc(evento.mensagem) + "</div>";
  }).join("");
}

/* ── carregamentos ─────────────────────────────────────────────── */

async function carregarEstado() {
  try {
    pintarEstado(await api.estado());
    document.getElementById("offline").style.display = "none";
  } catch (erro) {
    if (erro.status === 401) return;  // já redirecionado
    document.getElementById("offline").style.display = "inline";
  }
}

async function carregarHistorico() {
  try {
    const dados = await api.historico(dataAtual);
    if (Array.isArray(dados.datas)) preencherDatas(dados.datas);
    pintarKpis(dados);
  } catch (erro) {
    if (erro.status !== 401) console.warn("historico:", erro.message);
  }
}

async function carregarSerie() {
  try {
    pintarSerie(await api.serie());
  } catch (erro) {
    if (erro.status !== 401) console.warn("serie:", erro.message);
  }
}

async function carregarDuracoes() {
  try {
    pintarDuracao(await api.duracoes(dataAtual));
  } catch (erro) {
    if (erro.status !== 401) console.warn("duracoes:", erro.message);
  }
}

async function carregarEventos() {
  try {
    pintarEventos(await api.eventos(dataAtual, nivelAtual));
  } catch (erro) {
    if (erro.status !== 401) console.warn("eventos:", erro.message);
  }
}

/* ── inicialização ─────────────────────────────────────────────── */

async function iniciar() {
  try {
    await iniciarSessao();
  } catch (erro) {
    return;  // 401 já redirecionou para o login
  }

  await carregarEstado();
  await carregarHistorico();
  await carregarSerie();
  await carregarDuracoes();
  await carregarEventos();

  setInterval(carregarEstado, 1000);
  setInterval(() => {
    carregarHistorico();
    carregarDuracoes();
    carregarEventos();
  }, 5000);
  setInterval(carregarSerie, 30000);
}

iniciar();
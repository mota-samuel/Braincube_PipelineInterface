import { $, esc, estado, num, status } from "./contexto.js";

/* ── conexão ─────────────────────────────────────────────────── */

export function conexao(online) {
  const el = $("status-conexao");
  el.dataset.estado = online ? "online" : "offline";
  el.textContent = online ? "Scheduler ativo" : "Sem resposta do scheduler";
}

/* ── execução ao vivo + jobs ─────────────────────────────────── */

// "dd/mm HH:MM" do back → Date, para achar o próximo job.
export function dataProxima(texto, agora = new Date()) {
  const m = /^(\d{2})\/(\d{2}) (\d{2}):(\d{2})$/.exec(texto || "");
  if (!m) return null;
  const d = new Date(agora.getFullYear(), Number(m[2]) - 1, Number(m[1]), Number(m[3]), Number(m[4]));
  if (d - agora < -180 * 86400000) d.setFullYear(d.getFullYear() + 1);
  return d;
}

export function pintarVivo(dados) {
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

export function pintarJobs(jobs) {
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

export function pintarEstado(dados) {
  $("agora").textContent = dados.agora ? "Atualizado em " + dados.agora : "";
  const json = JSON.stringify([dados.resumo, dados.consultas, dados.jobs]);
  if (json === estado.ultimoEstadoJson) return;  // nada mudou: não redesenha
  estado.ultimoEstadoJson = json;
  pintarVivo(dados);
  pintarJobs(dados.jobs || []);
}

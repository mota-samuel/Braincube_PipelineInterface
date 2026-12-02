import { carregarEventos } from "./carregamentos.js";
import { $, dataBr, esc, estado, num } from "./contexto.js";

/* ── eventos ─────────────────────────────────────────────────── */

export let niveisCarregados = false;

export function pintarEventos() {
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

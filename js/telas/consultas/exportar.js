/* Exportar os dados da consulta no tipo de arquivo escolhido.
 *
 * Dados: os da última execução (arquivo que o ETL já gravou) ou executar
 * agora a versão em edição, sem limite de linhas.
 *
 * Edge e Chrome abrem "Salvar como" (File System Access API) para escolher
 * pasta e nome. A janela precisa abrir logo no clique (o navegador recusa
 * depois de uma espera), então ela vem antes do download; o arquivo é
 * escrito quando os dados chegam. Nos demais navegadores, o download segue
 * a configuração do navegador (pasta padrão ou perguntar onde salvar). */
import * as consultas from "../../servicos/consultas.js";
import { dataHora } from "../../nucleo/formatos.js";
import { el, esc, state } from "./contexto.js";
import { mostrarErroGeral } from "./abrir.js";
import { FORMATOS, ROTULOS, TIPOS_SALVAR, tamanhoLegivel } from "./tipo-arquivo.js";

function baixarPeloNavegador(blob, nomeArquivo) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement("a"), { href: url, download: nomeArquivo });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* null = cancelou; undefined = sem a janela (usa o download comum). */
async function escolherDestino(nomeArquivo, formato) {
  if (!window.showSaveFilePicker) return undefined;
  try {
    return await window.showSaveFilePicker({ suggestedName: nomeArquivo, types: [TIPOS_SALVAR[formato]] });
  } catch (erro) {
    if (erro && erro.name === "AbortError") return null;
    return undefined;
  }
}

function estado(texto, erro = false) {
  const caixa = el("exportar-estado");
  caixa.hidden = !texto;
  caixa.textContent = texto || "";
  caixa.classList.toggle("erro", erro);
}

function ocupado(sim) {
  el("btn-exportar-ok").disabled = sim;
  el("exportar-formato").disabled = sim;
  el("form-exportar").querySelectorAll('input[name="origem"]').forEach((r) => { r.disabled = sim || r.dataset.bloqueado === "1"; });
}

export async function iniciarExportacao() {
  const nome = state.nome;
  if (!nome) return;
  let info;
  try {
    info = await consultas.infoDados(nome);
  } catch (erro) {
    mostrarErroGeral("Não foi possível exportar: " + erro.message);
    return;
  }
  const dlg = el("dlg-exportar");
  dlg.dataset.nome = nome;
  dlg.dataset.base = info.nome || nome;
  el("exportar-nome").textContent = nome;

  el("exportar-formato").innerHTML = FORMATOS.map((f) =>
    '<option value="' + f + '"' + (f === info.formato ? " selected" : "") + ">" + esc(ROTULOS[f]) + "</option>").join("");

  const ultima = info.ultima;
  const radioUltima = el("form-exportar").querySelector('input[value="ultima"]');
  const radioExecutar = el("form-exportar").querySelector('input[value="executar"]');
  radioUltima.dataset.bloqueado = ultima ? "0" : "1";
  el("exportar-ultima").textContent = ultima
    ? dataHora(ultima.modificado) + " · " + tamanhoLegivel(ultima.bytes) + " · " + ultima.arquivo
    : "a consulta ainda não gerou arquivo";
  (ultima ? radioUltima : radioExecutar).checked = true;

  estado("");
  ocupado(false);
  dlg.showModal();
  el("exportar-formato").focus();
}

async function confirmarExportacao(evento) {
  evento.preventDefault();
  const dlg = el("dlg-exportar");
  const dados = new FormData(evento.target);
  const formato = el("exportar-formato").value;
  const origem = dados.get("origem") || "ultima";
  const nomeArquivo = dlg.dataset.base + "." + formato;

  const destino = await escolherDestino(nomeArquivo, formato);
  if (destino === null) return;  // cancelou a janela "Salvar como"

  ocupado(true);
  estado(origem === "executar" ? "executando a consulta e gerando o arquivo…" : "gerando o arquivo…");
  try {
    const blob = await consultas.baixarDados(dlg.dataset.nome, formato, origem);
    if (destino) {
      const escrita = await destino.createWritable();
      await escrita.write(blob);
      await escrita.close();
    } else {
      baixarPeloNavegador(blob, nomeArquivo);
    }
    dlg.close();
  } catch (erro) {
    estado("Não foi possível exportar: " + erro.message, true);
  } finally {
    ocupado(false);
  }
}

export function ligarExportacao() {
  el("btn-exportar").addEventListener("click", iniciarExportacao);
  el("btn-exportar-cancelar").addEventListener("click", () => el("dlg-exportar").close());
  el("form-exportar").addEventListener("submit", confirmarExportacao);
}

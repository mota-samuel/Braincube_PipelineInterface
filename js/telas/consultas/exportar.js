/* Exportar a consulta (YAML) para uma pasta escolhida pela pessoa.
 *
 * Edge e Chrome abrem "Salvar como" (File System Access API) para escolher
 * pasta e nome. Nos demais navegadores, o download segue a configuração do
 * navegador (pasta padrão ou perguntar onde salvar). */
import * as consultas from "../../servicos/consultas.js";
import { el, state } from "./contexto.js";
import { mostrarErroGeral } from "./abrir.js";

async function salvarArquivo(texto, nomeArquivo) {
  if (window.showSaveFilePicker) {
    try {
      const destino = await window.showSaveFilePicker({
        suggestedName: nomeArquivo,
        types: [{ description: "Consulta (YAML)", accept: { "text/yaml": [".yaml", ".yml"] } }],
      });
      const escrita = await destino.createWritable();
      await escrita.write(texto);
      await escrita.close();
      return true;
    } catch (erro) {
      if (erro && erro.name === "AbortError") return false;  // cancelou
    }
  }
  const url = URL.createObjectURL(new Blob([texto], { type: "text/yaml;charset=utf-8" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: nomeArquivo });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

async function exportar(nome, versao, dados) {
  const texto = versao === "rascunho" ? dados.rascunho.texto : dados.publicada;
  const sufixo = versao === "rascunho" ? "_rascunho" : "";
  await salvarArquivo(texto, nome + sufixo + ".yaml");
}

export async function iniciarExportacao() {
  const nome = state.nome;
  if (!nome) return;
  try {
    const dados = await consultas.ler(nome);
    const temRascunho = Boolean(dados.rascunho && dados.rascunho.texto);
    if (dados.publicada && temRascunho) {
      el("exportar-nome").textContent = nome;
      el("dlg-exportar").dataset.nome = nome;
      el("dlg-exportar")._dados = dados;
      el("form-exportar").querySelector('input[value="publicada"]').checked = true;
      el("dlg-exportar").showModal();
      return;
    }
    await exportar(nome, temRascunho ? "rascunho" : "publicada", dados);
  } catch (erro) {
    mostrarErroGeral("Não foi possível exportar: " + erro.message);
  }
}

export function ligarExportacao() {
  el("btn-exportar").addEventListener("click", iniciarExportacao);
  el("btn-exportar-cancelar").addEventListener("click", () => el("dlg-exportar").close());
  el("form-exportar").addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const dlg = el("dlg-exportar");
    const versao = new FormData(evento.target).get("versao");
    dlg.close();
    try {
      await exportar(dlg.dataset.nome, versao, dlg._dados);
    } catch (erro) {
      mostrarErroGeral("Não foi possível exportar: " + erro.message);
    }
  });
}

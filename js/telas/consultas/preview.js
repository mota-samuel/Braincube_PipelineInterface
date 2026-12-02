import * as MetricasPreview from "../../componentes/metricas-preview.js";
import * as consultas from "../../servicos/consultas.js";
import { el, esc, state } from "./contexto.js";
import { renderEstrutura, salvar } from "./salvamento.js";

// --- preview -----------------------------------------------------------

export async function previsualizar() {
  if (!state.nome) return;

  // Em modo leitura (outra pessoa edita) executa o que está gravado, sem salvar.
  const ok = state.somenteLeitura ? true : await salvar(true);
  if (!ok) {
    el("preview-tabela").innerHTML =
      '<p class="vazio">Corrija o formulário (ou confirme a remoção do filtro) antes de executar.</p>';
    return;
  }

  // Executar fica só na faixa de opções; enquanto roda, o botão avisa.
  const botao = el("btn-faixa-executar");
  const rotulo = botao.querySelector("span");
  botao.disabled = true;
  rotulo.textContent = "Executando…";
  el("preview-info").textContent = "executando, isso pode demorar…";
  mostrarMetricas(null);

  try {
    const atual = await consultas.ler(state.nome);
    const texto = (atual.rascunho && atual.rascunho.texto) || atual.publicada;
    if (!texto) throw new Error("sem conteúdo para executar");

    const dados = await consultas.previsualizar(state.nome, texto, Number(el("limite").value) || 50);
    renderPreview(dados);
    renderEstrutura(dados.estrutura);
  } catch (erro) {
    el("preview-tabela").innerHTML = '<p class="vazio">' + esc(erro.message) + "</p>";
    el("preview-info").textContent = "";
  } finally {
    rotulo.textContent = "Executar";
    botao.disabled = !state.nome;
  }
}

export function mostrarMetricas(metricas, duracao) {
  const rodape = el("preview-metricas");
  const html = metricas ? MetricasPreview.montar(metricas, duracao) : "";
  rodape.innerHTML = html;
  rodape.hidden = !html;
}

export function renderPreview(dados) {
  const colunas = dados.colunas || [];
  const linhas = dados.linhas || [];

  el("preview-info").textContent = dados.linhas_totais + " linha(s) · " +
    dados.duracao_s + "s" + (dados.parcial ? " · exibindo " + linhas.length : "");
  mostrarMetricas(dados.metricas, dados.duracao_s);

  if (!colunas.length) {
    el("preview-tabela").innerHTML = '<p class="vazio">A consulta não retornou colunas.</p>';
    return;
  }

  const cabecalho = colunas.map((c) => "<th>" + esc(c) + "</th>").join("");
  const corpo = linhas.map((linha) =>
    "<tr>" + colunas.map((_, i) =>
      "<td>" + esc(linha[i] == null ? "" : linha[i]) + "</td>").join("") + "</tr>"
  ).join("");

  el("preview-tabela").innerHTML =
    "<table><thead><tr>" + cabecalho + "</tr></thead><tbody>" +
    (corpo || '<tr><td class="vazio" colspan="' + colunas.length + '">nenhuma linha</td></tr>') +
    "</tbody></table>";
}

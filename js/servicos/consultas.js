/* Consultas: lista, formulário, rascunho, pré-visualização, publicação e catálogo. */
import { baixar, enviar, obter, query, remover, removerAoSair, segmento, substituir } from "../nucleo/http.js";

const de = (nome) => "/queries/" + segmento(nome);

export const listar = () => obter("/queries");
export const esquema = () => obter("/queries/-/esquema");
export const memoryBases = () => obter("/queries/-/memory-bases").then((r) => r.mbs || []);
export const variaveis = (mb, atualizar) => obter("/queries/-/variaveis" + query({ mb, atualizar: atualizar ? 1 : "" }));

export const ler = (nome) => obter(de(nome));
export const formulario = (nome) => obter(de(nome) + "/form");
export const salvarFormulario = (nome, dados) => substituir(de(nome) + "/form", dados);
export const definicoes = (nome) => obter(de(nome) + "/definicoes");
export const alteracoes = (nome) => obter(de(nome) + "/alteracoes");
export const referencias = (nome) => obter(de(nome) + "/referencias");
export const previsualizar = (nome, texto, limite) => enviar(de(nome) + "/preview", { texto, limite });

export const criarRascunho = (nome, texto, pasta = "") => enviar(de(nome) + "/rascunho", { texto, pasta });
export const descartarRascunho = (nome) => remover(de(nome) + "/rascunho");
export const publicar = (nome) => enviar(de(nome) + "/publicar");
export const duplicar = (origem, novoNome) => enviar(de(origem) + "/duplicar", { novo_nome: novoNome });
export const excluir = (nome, forcar) => remover(de(nome) + (forcar ? "?forcar=1" : ""));
// Dados: tipo atual e última saída; download no formato pedido.
export const infoDados = (nome) => obter(de(nome) + "/dados");
export const baixarDados = (nome, formato, origem) => baixar(de(nome) + "/dados", { formato, origem });
export const mover = (nome, pasta) => enviar(de(nome) + "/mover", { pasta });

/* Edição exclusiva: pegar (ou saber quem edita), renovar e liberar. */
export const edicao = {
  pegar: (nome) => enviar(de(nome) + "/edicao"),
  renovar: (nome) => substituir(de(nome) + "/edicao"),
  liberar: (nome) => remover(de(nome) + "/edicao"),
  liberarAoSair: (nome) => removerAoSair(de(nome) + "/edicao"),
};

/* Pastas (até 3 níveis): caminho com "/" ("Mensal/OEE"). */
export const criarPasta = (caminho) => enviar("/queries/-/pastas", { caminho });
export const renomearPasta = (de_, para) => substituir("/queries/-/pastas", { de: de_, para });
export const excluirPasta = (caminho) => remover("/queries/-/pastas" + query({ caminho }));

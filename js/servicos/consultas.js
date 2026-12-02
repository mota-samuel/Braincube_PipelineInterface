/* Consultas: lista, formulário, rascunho, pré-visualização, publicação e catálogo. */
import { enviar, obter, query, remover, segmento, substituir } from "../nucleo/http.js";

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

export const criarRascunho = (nome, texto) => enviar(de(nome) + "/rascunho", { texto });
export const descartarRascunho = (nome) => remover(de(nome) + "/rascunho");
export const publicar = (nome) => enviar(de(nome) + "/publicar");
export const duplicar = (origem, novoNome) => enviar(de(origem) + "/duplicar", { novo_nome: novoNome });
export const excluir = (nome, forcar) => remover(de(nome) + (forcar ? "?forcar=1" : ""));

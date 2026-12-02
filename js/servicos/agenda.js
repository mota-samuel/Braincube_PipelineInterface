/* Agenda: jobs e execução manual. */
import { enviar, obter, remover, segmento, substituir } from "../nucleo/http.js";

export const listar = () => obter("/jobs");
export const execucoes = () => obter("/execucoes");
export const criar = (job) => enviar("/jobs", job);
export const alterar = (nome, dados) => substituir("/jobs/" + segmento(nome), dados);
export const excluir = (nome) => remover("/jobs/" + segmento(nome));
export const executar = (nome, consulta) => enviar("/jobs/" + segmento(nome) + "/execucoes", { consulta });

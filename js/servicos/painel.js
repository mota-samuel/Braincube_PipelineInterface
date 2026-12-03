/* Leituras do painel: estado ao vivo, histórico, série, durações, eventos e logos. */
import { base, obter, query } from "../nucleo/http.js";

export const estado = () => obter("/estado");
export const historico = (dia) => obter("/historico" + query({ dia }));
export const serie = () => obter("/serie");
export const duracoes = (dia) => obter("/duracoes" + query({ dia }));
export const recursos = () => obter("/recursos");
export const eventos = (dia, nivel) => obter("/eventos" + query({ dia, nivel }));
export const urlLogo = (nome) => base() + "/logos/" + nome;

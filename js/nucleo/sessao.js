/* Sessão atual e papéis. A sessão é buscada uma vez por página. */
import { obter } from "./http.js";

export const PAPEIS_ADMIN = ["admin", "desenvolvedor"];

/* Desenvolvedor tem tudo de admin (e mais a tela de Configuração). */
export const ehAdmin = (papel) => PAPEIS_ADMIN.includes(papel);
export const ehDesenvolvedor = (papel) => papel === "desenvolvedor";

let atual = null;

export function sessao({ recarregar = false } = {}) {
  if (!atual || recarregar) {
    atual = obter("/sessao");
    atual.catch(() => { atual = null; });
  }
  return atual;
}

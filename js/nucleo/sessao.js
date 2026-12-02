/* Sessão atual e níveis de acesso. A sessão é buscada uma vez por página.
 *
 * O que cada nível pode vem do back em `permissoes` (fonte única); o front
 * só esconde o que a API já recusa. */
import { obter } from "./http.js";

export const PAPEIS_ADMIN = ["admin", "desenvolvedor"];

/* Desenvolvedor tem tudo de admin (e mais a tela de Configuração). */
export const ehAdmin = (papel) => PAPEIS_ADMIN.includes(papel);
export const ehDesenvolvedor = (papel) => papel === "desenvolvedor";

// Valor gravado -> nome exibido. "Papel" passou a se chamar "Nível".
export const NIVEIS = [
  { valor: "usuario", rotulo: "User" },
  { valor: "operador", rotulo: "Operador" },
  { valor: "admin", rotulo: "Admin" },
  { valor: "desenvolvedor", rotulo: "Desenvolvedor" },
];

export function rotuloNivel(papel) {
  const achado = NIVEIS.find((n) => n.valor === papel);
  return achado ? achado.rotulo : String(papel || "");
}

/* Back anterior aos níveis não manda `permissoes`: deduz do papel. */
function permissoesLegadas(papel) {
  const base = ["painel"];
  if (ehAdmin(papel)) base.push("agenda.ver", "agenda.executar", "agenda.editar", "consultas", "usuarios", "servico");
  if (ehDesenvolvedor(papel)) base.push("configuracao");
  return base;
}

export function pode(atual, permissao) {
  if (!atual) return false;
  const lista = Array.isArray(atual.permissoes) ? atual.permissoes : permissoesLegadas(atual.papel);
  return lista.includes(permissao);
}

let atual = null;

export function sessao({ recarregar = false } = {}) {
  if (!atual || recarregar) {
    atual = obter("/sessao");
    atual.catch(() => { atual = null; });
  }
  return atual;
}

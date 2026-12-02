/* Montagem segura de HTML e atalhos de DOM.
 *
 * Valores vindos da API entram em strings de HTML só por esc(); quando o
 * texto é o conteúdo inteiro do elemento, prefira textContent/criar().
 */
const ENTIDADES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

export const esc = (valor) => String(valor == null ? "" : valor).replace(/[&<>"]/g, (c) => ENTIDADES[c]);

export const porId = (id) => document.getElementById(id);

/* criar("span", "classe", "texto") -> elemento com textContent. */
export function criar(tag, classe, texto) {
  const el = document.createElement(tag);
  if (classe) el.className = classe;
  if (texto != null) el.textContent = texto;
  return el;
}

/* Mostra uma mensagem num elemento (vazio esconde). */
export function mensagem(el, texto) {
  if (!el) return;
  el.textContent = texto || "";
  el.hidden = !texto;
}

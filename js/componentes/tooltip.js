/* Tooltip dos gráficos: qualquer elemento com data-tip (linhas separadas por
 * "\n": a primeira é o título, as demais "rótulo|valor"). Mouse e teclado.
 * Texto entra por textContent: dados da API nunca viram HTML aqui. */
/* ── tooltip (mouse e teclado) ───────────────────────────────── */

export const tooltip = document.getElementById("tooltip");

export function mostrarTooltip(alvo, x, y) {
  const linhas = (alvo.getAttribute("data-tip") || "").split("\n");
  tooltip.replaceChildren();
  const titulo = document.createElement("div");
  titulo.className = "tt-titulo";
  titulo.textContent = linhas[0];
  tooltip.appendChild(titulo);
  linhas.slice(1).forEach((linha) => {
    const [rotulo, valor] = linha.split("|");
    const div = document.createElement("div");
    div.className = "tt-linha";
    const s = document.createElement("span");
    s.textContent = rotulo;
    const b = document.createElement("b");
    b.textContent = valor == null ? "" : valor;
    div.append(s, b);
    tooltip.appendChild(div);
  });
  tooltip.hidden = false;
  posicionar(x, y);
}

export function posicionar(x, y) {
  const r = tooltip.getBoundingClientRect();
  let left = x + 14, top = y + 14;
  if (left + r.width > window.innerWidth - 8) left = x - r.width - 14;
  if (top + r.height > window.innerHeight - 8) top = y - r.height - 14;
  tooltip.style.left = Math.max(8, left) + "px";
  tooltip.style.top = Math.max(8, top) + "px";
}

document.addEventListener("pointermove", (e) => {
  const alvo = e.target.closest && e.target.closest("[data-tip]");
  if (!alvo) { tooltip.hidden = true; return; }
  mostrarTooltip(alvo, e.clientX, e.clientY);
});
document.addEventListener("focusin", (e) => {
  const alvo = e.target.closest && e.target.closest("[data-tip]");
  if (!alvo) return;
  const r = alvo.getBoundingClientRect();
  mostrarTooltip(alvo, r.left + r.width / 2, r.top);
});
document.addEventListener("focusout", () => { tooltip.hidden = true; });
window.addEventListener("scroll", () => { tooltip.hidden = true; }, { passive: true });

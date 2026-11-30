/* Alterna o painel lateral.
 *
 * Dois comportamentos no mesmo botão:
 *   desktop → recolhe/expande, estado salvo em localStorage
 *   mobile  → abre/fecha como gaveta, sem salvar (é transitório)
 *
 * A largura real vem do CSS; aqui só se alternam classes.
 */
(function () {
  const raiz = document.querySelector(".app");
  if (!raiz) return;

  const CHAVE = "layout:sidebar-recolhido";
  const botao = raiz.querySelector("[data-sidebar-toggle]");
  const backdrop = raiz.querySelector("[data-sidebar-backdrop]");
  const ehMobile = () => window.matchMedia("(max-width: 768px)").matches;

  function aplicarRecolhido(recolhido) {
    raiz.classList.toggle("is-collapsed", recolhido);
    if (botao) {
      botao.setAttribute("aria-expanded", String(!recolhido));
      botao.title = recolhido ? "Expandir menu" : "Recolher menu";
    }
  }

  let inicial = false;
  try {
    inicial = localStorage.getItem(CHAVE) === "1";
  } catch (_) {
    /* localStorage pode estar bloqueado; segue com o padrão expandido. */
  }
  aplicarRecolhido(inicial);

  // Libera a animação só depois do primeiro paint, evitando o salto inicial.
  requestAnimationFrame(() => raiz.classList.remove("preload"));

  if (botao) {
    botao.addEventListener("click", () => {
      if (ehMobile()) {
        raiz.classList.toggle("is-open");
        botao.setAttribute("aria-expanded", String(raiz.classList.contains("is-open")));
        return;
      }

      const recolhido = !raiz.classList.contains("is-collapsed");
      aplicarRecolhido(recolhido);
      try {
        localStorage.setItem(CHAVE, recolhido ? "1" : "0");
      } catch (_) { /* preferência não persistida; sem impacto funcional */ }
    });
  }

  if (backdrop) {
    backdrop.addEventListener("click", () => raiz.classList.remove("is-open"));
  }

  document.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape") raiz.classList.remove("is-open");
  });

  // Ao voltar para desktop, fecha a gaveta para não deixar estado órfão.
  window.matchMedia("(max-width: 768px)").addEventListener("change", (evento) => {
    if (!evento.matches) raiz.classList.remove("is-open");
  });
})();
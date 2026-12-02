/* Galeria de destaques do login: troca o slide ativo a cada INTERVALO_MS.
 *
 * - Pausa enquanto o mouse ou o foco estão na galeria e com a aba oculta.
 * - Botão Pausar/Continuar (conteúdo que se move sozinho precisa de pausa).
 * - "Reduzir animações" no sistema: começa pausada; os pontos continuam
 *   trocando o slide.
 * As animações de cada desenho são só CSS/SVG; aqui só muda a classe. */
export const INTERVALO_MS = 8000;

export function proximo(atual, total, passo = 1) {
  return ((atual + passo) % total + total) % total;
}

export function iniciarGaleria(raiz, { intervalo = INTERVALO_MS } = {}) {
  if (!raiz) return null;
  const slides = [...raiz.querySelectorAll(".galeria-slide")];
  const pontos = [...raiz.querySelectorAll("[data-ir]")];
  const pausa = raiz.querySelector(".galeria-pausa");
  if (slides.length < 2) return null;

  const reduzir = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let atual = Math.max(0, slides.findIndex((s) => s.classList.contains("ativo")));
  let pausadaPelaPessoa = Boolean(reduzir);
  let emUso = false;
  let timer = null;

  function mostrar(indice) {
    atual = indice;
    slides.forEach((s, i) => {
      const ativo = i === indice;
      s.classList.toggle("ativo", ativo);
      s.toggleAttribute("inert", !ativo);
      if (ativo) s.removeAttribute("aria-hidden"); else s.setAttribute("aria-hidden", "true");
    });
    pontos.forEach((p, i) => {
      if (i === indice) p.setAttribute("aria-current", "true"); else p.removeAttribute("aria-current");
    });
  }

  function agendar() {
    clearInterval(timer);
    timer = null;
    if (pausadaPelaPessoa || emUso || document.hidden) return;
    timer = setInterval(() => mostrar(proximo(atual, slides.length)), intervalo);
  }

  function pintarPausa() {
    if (!pausa) return;
    pausa.textContent = pausadaPelaPessoa ? "Continuar" : "Pausar";
    pausa.setAttribute("aria-pressed", String(pausadaPelaPessoa));
  }

  pontos.forEach((p) => p.addEventListener("click", () => {
    mostrar(Number(p.dataset.ir));
    agendar();  // recomeça a contagem a partir da escolha
  }));
  if (pausa) pausa.addEventListener("click", () => {
    pausadaPelaPessoa = !pausadaPelaPessoa;
    pintarPausa();
    agendar();
  });
  raiz.addEventListener("mouseenter", () => { emUso = true; agendar(); });
  raiz.addEventListener("mouseleave", () => { emUso = false; agendar(); });
  raiz.addEventListener("focusin", () => { emUso = true; agendar(); });
  raiz.addEventListener("focusout", (e) => {
    if (!raiz.contains(e.relatedTarget)) { emUso = false; agendar(); }
  });
  document.addEventListener("visibilitychange", agendar);

  mostrar(atual);
  pintarPausa();
  agendar();
  return { mostrar, atual: () => atual };
}

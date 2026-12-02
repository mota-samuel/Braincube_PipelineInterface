import { SELETOR_AJUDA, el, esc, state } from "./contexto.js";

// --- ajuda -------------------------------------------------------------

export function encontrarAjuda(chave, tipoRegra) {
  if (!state.esquema) return null;

  if (tipoRegra) {
    const campos = ((state.esquema.regras || {})[tipoRegra] || {}).campos || [];
    const campo = campos.find((c) => c.chave === chave);
    return campo ? [campo.rotulo, campo.ajuda || "Campo da regra."] : null;
  }

  for (const grupo of state.esquema.grupos || []) {
    for (const campo of grupo.campos || []) {
      if (campo.chave === chave) {
        return [campo.rotulo, campo.ajuda || "Sem descrição."];
      }
    }
  }
  return null;
}

export function mostrarAjuda(chave, tipoRegra) {
  const info = encontrarAjuda(chave, tipoRegra);
  if (!info) return;
  const html = '<p class="ajuda-campo">' + esc(info[0]) + "</p><p>" + esc(info[1]) + "</p>";
  el("ajuda").innerHTML = html;
  el("ajuda-avancado").innerHTML = html;
  el("ajuda-etapa").innerHTML = html;
}

export function mostrarAjudaDoAlvo(evento) {
  const alvo = evento.target.closest(SELETOR_AJUDA);
  if (!alvo) return;

  if (alvo.dataset.regraCampo) {
    const bloco = alvo.closest(".regra");
    const seletor = bloco && bloco.querySelector("[data-regra-tipo]");
    mostrarAjuda(alvo.dataset.regraCampo, seletor ? seletor.value : null);
    return;
  }
  mostrarAjuda(alvo.dataset.chave || alvo.dataset.chaveAjuda || "filter", null);
}

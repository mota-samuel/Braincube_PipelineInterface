/* Bloqueio de tela por nível. A API já recusa (403); isto só evita mostrar
 * uma tela vazia cheia de erros para quem não tem acesso. */
import { pode, rotuloNivel, sessao } from "../nucleo/sessao.js";

/* true = pode usar a tela. false = o conteúdo do <main> foi trocado pelo aviso. */
export async function exigirPermissao(permissao, nomeTela) {
  let atual;
  try {
    atual = await sessao();
  } catch (_) {
    return false;  // sem sessão: o núcleo HTTP já leva ao login
  }
  if (pode(atual, permissao)) return true;
  const main = document.querySelector("main");
  if (main) {
    const nivel = atual.nivel || rotuloNivel(atual.papel);
    main.innerHTML =
      '<div class="acesso-negado" role="alert"><h1>' + nomeTela + "</h1>" +
      "<p>Seu nível (<b></b>) não tem acesso a esta tela. Fale com um Admin se precisar dela.</p>" +
      '<p><a href="index.html">Voltar ao Painel</a></p></div>';
    main.querySelector("b").textContent = nivel;
  }
  return false;
}

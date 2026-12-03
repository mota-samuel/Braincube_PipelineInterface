// Tela de login. Em arquivo próprio (não embutido no HTML) porque a
// política de segurança de conteúdo (CSP) da API bloqueia scripts inline.
import { sessao } from "../../nucleo/sessao.js";
import { entrar } from "../../servicos/identidade.js";
import { iniciarGaleria } from "./galeria.js";

iniciarGaleria(document.querySelector(".galeria"));

sessao()
  .then((s) => { location.href = s.senha && s.senha.trocar ? "senha.html" : "index.html"; })
  .catch(() => { /* sem sessão, segue no login */ });

document.getElementById("forma").addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const campos = new FormData(evento.target);
  const aviso = document.getElementById("aviso");
  const botao = document.getElementById("botao");

  aviso.textContent = "";
  botao.disabled = true;
  botao.textContent = "Entrando...";

  try {
    await entrar(campos.get("usuario"), campos.get("senha"));
  } catch (erro) {
    aviso.textContent = erro.status === 401
      ? "Usuário ou senha inválidos."
      : erro.status === 429
        // Bloqueio por excesso de tentativas: a API diz quanto falta.
        ? "Muitas tentativas de login. " + (String(erro.message || "").match(/\d+ s/)
          ? "Tente de novo em " + String(erro.message).match(/\d+ s/)[0] + "." : "Aguarde alguns minutos.")
      : erro.tipo === "rede"
        ? "Nao foi possivel alcancar a API. Verifique a URL no config.js."
        : "Falha inesperada ao entrar.";
    botao.disabled = false;
    botao.textContent = "Entrar";
    return;
  }

  // O login respondeu 200. Falta confirmar que o navegador guardou o
  // cookie; se não guardou, o painel entraria em laço de redirecionamento.
  try {
    const atual = await sessao({ recarregar: true });
    // Primeiro acesso ou senha vencida: direto para a troca.
    location.href = atual.senha && atual.senha.trocar ? "senha.html" : "index.html";
  } catch (erro) {
    aviso.textContent =
      "Login aceito, mas o navegador descartou o cookie de sessao. " +
      "Isso acontece quando a API e o painel estao em dominios diferentes " +
      "ou quando falta HTTPS. Verifique cookie_samesite e cookie_secure.";
    botao.disabled = false;
    botao.textContent = "Entrar";
  }
});

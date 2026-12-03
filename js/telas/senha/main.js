/* Troca da própria senha: voluntária (menu) ou obrigatória (primeiro acesso
 * ou senha vencida, quando a API só libera esta tela). */
import { avaliarSenha, senhaValida, textoMotivo } from "../../nucleo/senha.js";
import { sessao } from "../../nucleo/sessao.js";
import { esc } from "../../nucleo/html.js";
import { sair, usuarios } from "../../servicos/identidade.js";

const $ = (id) => document.getElementById(id);
const form = $("forma");
let eu = null;

function pintarRegras() {
  const nova = form.elements.nova.value;
  const confirma = form.elements.confirma.value;
  const itens = avaliarSenha(nova).concat([{ id: "confirma", texto: "a confirmação igual à nova senha",
    ok: Boolean(nova) && nova === confirma }]);
  $("regras").innerHTML = itens.map((r) =>
    '<li data-regra="' + r.id + '" class="' + (r.ok ? "ok" : "") + '"><span aria-hidden="true">' +
    (r.ok ? "✓" : "•") + "</span> " + esc(r.texto) + "</li>").join("");
}

async function iniciar() {
  try {
    eu = await sessao({ recarregar: true });
  } catch (_) {
    return;  // 401: o núcleo HTTP leva ao login
  }
  form.elements.usuario.value = eu.usuario;  // ajuda o gerenciador de senhas
  const situacao = eu.senha || {};
  $("motivo").textContent = textoMotivo(situacao);
  // Troca obrigatória: não há para onde voltar até trocar.
  $("voltar").hidden = Boolean(situacao.trocar);
  pintarRegras();
  form.elements.atual.focus();
}

form.addEventListener("input", pintarRegras);

form.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const atual = form.elements.atual.value;
  const nova = form.elements.nova.value;
  const aviso = $("aviso");
  aviso.className = "";
  if (!atual) { aviso.textContent = "Informe a senha atual."; return; }
  if (!senhaValida(nova)) { aviso.textContent = "A nova senha ainda não atende a todas as regras."; return; }
  if (nova !== form.elements.confirma.value) { aviso.textContent = "A confirmação não é igual à nova senha."; return; }
  if (nova === atual) { aviso.textContent = "A nova senha precisa ser diferente da atual."; return; }
  const botao = $("botao");
  botao.disabled = true;
  try {
    await usuarios.trocarSenha(eu.usuario, { senha_atual: atual, senha: nova });
  } catch (erro) {
    aviso.textContent = erro.status === 429 ? "Muitas tentativas. Aguarde alguns minutos." : erro.message;
    botao.disabled = false;
    return;
  }
  // A troca encerra as sessões antigas, inclusive esta: entra de novo.
  aviso.className = "ok";
  aviso.textContent = "Senha alterada. Entre de novo com a nova senha.";
  setTimeout(() => { location.href = "login.html"; }, 1500);
});

$("sair").addEventListener("click", async () => {
  try { await sair(); } catch (_) { /* sessão já encerrada */ }
  location.href = "login.html";
});

iniciar();

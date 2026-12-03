/* Identidade: login, logout e usuários. */
import { enviar, obter, remover, segmento, substituir } from "../nucleo/http.js";

export const entrar = (usuario, senha) => enviar("/login", { usuario, senha });
export const sair = () => enviar("/logout");

export const usuarios = {
  listar: () => obter("/usuarios"),
  criar: (dados) => enviar("/usuarios", dados),
  // PUT: o back só aceita PUT aqui (o api.js antigo mandava POST e recebia 404).
  // A própria senha: { senha_atual, senha }. A de outra pessoa (Admin): { senha }
  // ou {} para a Senha inicial padrão; fica provisória até o próximo acesso.
  trocarSenha: (nome, dados) => substituir("/usuarios/" + segmento(nome) + "/senha", dados || {}),
  alterar: (nome, dados) => substituir("/usuarios/" + segmento(nome), dados),
  remover: (nome) => remover("/usuarios/" + segmento(nome)),
};


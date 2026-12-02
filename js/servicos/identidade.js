/* Identidade: login, logout e usuários. */
import { enviar, obter, remover, segmento, substituir } from "../nucleo/http.js";

export const entrar = (usuario, senha) => enviar("/login", { usuario, senha });
export const sair = () => enviar("/logout");

export const usuarios = {
  listar: () => obter("/usuarios"),
  criar: (dados) => enviar("/usuarios", dados),
  // PUT: o back só aceita PUT aqui (o api.js antigo mandava POST e recebia 404).
  trocarSenha: (nome, senha) => substituir("/usuarios/" + segmento(nome) + "/senha", { senha }),
  alterar: (nome, dados) => substituir("/usuarios/" + segmento(nome), dados),
  remover: (nome) => remover("/usuarios/" + segmento(nome)),
};


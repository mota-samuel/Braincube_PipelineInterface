/* Configuração da instância (desenvolvedor) e reinício do serviço (admin). */
import { enviar, obter, substituir } from "../nucleo/http.js";

export const ler = () => obter("/configuracao");
export const salvar = (dados) => substituir("/configuracao", dados);
export const testar = (dados) => enviar("/configuracao/testar", dados);

// Suíte de testes do back (só desenvolvedor).
export const testes = {
  estado: () => obter("/configuracao/testes"),
  executar: () => enviar("/configuracao/testes"),
};

export const servico = {
  estado: () => obter("/servico"),
  reiniciar: () => enviar("/servico/reiniciar"),
};

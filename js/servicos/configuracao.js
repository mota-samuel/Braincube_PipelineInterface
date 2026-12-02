/* Configuração da instância (desenvolvedor) e reinício do serviço (admin). */
import { enviar, obter, substituir } from "../nucleo/http.js";

export const ler = () => obter("/configuracao");
export const salvar = (dados) => substituir("/configuracao", dados);
export const testar = (dados) => enviar("/configuracao/testar", dados);

export const servico = {
  estado: () => obter("/servico"),
  reiniciar: () => enviar("/servico/reiniciar"),
};

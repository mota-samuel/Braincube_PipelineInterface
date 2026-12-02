/* Painel: monta a tela. Cada módulo cuida de uma parte:
 *   contexto.js       estado do filtro e dos dados, atalhos e formatos
 *   vivo.js           conexão, execução ao vivo e tabela de jobs
 *   indicadores.js    cartões do dia
 *   graficos.js       execuções por dia, linha do tempo e durações
 *   execucoes.js      tabela de execuções do dia
 *   eventos.js        log com busca e nível
 *   carregamentos.js  busca na API, filtro de dia e atualização periódica
 */
import "../../componentes/tooltip.js";
import { iniciar } from "./carregamentos.js";

iniciar();

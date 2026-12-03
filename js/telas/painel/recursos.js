/* Cartão "Recursos do serviço": CPU e memória do processo do ETL. */
import { bytes, dataHora, numero, porcentagem } from "../../nucleo/formatos.js";
import { $, G } from "./contexto.js";

/* Textos do cartão a partir de GET /recursos. Sem DOM: usado nos testes. */
export function textosRecursos(d) {
  const r = d || {};
  const cpu = r.cpu_pct == null ? "–" : porcentagem(r.cpu_pct);
  const mem = bytes(r.memoria_bytes) || "–";
  const total = bytes(r.memoria_total_bytes);
  const partesMem = [];
  if (r.memoria_pct != null && total) partesMem.push(porcentagem(r.memoria_pct) + " dos " + total);
  if (r.maquina_memoria_pct != null) partesMem.push("máquina em " + numero(r.maquina_memoria_pct) + "%");
  const partesRodape = [];
  if (r.iniciado_em) partesRodape.push("No ar desde " + dataHora(r.iniciado_em));
  if (r.threads) partesRodape.push(numero(r.threads) + (r.threads === 1 ? " thread" : " threads"));
  return {
    cpu,
    cpuNota: r.nucleos ? "da máquina · " + r.nucleos + (r.nucleos === 1 ? " núcleo" : " núcleos") : "da máquina",
    mem,
    memNota: partesMem.join(" · ") || " ",
    rodape: partesRodape.join(" · "),
  };
}

export function pintarRecursos(d) {
  const t = textosRecursos(d);
  $("bloco-recursos").hidden = false;
  $("rec-cpu").textContent = t.cpu;
  $("rec-cpu-nota").textContent = t.cpuNota;
  $("rec-mem").textContent = t.mem;
  $("rec-mem-nota").textContent = t.memNota;
  $("rec-rodape").textContent = t.rodape;
  const hist = (d && d.historico) || [];
  // Largura fixa no desenho; o CSS estica para a coluna (a medida da tela
  // ainda não existe na primeira pintura).
  $("rec-cpu-spark").innerHTML = G.sparkline(hist.map((h) => h.cpu_pct), { largura: 220, altura: 40 });
  $("rec-mem-spark").innerHTML = G.sparkline(hist.map((h) => h.memoria_bytes), { largura: 220, altura: 40 });
}

/* Back sem a medição (404): o cartão continua escondido. */
export function esconderRecursos() {
  $("bloco-recursos").hidden = true;
}

/* Regras do texto de agendamento ("daily 08:00", "weekly tue 06:30",
 * "monthly 1 07:00", "every 30 minutes"): montar, decompor e descrever.
 * Puro (sem DOM): testado em test/unit/agendamento.test.mjs. */

export const DIAS = { mon: "segunda", tue: "terça", wed: "quarta", thu: "quinta", fri: "sexta", sat: "sábado", sun: "domingo" };

export function decomporSchedule(texto) {
  const t = String(texto || "").trim();
  let m;
  if ((m = t.match(/^daily\s+(\d{1,2}):(\d{2})$/i))) {
    return { tipo: "daily", hora: pad(m[1]) + ":" + m[2] };
  }
  if ((m = t.match(/^weekly\s+([a-z]{3})\s+(\d{1,2}):(\d{2})$/i))) {
    const dia = m[1].toLowerCase();
    return { tipo: "weekly", diaSemana: DIAS[dia] ? dia : "mon", hora: pad(m[2]) + ":" + m[3] };
  }
  if ((m = t.match(/^monthly\s+(\d{1,2})\s+(\d{1,2}):(\d{2})$/i))) {
    return { tipo: "monthly", diaMes: Number(m[1]), hora: pad(m[2]) + ":" + m[3] };
  }
  if ((m = t.match(/^every\s+(\d+)\s+minutes$/i))) {
    return { tipo: "every", intervalo: Number(m[1]) };
  }
  return { tipo: "daily", hora: "08:00", desconhecido: t };
}

export function pad(valor) {
  return String(valor).padStart(2, "0");
}

export function rotuloSchedule(texto) {
  const d = decomporSchedule(texto);
  if (d.desconhecido) return d.desconhecido;
  if (d.tipo === "daily") return "diário às " + d.hora;
  if (d.tipo === "weekly") return "toda " + DIAS[d.diaSemana] + " às " + d.hora;
  if (d.tipo === "monthly") return "dia " + d.diaMes + " de cada mês às " + d.hora;
  return "a cada " + d.intervalo + " min";
}

/* campos: { tipo, hora, diaSemana, diaMes, intervalo } como vêm do formulário. */
export function montarSchedule({ tipo, hora, diaSemana, diaMes, intervalo }) {
  if (tipo === "every") {
    const minutos = Number(intervalo);
    if (!Number.isInteger(minutos) || minutos < 1) {
      throw new Error("intervalo precisa ser um número inteiro de minutos maior ou igual a 1");
    }
    return "every " + minutos + " minutes";
  }

  if (!/^\d{2}:\d{2}$/.test(hora || "")) throw new Error("informe um horário válido");

  if (tipo === "daily") return "daily " + hora;
  if (tipo === "weekly") return "weekly " + diaSemana + " " + hora;

  const dia = Number(diaMes);
  if (!Number.isInteger(dia) || dia < 1 || dia > 31) {
    throw new Error("dia do mês precisa estar entre 1 e 31");
  }
  return "monthly " + dia + " " + hora;
}

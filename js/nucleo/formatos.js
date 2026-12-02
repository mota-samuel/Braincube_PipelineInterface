/* Formatos pt-BR usados em todas as telas (antes copiados em cada arquivo). */

/* "2026-12-01" ou "2026-12-01T10:00:00" -> "01/12/2026"; vazio -> padrão. */
export function dataBr(iso, vazio = "") {
  if (!iso) return vazio;
  return String(iso).slice(0, 10).split("-").reverse().join("/");
}

/* "2026-12-01" -> "01/12". */
export const diaMes = (iso) => (iso ? String(iso).slice(8, 10) + "/" + String(iso).slice(5, 7) : "");

/* ISO -> "01/12/26 10:00" (data e hora curtas do navegador). */
export function dataHora(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

export const numero = (valor, casas = 0) => (valor == null || Number.isNaN(Number(valor))
  ? "–"
  : Number(valor).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas }));

export const porcentagem = (valor) => (Math.round((Number(valor) || 0) * 10) / 10).toLocaleString("pt-BR") + "%";

/* 12345 -> "12,3 mil"; 2_500_000 -> "2,5 mi". */
export function compacto(valor) {
  const n = Number(valor) || 0;
  if (n >= 1e6) return (n / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mi";
  if (n >= 1e4) return (n / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mil";
  return n.toLocaleString("pt-BR");
}

/* Segundos legíveis: 9.5 -> "9,5 s"; 125 -> "2 min 5 s"; 3720 -> "1 h 2 min". */
export function duracao(segundos) {
  if (segundos == null || Number.isNaN(Number(segundos))) return "-";
  const s = Number(segundos);
  if (s < 60) return s.toFixed(1).replace(".", ",") + " s";
  const m = Math.floor(s / 60);
  if (m < 60) return m + " min " + Math.round(s % 60) + " s";
  return Math.floor(m / 60) + " h " + (m % 60) + " min";
}

/* Durações curtas com milissegundos: 0.045 -> "45 ms"; 2.8 -> "2,8 s". */
export function duracaoCurta(segundos) {
  if (segundos == null || Number.isNaN(Number(segundos))) return "-";
  const v = Number(segundos);
  if (v < 1) return numero(v * 1000) + " ms";
  if (v < 60) return numero(v, 1) + " s";
  return Math.floor(v / 60) + " min " + Math.round(v % 60) + " s";
}

/* Bytes: 512 -> "512 B"; 5120 -> "5,0 KB"; 46080 -> "45 KB"; 1258291 -> "1,2 MB". */
export function bytes(n) {
  if (n == null || Number.isNaN(Number(n))) return null;
  const v = Number(n);
  if (v < 1024) return numero(v) + " B";
  if (v < 1024 * 1024) return numero(v / 1024, v < 10 * 1024 ? 1 : 0) + " KB";
  if (v < 1024 * 1024 * 1024) return numero(v / 1024 / 1024, 1) + " MB";
  return numero(v / 1024 / 1024 / 1024, 2) + " GB";
}

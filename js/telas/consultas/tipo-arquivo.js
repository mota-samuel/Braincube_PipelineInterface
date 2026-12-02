/* Tipos do arquivo de saída. Sem DOM: usado pela tela e pelos testes. */

export const FORMATOS = ["csv", "tsv", "xlsx", "json", "xml", "parquet", "sql"];

export const ROTULOS = {
  csv: "CSV (.csv)",
  tsv: "TSV, separado por tabulação (.tsv)",
  xlsx: "Excel (.xlsx)",
  json: "JSON (.json)",
  xml: "XML (.xml)",
  parquet: "Parquet (.parquet)",
  sql: "SQL, CREATE e INSERT (.sql)",
};

// Para a janela "Salvar como" (File System Access API).
export const TIPOS_SALVAR = {
  csv: { description: "CSV", accept: { "text/csv": [".csv"] } },
  tsv: { description: "TSV", accept: { "text/tab-separated-values": [".tsv"] } },
  xlsx: { description: "Excel", accept: { "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"] } },
  json: { description: "JSON", accept: { "application/json": [".json"] } },
  xml: { description: "XML", accept: { "application/xml": [".xml"] } },
  parquet: { description: "Parquet", accept: { "application/octet-stream": [".parquet"] } },
  sql: { description: "SQL", accept: { "application/sql": [".sql"] } },
};

export function formatoDaExtensao(arquivo) {
  const nome = String(arquivo || "").split(/[\\/]/).pop();
  const ponto = nome.lastIndexOf(".");
  if (ponto < 0) return null;
  const ext = nome.slice(ponto + 1).toLowerCase();
  return FORMATOS.includes(ext) ? ext : null;
}

/* "Mensal/oee.csv" + "xlsx" -> "Mensal/oee.xlsx" (mesma regra do back). */
export function trocarExtensao(arquivo, formato) {
  const texto = String(arquivo || "");
  const corte = Math.max(texto.lastIndexOf("/"), texto.lastIndexOf("\\"));
  const pasta = texto.slice(0, corte + 1);
  let nome = texto.slice(corte + 1);
  if (!nome) return texto;
  if (formatoDaExtensao(nome)) nome = nome.slice(0, nome.lastIndexOf("."));
  return pasta + nome + "." + formato;
}

export function tamanhoLegivel(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10 * 1024 ? 1 : 0).replace(".", ",") + " KB";
  return (n / 1024 / 1024).toFixed(1).replace(".", ",") + " MB";
}

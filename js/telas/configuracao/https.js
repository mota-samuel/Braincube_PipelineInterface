/* Estado do HTTPS na seção "Servidor do painel": o que está valendo agora. */
import { dataBr } from "../../nucleo/formatos.js";

/* {texto, tipo: "ok" | "aviso" | "erro" | "neutro"} a partir de visao.servidor.https. */
export function estadoHttps(https) {
  const h = https || {};
  if (h.erro) {
    return { tipo: "erro", texto: "HTTPS configurado, mas o certificado não carregou: " + h.erro +
      ". O painel está em HTTP até isso ser corrigido." };
  }
  if (!h.ativo) return { tipo: "neutro", texto: "Sem certificado: o painel está em HTTP." };
  const c = h.certificado || {};
  const partes = ["HTTPS ativo", "certificado para " + (c.para || "?"),
    "válido até " + dataBr(c.valido_ate, "?")];
  let tipo = "ok";
  if (c.vencido) {
    tipo = "erro";
    partes.push("VENCIDO: peça um novo à TI");
  } else if (c.vence_logo) {
    tipo = "aviso";
    partes.push("vence em " + c.dias_restantes + (c.dias_restantes === 1 ? " dia" : " dias"));
  }
  if (c.autoassinado) {
    if (tipo === "ok") tipo = "aviso";
    partes.push("autoassinado: o navegador mostra um alerta de segurança");
  }
  return { tipo, texto: partes.join(" · ") };
}

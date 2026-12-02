import { renderResumoAvancado } from "./avancado.js";
import { state } from "./contexto.js";
/* Card "Histórico": quem criou, última alteração e alterações recentes. */
import { dataHora } from "../../nucleo/formatos.js";
import { criar, porId } from "../../nucleo/html.js";

const ACOES = {
  criou: "criou", editou: "editou", publicou: "publicou", moveu: "moveu para",
  "descartou o rascunho": "descartou o rascunho", excluiu: "excluiu",
};
const MOSTRAR = 8;

function descrever(r) {
  const acao = ACOES[r.acao] || r.acao;
  if (r.acao === "editou" && (r.campos || []).length) {
    const campos = r.campos.slice(0, 4).join(", ");
    return acao + ": " + campos + (r.campos.length > 4 ? " e mais " + (r.campos.length - 4) : "");
  }
  if (r.acao === "moveu") return acao + " " + (r.detalhe === "raiz" ? "a raiz" : r.detalhe || "");
  if (r.acao === "criou" && r.detalhe) return acao + " (" + r.detalhe + ")";
  return acao;
}

function linha(rotulo, registro, vazio) {
  const div = criar("div", "hist-linha");
  div.append(criar("span", "hist-rotulo", rotulo));
  if (!registro) {
    div.append(criar("span", "fraco", vazio));
    return div;
  }
  const valor = criar("span", "hist-valor");
  valor.append(criar("b", null, registro.usuario || "—"), document.createTextNode(" · " + dataHora(registro.ts)));
  div.append(valor);
  return div;
}

export function renderHistorico(h) {
  state.historico = h || null;
  renderResumoAvancado();
  const alvo = porId("historico");
  alvo.replaceChildren();
  if (!h) {
    alvo.append(criar("p", "fraco", "Abra uma consulta para ver o histórico."));
    return;
  }
  alvo.append(
    linha("Criada", h.criacao, h.anterior_ao_historico ? "antes do histórico" : "—"),
    linha("Alterada", h.ultima, "—"),
  );
  if (h.ultima) alvo.append(criar("p", "hist-oque", descrever(h.ultima)));

  const lista = (h.alteracoes || []).slice(0, MOSTRAR);
  if (lista.length) {
    const titulo = criar("p", "hist-sub", "Alterações recentes");
    const ol = criar("ol", "hist-lista");
    lista.forEach((r) => {
      const li = criar("li");
      li.append(criar("span", "hist-quando", dataHora(r.ts)), criar("b", null, r.usuario || "—"),
        criar("span", "hist-acao", descrever(r)));
      ol.append(li);
    });
    alvo.append(titulo, ol);
  } else if (h.anterior_ao_historico) {
    alvo.append(criar("p", "fraco hist-nota", "Esta consulta é anterior ao histórico: as próximas alterações aparecem aqui."));
  }
}

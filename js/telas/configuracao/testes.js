/* Cartão "Testes do sistema": roda a suíte do back no servidor e mostra o
 * resultado; enquanto roda, consulta o estado a cada INTERVALO_MS. */
import { testes } from "../../servicos/configuracao.js";
import { dataHora, duracao } from "../../nucleo/formatos.js";

const INTERVALO_MS = 2000;
const $ = (id) => document.getElementById(id);

function criar(tag, classe, texto) {
  const el = document.createElement(tag);
  if (classe) el.className = classe;
  if (texto != null) el.textContent = texto;
  return el;
}

const plural = (n, um, varios) => n + " " + (n === 1 ? um : varios);

/* Frase do estado. Exportada para os testes. */
export function resumo(r) {
  if (!r || r.situacao === "nunca") return "Nenhuma execução desde que o serviço iniciou.";
  if (r.situacao === "executando") {
    return "Executando os testes… iniciado às " + dataHora(r.inicio).slice(-5) + (r.usuario ? " por " + r.usuario : "") + ".";
  }
  const quando = (r.fim ? dataHora(r.fim) : "") + (r.usuario ? " por " + r.usuario : "");
  if (r.situacao === "erro") return "Os testes não rodaram: " + (r.erro || "erro desconhecido") + ". " + quando;
  const pulados = r.pulados ? ", " + plural(r.pulados, "pulado", "pulados") : "";
  const base = r.passaram + " de " + r.total + " passaram" + pulados + " em " + duracao(r.duracao_s) + " · " + quando;
  if (r.situacao === "ok") return "Tudo certo: " + base;
  const problemas = [r.falhas ? plural(r.falhas, "falha", "falhas") : "", r.erros ? plural(r.erros, "erro", "erros") : ""]
    .filter(Boolean).join(" e ");
  return problemas + ". " + base;
}

function pintar(r) {
  const estado = $("testes-estado");
  estado.textContent = resumo(r);
  estado.dataset.situacao = (r && r.situacao) || "nunca";
  const botao = $("btn-testes");
  const rodando = r && r.situacao === "executando";
  botao.disabled = rodando;
  botao.textContent = rodando ? "Executando…" : "Executar testes";

  const alvo = $("testes-falhas");
  alvo.replaceChildren();
  if (!r) return;
  (r.lista_falhas || []).forEach((f, i) => {
    const item = criar("details", "testes-falha");
    item.open = i < 3;
    const titulo = criar("summary");
    titulo.append(criar("span", "testes-tipo " + f.tipo, f.tipo), criar("b", "", f.teste),
      criar("span", "fraco", f.arquivo));
    item.append(titulo);
    if (f.mensagem) item.append(criar("p", "testes-msg", f.mensagem));
    if (f.detalhe) item.append(criar("pre", "testes-detalhe", f.detalhe));
    alvo.append(item);
  });
  if (r.falhas_omitidas) alvo.append(criar("p", "fraco", "e mais " + r.falhas_omitidas + " não listadas."));
  if (r.situacao === "erro" && r.saida) alvo.append(criar("pre", "testes-detalhe", r.saida));
}

let timer = null;

async function atualizar() {
  clearTimeout(timer);
  try {
    const r = await testes.estado();
    pintar(r);
    if (r.situacao === "executando") timer = setTimeout(atualizar, INTERVALO_MS);
  } catch (erro) {
    $("testes-estado").textContent = "Não foi possível ler o resultado dos testes: " + erro.message;
  }
}

export function ligarTestes() {
  $("btn-testes").addEventListener("click", async () => {
    $("btn-testes").disabled = true;
    try {
      pintar(await testes.executar());
      timer = setTimeout(atualizar, INTERVALO_MS);
    } catch (erro) {
      $("btn-testes").disabled = false;
      $("testes-estado").textContent = "Não foi possível iniciar os testes: " + erro.message;
    }
  });
  atualizar();
}

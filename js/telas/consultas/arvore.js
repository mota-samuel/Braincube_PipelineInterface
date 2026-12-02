/* Árvore de pastas da lista de consultas (até 3 níveis).
 *
 * Puro (sem DOM): recebe as pastas e as consultas como vêm da API e devolve
 * a árvore já ordenada, filtrada pela busca e com a contagem de cada pasta.
 * Testado em test/unit/arvore-consultas.test.mjs.
 */

const semAcento = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const porNome = (a, b) => a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base", numeric: true });

export const profundidade = (caminho) => (caminho ? caminho.split("/").length : 0);
export const nomeDaPasta = (caminho) => (caminho ? caminho.split("/").pop() : "");

/* "a/b/c" -> ["a", "a/b", "a/b/c"] */
export function ancestrais(caminho) {
  const partes = caminho ? caminho.split("/") : [];
  return partes.map((_, i) => partes.slice(0, i + 1).join("/"));
}

function no(caminho) {
  return { caminho, nome: nomeDaPasta(caminho), pastas: [], consultas: [], total: 0 };
}

/* pastas: ["Mensal", "Mensal/OEE"]; itens: [{nome, pasta, ...}]; termo: busca. */
export function montarArvore(pastas, itens, termo = "") {
  const nos = new Map([["", no("")]]);
  const garantir = (caminho) => {
    for (const c of ancestrais(caminho)) {
      if (!nos.has(c)) {
        const novo = no(c);
        nos.set(c, novo);
        const pai = c.includes("/") ? c.slice(0, c.lastIndexOf("/")) : "";
        nos.get(pai).pastas.push(novo);
      }
    }
    return nos.get(caminho);
  };
  (pastas || []).forEach(garantir);

  const busca = semAcento(termo).trim();
  (itens || []).forEach((item) => {
    const pasta = item.pasta || "";
    const casaPasta = busca && ancestrais(pasta).some((c) => semAcento(nomeDaPasta(c)).includes(busca));
    if (busca && !semAcento(item.nome).includes(busca) && !casaPasta) return;
    garantir(pasta).consultas.push(item);
  });

  const fechar = (n) => {
    n.pastas.forEach(fechar);
    n.total = n.consultas.length + n.pastas.reduce((s, p) => s + p.total, 0);
    if (busca) n.pastas = n.pastas.filter((p) => p.total > 0 || semAcento(p.nome).includes(busca));
    n.pastas.sort(porNome);
    n.consultas.sort(porNome);
  };
  const raiz = nos.get("");
  fechar(raiz);
  return raiz;
}

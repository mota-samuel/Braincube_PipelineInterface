/* Regras de senha, iguais às do back (identidade/dominio/politica_senha.py),
 * para a tela mostrar o que falta enquanto a pessoa digita. Quem decide é o back. */
export const REGRAS = [
  { id: "tamanho", texto: "ao menos 8 caracteres", ok: (s) => s.length >= 8 },
  { id: "minuscula", texto: "uma letra minúscula", ok: (s) => /[a-zà-ÿ]/.test(s) },
  { id: "maiuscula", texto: "uma letra maiúscula", ok: (s) => /[A-ZÀ-Þ]/.test(s) },
  { id: "numero", texto: "um número", ok: (s) => /\d/.test(s) },
  // Símbolo: o que não é letra, número nem espaço (o sublinhado conta).
  { id: "simbolo", texto: "um símbolo (como @ # ! ?)", ok: (s) => /[^\p{L}\p{N}_\s]|_/u.test(s) },
];

export function avaliarSenha(senha) {
  const texto = typeof senha === "string" ? senha : "";
  return REGRAS.map((r) => ({ id: r.id, texto: r.texto, ok: r.ok(texto) }));
}

export const senhaValida = (senha) => avaliarSenha(senha).every((r) => r.ok);

/* Frase do motivo da troca, para a tela de senha e o menu. */
export function textoMotivo(situacao) {
  const s = situacao || {};
  if (s.motivo === "primeiro_acesso") return "Primeiro acesso: defina a sua senha para continuar.";
  if (s.motivo === "expirada") return "Sua senha venceu. Defina uma nova para continuar.";
  if (s.dias_restantes != null) {
    return "Sua senha vale por mais " + s.dias_restantes + (s.dias_restantes === 1 ? " dia." : " dias.");
  }
  return "Defina uma nova senha.";
}

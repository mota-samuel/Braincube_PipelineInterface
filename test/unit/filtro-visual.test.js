// Conversão entre o JSON de filtro da API do Braincube e o editor visual.
const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { carregar } = require("./carregar");

const FV = carregar("js/filtro-visual.js").FiltroVisual;
const ida = (f) => FV.paraFiltro(FV.paraArvore(f));
const gera = (op, textos, variavel = "Timestamp — mb15/d1500002") =>
  FV.paraFiltro({ tipo: "grupo", comb: "AND", itens: [{ tipo: "cond", variavel, op, textos }] });

// Formatos usados pelas consultas de produção.
const REAIS = {
  diario: { AND: [{ NOTNULL: ["mb15/d1500191"] }, { BETWEEN: ["mb15/d1500002", "{window.start}", "{window.end}"] }] },
  mensal: { AND: [{ NOTNULL: ["mb15/d1500218"] }, { BETWEEN: ["mb15/d1500002", "{window.start}", "{window.end}"] }] },
  perdas: { BETWEEN: ["mb16/d1600003", "{window.start}", "{window.end}"] },
  vazio: {},
};

describe("ida e volta sem perda", () => {
  for (const [nome, filtro] of Object.entries(REAIS)) {
    test(`filtro ${nome}`, () => {
      const r = ida(filtro);
      assert.deepEqual(r.erros, []);
      assert.deepEqual(r.filtro, filtro);
    });
  }

  const doc = [
    { EQUALS: ["mb/d1", ["discret"]] }, { EQUALS: ["mb/d3", 2] }, { EQUALS: ["mb/d1", true] },
    { EQUALS: ["mb/d1", "mb/d2"] }, { EQUALS: ["mb/d6", "20160111_100037"] },
    { NOT: [{ EQUALS: ["mb200/d20000314", ["discret"]] }] },
    { GREAT: ["mb/d1", 2] }, { GREAT_EQUALS: ["mb/d1", "mb/d2"] }, { LESS: ["mb/d1", 2.5] },
    { LESS_EQUALS: ["mb/d1", 2] }, { BETWEEN: ["mb/d2", 1, 2] },
    { BETWEEN: ["mb/d4", "20160111_100000", "20160111_100100"] },
    { IN: ["mb/d3", ["discret1", "discret2", "discret3"]] }, { NOT: [{ IN: ["mb/d3", ["a"]] }] },
    { NULL: ["mb/d3"] }, { NOTNULL: ["mb/d3"] },
    { OR: [{ NULL: ["mb/d1"] }, { OR: [{ NULL: ["mb/d2"] }, { NULL: ["mb/d3"] }] }] },
    { AND: [{ NOTNULL: ["mb/d1"] }, { OR: [{ EQUALS: ["mb/d2", ["x"]] }, { GREAT: ["mb/d3", 5] }] }] },
  ];
  for (const filtro of doc) {
    test(`exemplo da documentação ${JSON.stringify(filtro)}`, () => {
      assert.deepEqual(ida(filtro).filtro, filtro);
    });
  }
});

describe("leitura da árvore", () => {
  test("filtro diário vira 2 condições com a janela de datas", () => {
    const a = FV.paraArvore(REAIS.diario);
    assert.equal(a.comb, "AND");
    assert.equal(a.itens.length, 2);
    assert.equal(a.itens[1].op, "BETWEEN");
    assert.deepEqual(a.itens[1].textos, ["início da janela", "fim da janela"]);
  });

  test("NOT sem lista é lido e gerado na forma com lista", () => {
    assert.deepEqual(ida({ NOT: { EQUALS: ["mb/d1", ["x"]] } }).filtro, { NOT: [{ EQUALS: ["mb/d1", ["x"]] }] });
  });

  test("AND com 3 condições vira cadeia de dois em dois", () => {
    assert.deepEqual(ida({ AND: [{ NULL: ["mb/d1"] }, { NULL: ["mb/d2"] }, { NULL: ["mb/d3"] }] }).filtro,
      { AND: [{ NULL: ["mb/d1"] }, { AND: [{ NULL: ["mb/d2"] }, { NULL: ["mb/d3"] }] }] });
  });

  test("contar condições", () => {
    assert.equal(FV.contar(REAIS.diario), 2);
    assert.equal(FV.contar({}), 0);
    assert.equal(FV.contar({ PLUS: [1] }), null);
  });
});

describe("filtros que o editor visual não representa (abrem no modo JSON)", () => {
  const casos = [
    { PLUS: [1, 2] }, { NOT: "mb/d1" }, { AND: ["mb/d1", "mb/d2"] }, { EQUALS: ["mb/d1", "texto solto"] },
    { BETWEEN: ["mb/d1", 1] }, { NOT: [{ AND: [{ NULL: ["mb/d1"] }, { NULL: ["mb/d2"] }] }] },
    { GREAT: ["mb/d1", [1]] }, { IN: ["mb/d1", ["a;b"]] }, [], "texto", 5,
  ];
  for (const filtro of casos) {
    test(JSON.stringify(filtro), () => assert.equal(FV.paraArvore(filtro), null));
  }
});

describe("texto digitado vira valor da API", () => {
  test("data pt-BR e fim da janela", () => {
    assert.deepEqual(gera("BETWEEN", ["01/12/2026 08:30", "fim da janela"]).filtro,
      { BETWEEN: ["mb15/d1500002", "20261201_083000", "{window.end}"] });
  });
  test("data sem hora", () => {
    assert.deepEqual(gera("GT", ["5/1/2026"]).filtro, { GREAT: ["mb15/d1500002", "20260105_000000"] });
  });
  test("número com vírgula", () => {
    assert.deepEqual(gera("GT", ["2,5"]).filtro, { GREAT: ["mb15/d1500002", 2.5] });
  });
  test("número negativo e booleano", () => {
    assert.deepEqual(gera("LT", ["-3"]).filtro, { LESS: ["mb15/d1500002", -3] });
    assert.deepEqual(gera("EQ", ["verdadeiro"]).filtro, { EQUALS: ["mb15/d1500002", true] });
  });
  test("texto em igual vira valor discreto", () => {
    assert.deepEqual(gera("EQ", ["Linha J"]).filtro, { EQUALS: ["mb15/d1500002", ["Linha J"]] });
  });
  test("lista separada por ; com espaços", () => {
    assert.deepEqual(gera("NOTIN", ["A; B ;C"]).filtro, { NOT: [{ IN: ["mb15/d1500002", ["A", "B", "C"]] }] });
  });
  test("variável escolhida pelo nome usa só o código", () => {
    assert.deepEqual(gera("NOTNULL", [], "OEE - Mensal - Linha O — mb15/d1500218").filtro,
      { NOTNULL: ["mb15/d1500218"] });
  });
});

describe("condição incompleta gera erro, nunca filtro pela metade", () => {
  const casos = [
    ["EQ", [""], "Timestamp — mb15/d1500002", "informe o valor"],
    ["NOTNULL", [], "", "escolha a variável"],
    ["NOTNULL", [], "Timestamp", "variável não reconhecida"],
    ["BETWEEN", ["32/13/2026", "fim da janela"], undefined, "data inválida: 32/13/2026"],
    ["IN", [" ; "], undefined, "informe ao menos um valor"],
  ];
  for (const [op, textos, variavel, mensagem] of casos) {
    test(`${op} ${JSON.stringify(textos)} → ${mensagem}`, () => {
      const r = gera(op, textos, variavel);
      assert.equal(r.erros.length, 1);
      assert.equal(r.erros[0].mensagem, mensagem);
      assert.deepEqual(r.filtro, {});
    });
  }
  test("texto que não é número nem data em comparação", () => {
    assert.equal(gera("GT", ["abc"]).erros.length, 1);
  });
  test("grupo vazio aninhado acusa erro", () => {
    const r = FV.paraFiltro({ tipo: "grupo", comb: "AND", itens: [{ tipo: "grupo", comb: "OR", itens: [] }] });
    assert.equal(r.erros[0].mensagem, "grupo sem condições");
  });
});

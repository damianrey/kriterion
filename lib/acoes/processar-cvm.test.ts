import { describe, expect, it } from "vitest";
import base from "@/data/acoes.json";
import {
  acoesEquivalentes,
  calcularFundamentos,
  ehSeguradora,
  lerCotahist,
  lerCsv,
  problemaNaBase,
  resolverAcoes,
  type Demonstracoes,
  type Linha,
} from "./processar-cvm";

function linha(
  conta: string,
  descricao: string,
  valor: number,
  extra: Partial<Linha> = {},
): Linha {
  return {
    CD_CONTA: conta,
    DS_CONTA: descricao,
    VL_CONTA: String(valor),
    ORDEM_EXERC: "ÚLTIMO",
    ESCALA_MOEDA: "MIL",
    DT_REFER: "2025-12-31",
    DT_INI_EXERC: "2025-01-01",
    DT_FIM_EXERC: "2025-12-31",
    VERSAO: "1",
    ...extra,
  };
}

describe("ehSeguradora", () => {
  const setor = "Seguradoras e Corretoras";

  it("reconhece seguradoras, não corretoras", () => {
    expect(ehSeguradora(setor, "PORTO SEGURO S.A.")).toBe(true);
    expect(ehSeguradora(setor, "CAIXA SEGURIDADE PARTICIPAÇÕES S.A.")).toBe(true);
    expect(ehSeguradora(setor, "QUALICORP CONSULTORIA E CORRETORA DE SEGUROS S.A.")).toBe(false);
    expect(ehSeguradora(setor, "WIZ CO PARTICIPAÇÕES E CORRETAGEM DE SEGUROS S.A.")).toBe(false);
  });

  it("ignora outros setores", () =>
    expect(ehSeguradora("Comércio", "SEGURANÇA LTDA")).toBe(false));
});

describe("problemaNaBase", () => {
  const tickers = Array.from({ length: 200 }, (_, i) => `ACAO${i}`);

  it("aceita uma base normal", () =>
    expect(problemaNaBase(tickers, 239, ["ACAO0"])).toBeNull());
  it("recusa base sem ação obrigatória", () =>
    expect(problemaNaBase(tickers, 239, ["PETR4"])).toContain("PETR4"));
  it("recusa base pequena demais", () =>
    expect(problemaNaBase(tickers.slice(0, 100), 0, [])).toContain("100"));
  it("recusa queda brusca frente à base anterior", () =>
    expect(problemaNaBase(tickers, 300, [])).toContain("caiu"));
});

const LUCRO = "Lucro/Prejuízo Consolidado do Período";
const ITR = { DT_REFER: "2026-06-30", DT_INI_EXERC: "2026-01-01", DT_FIM_EXERC: "2026-06-30" };
const ITR_ANTERIOR = {
  DT_REFER: "2026-06-30",
  ORDEM_EXERC: "PENÚLTIMO",
  DT_INI_EXERC: "2025-01-01",
  DT_FIM_EXERC: "2025-06-30",
};

function empresaComum(parcial: Partial<Demonstracoes> = {}): Demonstracoes {
  return {
    dfpDre: [
      linha("3.01", "Receita de Venda de Bens e/ou Serviços", 10_000),
      linha("3.05", "Resultado Antes do Resultado Financeiro e dos Tributos", 2_000),
      linha("3.11", LUCRO, 1_100),
      linha("3.11.01", "Atribuído a Sócios da Empresa Controladora", 1_000),
      linha("3.11.02", "Atribuído a Sócios Não Controladores", 100),
      linha("3.99.01.01", "ON", 2),
    ],
    itrDre: [
      linha("3.01", "Receita", 6_000, ITR),
      linha("3.01", "Receita", 5_000, ITR_ANTERIOR),
      linha("3.05", "EBIT", 1_500, ITR),
      linha("3.05", "EBIT", 1_000, ITR_ANTERIOR),
      linha("3.11.01", "Atribuído a Sócios da Empresa Controladora", 800, ITR),
      linha("3.11.01", "Atribuído a Sócios da Empresa Controladora", 500, ITR_ANTERIOR),
    ],
    bpa: [
      linha("1.01.01", "Caixa e Equivalentes", 300, { DT_REFER: "2026-06-30" }),
      linha("1.01.02", "Aplicações Financeiras", 200, { DT_REFER: "2026-06-30" }),
    ],
    bpp: [
      linha("2.01.04", "Empréstimos e Financiamentos", 400, { DT_REFER: "2026-06-30" }),
      linha("2.02.01", "Empréstimos e Financiamentos", 1_100, { DT_REFER: "2026-06-30" }),
      linha("2.03", "Patrimônio Líquido Consolidado", 5_000, { DT_REFER: "2026-06-30" }),
      linha("2.03", "Patrimônio Líquido Consolidado", 4_500),
    ],
    dfc: [
      linha("6.03.04", "Dividendos pagos", -300),
      linha("6.03.05", "Dividendos pagos a não controladores", -50),
    ],
    dva: [],
    ...parcial,
  };
}

function banco(): Demonstracoes {
  return {
    dfpDre: [
      linha("3.01", "Receitas da Intermediação Financeira", 10_000),
      linha("3.09", LUCRO, 1_000),
      linha("3.99", "Lucro por Ação (R$/Ação)", 2),
    ],
    itrDre: [],
    bpa: [],
    // Armadilha real: em bancos, 2.03 não é o patrimônio.
    bpp: [
      linha("2.03", "Provisões", 99_999),
      linha("2.08", "Patrimônio Líquido Consolidado", 5_000),
    ],
    dfc: [],
    dva: [],
  };
}

describe("resolverAcoes", () => {
  it("mantém a quantidade quando já está em unidades", () => {
    expect(resolverAcoes(1_000_000, 2_000_000, 2, 10, 1e7)).toBe(1_000_000);
  });

  it("multiplica por mil quando a CVM informa em milhares", () => {
    expect(resolverAcoes(1_000, 2_000_000, 2, 10, 1e7)).toBe(1_000_000);
  });

  it("recusa quando nenhuma escala bate com o LPA publicado", () => {
    expect(resolverAcoes(1_000_000, 2_000_000, 500, 10, 1e7)).toBeNull();
  });

  it("sem LPA, usa a escala de valor de mercado plausível", () => {
    expect(resolverAcoes(7_500_000, 1e10, null, 30, 1.1e11)).toBe(7_500_000_000);
  });

  it("sem LPA e com as duas escalas plausíveis, não adivinha", () => {
    expect(resolverAcoes(1_000_000, 1e7, null, 10, 2e8)).toBeNull();
  });
});

describe("acoesEquivalentes", () => {
  const cotacoes = [
    { ticker: "XXXX3", preco: 10, volume: 100 },
    { ticker: "XXXX4", preco: 8, volume: 900 },
    { ticker: "XXXX5", preco: 5, volume: 10 },
  ];

  it("soma o valor de cada classe ao preço dela", () => {
    // 100 ON a 10 + 100 PN a 8 = 1.800; na PN (R$ 8), são 225 ações; na ON (R$ 10), 180.
    expect(acoesEquivalentes(200, 100, 100, cotacoes, 8)).toBeCloseTo(225);
    expect(acoesEquivalentes(200, 100, 100, cotacoes, 10)).toBeCloseTo(180);
  });

  it("mantém a escala informada (milhares) ao proporcionar", () => {
    expect(acoesEquivalentes(200_000, 100, 100, cotacoes, 8)).toBeCloseTo(225_000);
  });

  it("usa a PN mais líquida e ignora a menos negociada", () => {
    expect(acoesEquivalentes(200, 100, 100, cotacoes, 8)).toBeCloseTo(225);
  });

  it("mantém o total quando só há uma classe de ação", () => {
    expect(acoesEquivalentes(200, 200, 0, cotacoes.slice(0, 1), 10)).toBe(200);
    expect(acoesEquivalentes(200, 0, 200, cotacoes.slice(1, 2), 8)).toBe(200);
  });

  it("mantém o total quando uma das classes não tem cotação", () => {
    expect(acoesEquivalentes(200, 100, 100, cotacoes.slice(1), 8)).toBe(200);
  });
});

describe("calcularFundamentos", () => {
  it("usa o lucro da controladora, nunca o de não controladores", () => {
    expect(calcularFundamentos(empresaComum(), 650, 20)?.lucro12m).toBe(1_300_000);
  });

  it("calcula 12 meses: ano fechado + acumulado atual − acumulado anterior", () => {
    const f = calcularFundamentos(empresaComum(), 650, 20)!;
    expect(f.receita12m).toBe(11_000_000);
    expect(f.ebit12m).toBe(2_500_000);
  });

  it("sem ITR, usa o ano fechado", () => {
    const f = calcularFundamentos(empresaComum({ itrDre: [] }), 500, 20)!;
    expect(f.lucro12m).toBe(1_000_000);
  });

  it("usa o saldo mais recente e a dívida líquida de caixa e aplicações", () => {
    const f = calcularFundamentos(empresaComum(), 650, 20)!;
    expect(f.patrimonio).toBe(5_000_000);
    expect(f.dataBalanco).toBe("2026-06-30");
    expect(f.dividaLiquida).toBe(1_000_000);
  });

  it("tira os não controladores do patrimônio, já que o lucro é só do controlador", () => {
    const f = calcularFundamentos(
      empresaComum({
        bpp: [
          linha("2.03", "Patrimônio Líquido Consolidado", 5_000, { DT_REFER: "2026-06-30" }),
          linha("2.03.01", "Capital Social Realizado", 3_000, { DT_REFER: "2026-06-30" }),
          linha("2.03.09", "Participação dos Acionistas Não Controladores", 800, {
            DT_REFER: "2026-06-30",
          }),
        ],
      }),
      650,
      20,
    )!;
    expect(f.patrimonio).toBe(4_200_000);
  });

  it("dividendos ignoram não controladores", () => {
    expect(calcularFundamentos(empresaComum(), 650, 20)?.dividendosAno).toBe(300_000);
  });

  it("sem linha no fluxo de caixa, usa a DVA", () => {
    const f = calcularFundamentos(
      empresaComum({
        dfc: [],
        dva: [
          linha("7.08.04.01", "Juros sobre o Capital Próprio", 120),
          linha("7.08.04.02", "Dividendos", 80),
          linha("7.08.04.04", "Part. Não Controladores nos Lucros Retidos", 30),
        ],
      }),
      650,
      20,
    )!;
    expect(f.dividendosAno).toBe(200_000);
  });

  it("em bancos, acha o patrimônio pelo nome e marca como financeira", () => {
    const f = calcularFundamentos(banco(), 500, 20)!;
    expect(f.patrimonio).toBe(5_000_000);
    expect(f.financeiro).toBe(true);
    expect(f.dividaLiquida).toBeNull();
    expect(f.ebit12m).toBeNull();
  });

  it("descarta valor de mercado absurdo em vez de exibi-lo", () => {
    expect(calcularFundamentos(empresaComum(), 650, 20_000_000)).toBeNull();
  });

  it("descarta quem não tem patrimônio identificado", () => {
    expect(calcularFundamentos(empresaComum({ bpp: [] }), 650, 20)).toBeNull();
  });
});

describe("leitura de arquivos", () => {
  it("lê CSV com separador ponto e vírgula", () => {
    expect(lerCsv("A;B\r\n1;2\r\n")).toEqual([{ A: "1", B: "2" }]);
  });

  it("lê posições fixas do COTAHIST e ignora o que não é lote padrão à vista", () => {
    const registro = (bdi: string, mercado: string) =>
      `01${"20261030"}${bdi}${"WEGE3".padEnd(12)}${mercado}`.padEnd(108, " ") +
      "0000000004836".padEnd(62, " ") +
      "000000082202879000";
    const cotacoes = lerCotahist(
      [registro("02", "010"), registro("96", "020").replace("WEGE3", "WEGE4")].join("\n"),
    );
    expect(cotacoes.size).toBe(1);
    expect(cotacoes.get("WEGE3")).toMatchObject({ preco: 48.36, volume: 822028790 });
  });
});

describe("base gerada em data/acoes.json", () => {
  const { acoes } = base;

  it("tem as ações mais negociadas e tickers únicos", () => {
    const tickers = acoes.map(({ t }) => t);
    expect(new Set(tickers).size).toBe(tickers.length);
    for (const ticker of ["PETR4", "VALE3", "ITUB4", "WEGE3", "BBAS3"]) {
      expect(tickers).toContain(ticker);
    }
  });

  it("não tem preço, contagem de ações ou valor de mercado absurdos", () => {
    for (const { preco, acoes: quantidade, patrimonio } of acoes) {
      expect(preco).toBeGreaterThan(0);
      expect(quantidade).toBeGreaterThan(0);
      if (patrimonio > 0) {
        const razao = (preco * quantidade) / patrimonio;
        expect(razao).toBeGreaterThan(0.02);
        expect(razao).toBeLessThan(50);
      }
    }
  });
});

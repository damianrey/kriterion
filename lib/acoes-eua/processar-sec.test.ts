import { describe, expect, it } from "vitest";
import base from "@/data/acoes-eua.json";
import { rotuloDoSic } from "@/config/setores-acoes-eua";
import {
  calcularFundamentosSec,
  dividaBruta,
  lerFalhasDeEntrega,
  mesclarFatos,
  problemaNaDataDosPrecos,
  quantidadeDeAcoes,
  saiDaBase,
  simboloNasFalhas,
  somar12Meses,
  valorDeMercadoPlausivel,
  type Contas,
  type Fato,
  type FatosEmpresa,
} from "./processar-sec";

const fato = (val: number, end: string, start?: string, form = "10-Q", filed = end): Fato => ({
  val,
  end,
  start,
  form,
  filed,
});

const usd = (fatos: Fato[]) => ({ units: { USD: fatos } });

/** Ano fechado em dezembro de 2025 e seis meses de 2026. */
const LUCRO: Fato[] = [
  fato(100, "2025-12-31", "2025-01-01", "10-K"),
  fato(70, "2026-06-30", "2026-01-01"),
  fato(30, "2026-06-30", "2026-04-01"),
  fato(50, "2025-06-30", "2025-01-01"),
  fato(25, "2025-06-30", "2025-04-01"),
];

const DATA = "2026-06-30";

function empresa(parcial: Contas = {}, dei: Contas = {}): FatosEmpresa {
  return {
    "us-gaap": {
      NetIncomeLoss: usd(LUCRO),
      OperatingIncomeLoss: usd(LUCRO.map((f) => ({ ...f, val: f.val * 2 }))),
      Revenues: usd(LUCRO.map((f) => ({ ...f, val: f.val * 10 }))),
      StockholdersEquity: usd([fato(1_000, DATA)]),
      CashAndCashEquivalentsAtCarryingValue: usd([fato(50, DATA)]),
      LongTermDebtNoncurrent: usd([fato(300, DATA)]),
      LongTermDebtCurrent: usd([fato(20, DATA)]),
      PaymentsOfDividends: usd(LUCRO.map((f) => ({ ...f, val: f.val / 2 }))),
      ...parcial,
    },
    dei: {
      EntityCommonStockSharesOutstanding: { units: { shares: [fato(500, "2026-07-20")] } },
      ...dei,
    },
  };
}

describe("somar12Meses", () => {
  it("soma o ano fechado e troca o acumulado anterior pelo atual", () => {
    expect(somar12Meses(LUCRO)).toEqual({ valor: 120, fim: DATA });
  });

  it("sem acumulado do ano, usa o ano fechado", () => {
    expect(somar12Meses(LUCRO.slice(0, 1))).toEqual({ valor: 100, fim: "2025-12-31" });
  });

  it("sem o acumulado de comparação, não mistura períodos", () => {
    expect(somar12Meses(LUCRO.slice(0, 3))).toEqual({ valor: 100, fim: "2025-12-31" });
  });

  it("aceita anos de 52 ou 53 semanas", () => {
    const fatos = [
      fato(100, "2025-12-28", "2024-12-30", "10-K"),
      fato(40, "2026-03-29", "2025-12-29"),
      fato(30, "2025-03-30", "2024-12-30"),
    ];
    expect(somar12Meses(fatos)).toEqual({ valor: 110, fim: "2026-03-29" });
  });
});

describe("calcularFundamentosSec", () => {
  const f = calcularFundamentosSec(empresa(), 3571, "2026-10-31")!;

  it("calcula os doze meses de cada linha", () => {
    expect(f.lucro12m).toBe(120);
    expect(f.ebit12m).toBe(240);
    expect(f.receita12m).toBe(1_200);
  });

  it("usa os dividendos do último ano fechado", () => {
    expect(f.dividendosAno).toBe(50);
  });

  it("calcula a dívida líquida com as parcelas circulante e não circulante", () => {
    expect(f.dividaLiquida).toBe(270);
  });

  it("em empresas financeiras, não usa dívida nem EBIT", () => {
    const banco = calcularFundamentosSec(empresa(), 6021, "2026-10-31")!;
    expect(banco.financeiro).toBe(true);
    expect(banco.dividaLiquida).toBeNull();
    expect(banco.ebit12m).toBeNull();
  });

  it("descarta receita parcial, menor que o lucro", () => {
    const g = calcularFundamentosSec(
      empresa({ Revenues: usd(LUCRO.map((x) => ({ ...x, val: x.val / 2 }))) }),
      3571,
      "2026-10-31",
    )!;
    expect(g.receita12m).toBeNull();
  });

  it("sem EBIT, recompõe a partir do lucro antes do IR e dos juros", () => {
    const g = calcularFundamentosSec(
      empresa({
        OperatingIncomeLoss: undefined,
        IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest:
          usd(LUCRO),
        InterestExpense: usd(LUCRO.map((x) => ({ ...x, val: x.val / 10 }))),
      }),
      2911,
      "2026-10-31",
    )!;
    expect(g.ebit12m).toBeCloseTo(132);
  });

  it("sem conta de dívida, não finge que a empresa não deve", () => {
    const g = calcularFundamentosSec(
      empresa({ LongTermDebtNoncurrent: undefined, LongTermDebtCurrent: undefined }),
      3571,
      "2026-10-31",
    )!;
    expect(g.dividaLiquida).toBeNull();
  });

  it("sem conta de dividendos, assume que não pagou", () => {
    const g = calcularFundamentosSec(empresa({ PaymentsOfDividends: undefined }), 3571, "2026-10-31")!;
    expect(g.dividendosAno).toBe(0);
  });

  it("usa dividendo por ação quando não há o total pago", () => {
    const g = calcularFundamentosSec(
      empresa({
        PaymentsOfDividends: undefined,
        CommonStockDividendsPerShareDeclared: {
          units: { "USD/shares": [fato(2, "2025-12-31", "2025-01-01", "10-K")] },
        },
      }),
      3571,
      "2026-10-31",
    )!;
    expect(g.dividendosAno).toBe(1_000);
  });

  it("ignora dividendos de um ano fechado antigo demais para o balanço", () => {
    // Pagou só em 2023: o último 10-K sem a conta deixou de contar, e o balanço é de 2026.
    const antigo = (f: Fato) => ({ ...f, start: "2023-01-01", end: "2023-12-31", filed: "2023-12-31" });
    const g = calcularFundamentosSec(
      empresa({ PaymentsOfDividends: usd([antigo(fato(50, "2023-12-31", "2023-01-01", "10-K"))]) }),
      3571,
      "2026-10-31",
    )!;
    expect(g.dividendosAno).toBe(0);
  });

  it("recusa balanço antigo demais", () => {
    expect(calcularFundamentosSec(empresa(), 3571, "2027-12-31")).toBeNull();
  });

  it("ignora relatórios estrangeiros e fatos sem formulário americano", () => {
    const fatos = empresa({ NetIncomeLoss: usd(LUCRO.map((x) => ({ ...x, form: "20-F" }))) });
    expect(calcularFundamentosSec(fatos, 3571, "2026-10-31")).toBeNull();
  });

  it("um relatório corrigido vence o original", () => {
    const fatos = empresa({
      NetIncomeLoss: usd([
        ...LUCRO,
        fato(90, "2025-12-31", "2025-01-01", "10-K/A", "2026-08-01"),
      ]),
    });
    expect(calcularFundamentosSec(fatos, 3571, "2026-10-31")?.lucro12m).toBe(110);
  });
});

describe("dividaBruta", () => {
  const contas = (extra: Contas) => empresa(extra)["us-gaap"];

  it("não soma a parcela circulante a uma conta que já é total", () => {
    expect(dividaBruta(contas({ LongTermDebt: usd([fato(320, DATA)]) }), DATA)).toBe(320);
  });

  it("soma papéis de curto prazo", () => {
    expect(dividaBruta(contas({ CommercialPaper: usd([fato(5, DATA)]) }), DATA)).toBe(325);
  });

  it("não repete a parcela circulante já contida em DebtCurrent", () => {
    // DebtCurrent (30) = parcela circulante (20) + empréstimos de curto prazo (10).
    expect(dividaBruta(contas({ DebtCurrent: usd([fato(30, DATA)]) }), DATA)).toBe(330);
    // Com LongTermDebt (já inclui os 20 circulantes), DebtCurrent não entra de novo.
    expect(
      dividaBruta(
        contas({ LongTermDebt: usd([fato(320, DATA)]), DebtCurrent: usd([fato(30, DATA)]) }),
        DATA,
      ),
    ).toBe(320);
    expect(
      dividaBruta(
        contas({
          LongTermDebt: usd([fato(320, DATA)]),
          DebtCurrent: usd([fato(30, DATA)]),
          ShortTermBorrowings: usd([fato(10, DATA)]),
        }),
        DATA,
      ),
    ).toBe(330);
  });

  it("não soma nada à dívida combinada de curto e longo prazo", () => {
    expect(
      dividaBruta(
        contas({
          DebtLongtermAndShorttermCombinedAmount: usd([fato(400, DATA)]),
          ShortTermBorrowings: usd([fato(10, DATA)]),
          DebtCurrent: usd([fato(30, DATA)]),
        }),
        DATA,
      ),
    ).toBe(400);
  });

  it("aceita a nota anual, mas não um saldo antigo demais", () => {
    expect(
      dividaBruta(contas({ LongTermDebtNoncurrent: usd([fato(300, "2025-12-31")]) }), DATA),
    ).toBe(320);
    expect(
      dividaBruta(
        { LongTermDebtNoncurrent: usd([fato(300, "2024-12-31")]) },
        DATA,
      ),
    ).toBeNull();
  });
});

describe("quantidadeDeAcoes", () => {
  const media = {
    WeightedAverageNumberOfDilutedSharesOutstanding: {
      units: { shares: [fato(1_000, DATA, "2026-04-01")] },
    },
  };

  it("usa a capa do relatório quando é recente e coerente", () => {
    expect(quantidadeDeAcoes(empresa(), DATA)).toBe(500);
  });

  it("com capa antiga, usa a média ponderada", () => {
    const fatos = empresa(media, {
      EntityCommonStockSharesOutstanding: { units: { shares: [fato(10, "2011-01-01")] } },
    });
    expect(quantidadeDeAcoes(fatos, DATA)).toBe(1_000);
  });

  it("sem capa nem média, deduz a quantidade dos dividendos", () => {
    const fatos = empresa(
      {
        DividendsCommonStock: usd([
          fato(1_286, "2026-03-31", "2026-01-01"),
          fato(2_600, "2026-03-31", "2025-10-01"),
        ]),
        CommonStockDividendsPerShareDeclared: {
          units: {
            "USD/shares": [
              fato(0.67, "2026-03-31", "2026-01-01"),
              fato(0.67, "2026-03-31", "2025-10-01"),
            ],
          },
        },
      },
      { EntityCommonStockSharesOutstanding: undefined },
    );
    expect(quantidadeDeAcoes(fatos, DATA)).toBeCloseTo(1_919.4, 1);
  });

  it("com a capa mostrando só uma classe de ações, usa a média ponderada", () => {
    expect(quantidadeDeAcoes(empresa(media), DATA)).toBe(1_000);
  });
});

describe("mesclarFatos", () => {
  it("junta os anos da antecessora aos trimestres da nova", () => {
    const antiga = empresa({ NetIncomeLoss: usd(LUCRO.slice(0, 1)) });
    const nova = empresa({ NetIncomeLoss: usd(LUCRO.slice(1)) });
    const lucro = calcularFundamentosSec(mesclarFatos(antiga, nova), 2911, "2026-10-31")?.lucro12m;
    expect(lucro).toBe(120);
  });
});

describe("valorDeMercadoPlausivel", () => {
  it("aceita variação normal frente ao free float", () =>
    expect(valorDeMercadoPlausivel(150, 100)).toBe(true));
  it("recusa erro de escala de classes de ações", () =>
    expect(valorDeMercadoPlausivel(1, 100)).toBe(false));
  it("sem free float, não bloqueia", () => expect(valorDeMercadoPlausivel(1, null)).toBe(true));
});

describe("arquivos de preço da SEC", () => {
  const texto = [
    "SETTLEMENT DATE|CUSIP|SYMBOL|QUANTITY (FAILS)|DESCRIPTION|PRICE",
    "20261001|1|AAPL|10|APPLE|300.50",
    "20261014|1|AAPL|10|APPLE|341.27",
    "20261010|1|AAPL|10|APPLE|320",
    "20261014|2|ZZZ|10|SEM PRECO|.",
    "Trailer record",
  ].join("\r\n");

  it("fica com o preço mais recente e ignora linhas ruins", () => {
    const precos = lerFalhasDeEntrega(texto);
    expect(precos.get("AAPL")).toEqual({ preco: 341.27, data: "2026-10-14" });
    expect(precos.size).toBe(1);
  });

  it("casa códigos com hífen", () => expect(simboloNasFalhas("BRK-B")).toBe("BRKB"));
});

describe("setores", () => {
  it("classifica pelo código SIC", () => {
    expect(rotuloDoSic(6021)).toBe("Bancos e crédito");
    expect(rotuloDoSic(3571)).toBe("Tecnologia e telecom");
    expect(rotuloDoSic(2086)).toBe("Consumo e varejo");
    expect(rotuloDoSic(7389)).toBe("Serviços e outros");
  });

  it("tira REITs, fundos e empresas de aquisição", () => {
    expect(saiDaBase(6798)).toBe(true);
    expect(saiDaBase(6770)).toBe(true);
    expect(saiDaBase(3571)).toBe(false);
  });
});

describe("base gerada em data/acoes-eua.json", () => {
  const { acoes } = base;

  it("tem as empresas padrão e tickers únicos", () => {
    const tickers = acoes.map(({ t }) => t);
    expect(new Set(tickers).size).toBe(tickers.length);
    for (const ticker of ["AAPL", "MSFT", "NVDA", "JPM", "KO"]) expect(tickers).toContain(ticker);
  });

  it("não tem preço, contagem de ações ou valor de mercado absurdos", () => {
    for (const { preco, acoes: quantidade, patrimonio } of acoes) {
      expect(preco).toBeGreaterThan(0);
      expect(preco * quantidade).toBeGreaterThan(1e9);
      expect(preco * quantidade).toBeLessThan(2e13);
      // Sem limite superior: recompras deixam várias empresas com patrimônio quase nulo.
      if (patrimonio > 0) expect((preco * quantidade) / patrimonio).toBeGreaterThan(0.02);
    }
  });
});

describe("problemaNaDataDosPrecos", () => {
  const hoje = new Date("2026-11-22T12:00:00Z");

  it("aceita preços recentes", () => {
    expect(problemaNaDataDosPrecos("2026-11-13", hoje)).toBeNull();
    expect(problemaNaDataDosPrecos("2026-10-15", hoje)).toBeNull();
  });

  it("recusa preços de semanas atrás, ainda que todos concordem entre si", () => {
    expect(problemaNaDataDosPrecos("2026-09-30", hoje)).toContain("dias atrás");
  });

  it("recusa a falta de data", () => {
    expect(problemaNaDataDosPrecos("", hoje)).toBe("sem data de preços");
  });
});

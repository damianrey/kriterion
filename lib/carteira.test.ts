import { describe, expect, it } from "vitest";
import {
  alternarItem,
  CARTEIRA_VAZIA,
  compararRetratos,
  MAX_ITENS_CARTEIRA,
  novoRetrato,
  retratar,
  sanitizarCarteira,
  type ItemCarteira,
  type RetratoAtivo,
} from "./carteira";

const PETR: ItemCarteira = { classe: "acoes", ticker: "PETR4" };
const HGLG: ItemCarteira = { classe: "fiis", ticker: "HGLG11" };

function retrato(parcial: Partial<RetratoAtivo> = {}): RetratoAtivo {
  return { nota: 70, classificacao: "destaque", redFlags: [], dy: 8, data: "2026-11-18", ...parcial };
}

describe("sanitizarCarteira", () => {
  it("devolve a carteira vazia para o que não é objeto", () => {
    expect(sanitizarCarteira(null)).toEqual(CARTEIRA_VAZIA);
    expect(sanitizarCarteira("{quebrado")).toEqual(CARTEIRA_VAZIA);
    expect(sanitizarCarteira([1, 2])).toEqual(CARTEIRA_VAZIA);
  });

  it("descarta classe desconhecida, ticker inválido e repetidos", () => {
    const carteira = sanitizarCarteira({
      itens: [
        PETR,
        { classe: "cripto", ticker: "BTC" },
        { classe: "acoes", ticker: "petr4" },
        { classe: "acoes-eua", ticker: "BRK-B" },
        PETR,
      ],
    });
    expect(carteira.itens).toEqual([PETR, { classe: "acoes-eua", ticker: "BRK-B" }]);
  });

  it("mantém só retratos válidos de itens da carteira", () => {
    const carteira = sanitizarCarteira({
      itens: [PETR, HGLG],
      retrato: {
        "acoes:PETR4": retrato(),
        "fiis:HGLG11": { ...retrato(), classificacao: "otima" },
        "acoes:VALE3": retrato(),
      },
    });
    expect(Object.keys(carteira.retrato)).toEqual(["acoes:PETR4"]);
  });

  it("limita a quantidade de itens", () => {
    const itens = Array.from({ length: MAX_ITENS_CARTEIRA + 5 }, (_, i) => ({
      classe: "acoes",
      ticker: `AAA${String(i).padStart(2, "0")}`.slice(0, 6),
    }));
    expect(sanitizarCarteira({ itens }).itens).toHaveLength(MAX_ITENS_CARTEIRA);
  });
});

describe("alternarItem", () => {
  it("põe e tira, levando junto o retrato", () => {
    const com = alternarItem(CARTEIRA_VAZIA, PETR);
    expect(com.itens).toEqual([PETR]);
    const comRetrato = { ...com, retrato: { "acoes:PETR4": retrato() } };
    expect(alternarItem(comRetrato, PETR)).toEqual(CARTEIRA_VAZIA);
  });
});

describe("retratar", () => {
  it("guarda nota, faixa, red flags em ordem e DY arredondado", () => {
    const r = retratar(
      { nota: 45, classificacao: "atencao", redFlags: [{ id: "prejuizo" }, { id: "divida" }] },
      7.12345,
      "2026-11-22",
    );
    expect(r).toEqual({ nota: 45, classificacao: "atencao", redFlags: ["divida", "prejuizo"], dy: 7.12, data: "2026-11-22" });
  });
});

describe("compararRetratos", () => {
  const tipos = (antes: RetratoAtivo, depois: RetratoAtivo | null) =>
    compararRetratos([PETR], { "acoes:PETR4": antes }, { "acoes:PETR4": depois }).map(({ tipo }) => tipo);

  it("não avisa na primeira vez nem sem mudança", () => {
    expect(compararRetratos([PETR], {}, { "acoes:PETR4": retrato() })).toEqual([]);
    expect(tipos(retrato(), retrato({ nota: 75, data: "2026-11-22" }))).toEqual([]);
  });

  it("avisa mudança de faixa nos dois sentidos", () => {
    expect(tipos(retrato(), retrato({ nota: 55, classificacao: "neutro" }))).toEqual(["rebaixado"]);
    expect(tipos(retrato({ nota: 55, classificacao: "neutro" }), retrato())).toEqual(["promovido"]);
  });

  it("avisa variação grande de nota na mesma faixa", () => {
    expect(tipos(retrato({ nota: 90 }), retrato({ nota: 78 }))).toEqual(["nota-caiu"]);
    expect(tipos(retrato({ nota: 70 }), retrato({ nota: 80 }))).toEqual(["nota-subiu"]);
  });

  it("avisa red flag nova e resolvida", () => {
    expect(tipos(retrato({ redFlags: ["a"] }), retrato({ redFlags: ["b"] }))).toEqual([
      "nova-red-flag",
      "red-flag-resolvida",
    ]);
  });

  it("avisa queda de dividend yield de 20% ou mais", () => {
    expect(tipos(retrato({ dy: 10 }), retrato({ dy: 7.9 }))).toEqual(["dy-caiu"]);
    expect(tipos(retrato({ dy: 10 }), retrato({ dy: 8.1 }))).toEqual([]);
    expect(tipos(retrato({ dy: null }), retrato({ dy: 1 }))).toEqual([]);
  });

  it("avisa ativo que saiu da base e ignora o que não foi calculado", () => {
    expect(tipos(retrato(), null)).toEqual(["sumiu-da-base"]);
    expect(compararRetratos([PETR], { "acoes:PETR4": retrato() }, {})).toEqual([]);
  });

  it("ordena por severidade", () => {
    const mudancas = compararRetratos(
      [PETR, HGLG],
      { "acoes:PETR4": retrato({ nota: 55, classificacao: "neutro" }), "fiis:HGLG11": retrato() },
      { "acoes:PETR4": retrato(), "fiis:HGLG11": retrato({ redFlags: ["x"], nota: 45, classificacao: "atencao" }) },
    );
    expect(mudancas.map(({ ticker, severidade }) => `${ticker}:${severidade}`)).toEqual([
      "HGLG11:critico",
      "HGLG11:aviso",
      "PETR4:info",
    ]);
  });
});

describe("novoRetrato", () => {
  it("usa o atual, mantém o anterior do que não foi calculado e tira o que saiu da base", () => {
    const vale: ItemCarteira = { classe: "acoes", ticker: "VALE3" };
    const resultado = novoRetrato(
      [PETR, HGLG, vale],
      { "acoes:PETR4": retrato(), "fiis:HGLG11": retrato({ nota: 50 }), "acoes:VALE3": retrato() },
      { "acoes:PETR4": retrato({ nota: 80 }), "acoes:VALE3": null },
    );
    expect(resultado).toEqual({ "acoes:PETR4": retrato({ nota: 80 }), "fiis:HGLG11": retrato({ nota: 50 }) });
  });
});

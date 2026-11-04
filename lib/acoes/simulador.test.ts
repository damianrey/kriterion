import { describe, expect, it } from "vitest";
import { SIMULADOR_PADRAO } from "@/config/simulador-acoes";
import { dividirValor, simular, type AcaoSimulada, type ParametrosSimulador } from "./simulador";

const ACOES: AcaoSimulada[] = [
  { ticker: "AAAA", nota: 80, dividendYield: 5 },
  { ticker: "BBBB", nota: 20, dividendYield: 0 },
];

const parametros = (parcial: Partial<ParametrosSimulador> = {}): ParametrosSimulador => ({
  ...SIMULADOR_PADRAO,
  valor: 10_000,
  ...parcial,
});

describe("dividirValor", () => {
  it("divide em partes iguais", () => {
    expect(dividirValor(ACOES, parametros())).toEqual({ AAAA: 0.5, BBBB: 0.5 });
  });

  it("divide na proporção das notas", () => {
    expect(dividirValor(ACOES, parametros({ modo: "nota" }))).toEqual({ AAAA: 0.8, BBBB: 0.2 });
  });

  it("reescala os percentuais digitados para somar 100%", () => {
    const fracoes = dividirValor(ACOES, parametros({ modo: "manual", percentuais: { AAAA: 30, BBBB: 10 } }));
    expect(fracoes).toEqual({ AAAA: 0.75, BBBB: 0.25 });
  });

  it("ação nova, sem percentual, fica com zero", () => {
    const fracoes = dividirValor(ACOES, parametros({ modo: "manual", percentuais: { AAAA: 10 } }));
    expect(fracoes).toEqual({ AAAA: 1, BBBB: 0 });
  });

  it("sem nenhum peso, volta a partes iguais", () => {
    const zeradas = ACOES.map((acao) => ({ ...acao, nota: 0 }));
    expect(dividirValor(zeradas, parametros({ modo: "nota" }))).toEqual({ AAAA: 0.5, BBBB: 0.5 });
    expect(dividirValor(ACOES, parametros({ modo: "manual" }))).toEqual({ AAAA: 0.5, BBBB: 0.5 });
  });
});

describe("simular", () => {
  it("soma valorização e dividendos em cada cenário", () => {
    const { linhas, dividendos, finais } = simular(ACOES, parametros());
    expect(linhas[0].aporte).toBe(5_000);
    expect(linhas[0].dividendos).toBeCloseTo(250);
    expect(linhas[0].finais.otimista).toBeCloseTo(6_250);
    expect(dividendos).toBeCloseTo(250);
    expect(finais.pessimista).toBeCloseTo(8_250);
    expect(finais.base).toBeCloseTo(10_250);
    expect(finais.otimista).toBeCloseTo(12_250);
  });

  it("os aportes sempre somam o valor informado", () => {
    const { linhas } = simular(ACOES, parametros({ modo: "nota", valor: 1_234.56 }));
    expect(linhas.reduce((soma, { aporte }) => soma + aporte, 0)).toBeCloseTo(1_234.56);
  });

  it("a variação do dólar atinge preço e dividendos", () => {
    const { linhas, dividendos } = simular(ACOES, parametros({ variacaoDolar: 10 }));
    expect(linhas[1].finais.base).toBeCloseTo(5_500);
    expect(dividendos).toBeCloseTo(275);
  });

  it("perda total do preço ainda mostra os dividendos", () => {
    const variacoes = { pessimista: -100, base: 0, otimista: 0 };
    expect(simular(ACOES, parametros({ variacoes })).finais.pessimista).toBeCloseTo(250);
  });
});

import { describe, expect, it } from "vitest";
import { ACOES_PADRAO } from "@/config/acoes-padrao";
import { ETFS_EUA_PADRAO, ETFS_PADRAO } from "@/config/etfs-padrao";
import { FIIS_PADRAO } from "@/config/fiis-padrao";
import { INVESTIDOR_PADRAO, OFERTAS_EXEMPLO } from "@/config/ofertas-exemplo";
import { PREMISSAS_PADRAO } from "@/config/premissas-padrao";
import { SIMULADOR_PADRAO } from "@/config/simulador-acoes";
import {
  codificarEstado,
  decodificarEstado,
  exportarOfertas,
  importarOfertas,
  proximaCor,
  sanitizarEstado,
  type EstadoComparador,
} from "./estado";
import {
  formatarBRL,
  formatarData,
  iniciaisDoTicker,
  interpretarData,
  interpretarNumero,
} from "./format";

describe("iniciaisDoTicker", () => {
  it("usa as duas primeiras letras, sem números nem hífen", () => {
    expect(iniciaisDoTicker("PETR4")).toBe("PE");
    expect(iniciaisDoTicker("BF-B")).toBe("BF");
    expect(iniciaisDoTicker("V")).toBe("V");
  });
});

const ESTADO: EstadoComparador = {
  aba: "acoes",
  acoes: ACOES_PADRAO,
  acoesEua: [{ ticker: "BRK-B", cor: 0 }, { ticker: "V", cor: 1 }],
  precosEua: { V: 410.5 },
  pesosManuaisAcoesEua: null,
  mercadoEtfs: "eua",
  etfs: ETFS_PADRAO,
  etfsEua: ETFS_EUA_PADRAO,
  pesosManuaisEtfs: { custo: 70, liquidez: 20, patrimonio: 10 },
  simuladorEtfs: SIMULADOR_PADRAO,
  pesosManuaisEtfsEua: { custo: 60, liquidez: 0, patrimonio: 40 },
  simuladorEtfsEua: SIMULADOR_PADRAO,
  fiis: FIIS_PADRAO,
  pesosManuaisFiis: { rendimento: 30, preco: 30, estabilidade: 20, custo: 10, liquidez: 5, patrimonio: 5 },
  simuladorFiis: SIMULADOR_PADRAO,
  simuladorAcoes: SIMULADOR_PADRAO,
  simuladorAcoesEua: { ...SIMULADOR_PADRAO, modo: "manual", percentuais: { V: 60, "BRK-B": 40 }, variacaoDolar: 5 },
  investidor: INVESTIDOR_PADRAO,
  premissas: PREMISSAS_PADRAO,
  ofertas: OFERTAS_EXEMPLO,
  pesosManuais: null,
  pesosManuaisAcoes: { rentabilidade: 40, preco: 20, endividamento: 20, dividendos: 10, liquidez: 10 },
};

describe("estado na URL", () => {
  it("ida e volta preserva tudo, inclusive acentos", () => {
    expect(decodificarEstado(codificarEstado(ESTADO))).toEqual(ESTADO);
  });

  it("gera texto seguro para URL", () => {
    expect(codificarEstado(ESTADO)).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("texto inválido devolve null", () => {
    expect(decodificarEstado("%%%")).toBeNull();
    expect(decodificarEstado("e30x")).toBeNull();
  });

  it("limita valores fora da faixa e ignora tipos errados", () => {
    const estado = sanitizarEstado({
      investidor: { valor: -5, horizonteMeses: 9999, perfil: "agressivo", aporteMensal: -100 },
      ofertas: [{ nome: "A", instituicao: "B", taxa: "alta", tipo: "POUPANCA" }],
    });
    expect(estado?.investidor).toMatchObject({ valor: 1, horizonteMeses: 360, perfil: "moderado", aporteMensal: 0 });
    // Link antigo, sem o campo: segue sem aportes.
    expect(sanitizarEstado({ investidor: { valor: 1000 } })?.investidor.aporteMensal).toBe(0);
    expect(sanitizarEstado({ investidor: { aporteMensal: 500 } })?.investidor.aporteMensal).toBe(500);
    expect(estado?.ofertas[0]).toMatchObject({ taxa: 100, tipo: "CDB" });
  });

  it("links antigos, sem campos de ações, abrem na renda fixa com as ações padrão", () => {
    const estado = sanitizarEstado({ ofertas: OFERTAS_EXEMPLO });
    expect(estado?.aba).toBe("renda-fixa");
    expect(estado?.acoes).toEqual(ACOES_PADRAO);
  });

  it("descarta ticker inválido, repetido ou com cor repetida", () => {
    const estado = sanitizarEstado({
      acoes: [
        { ticker: "petr4", cor: 0 },
        { ticker: "PETR4", cor: 1 },
        { ticker: "<script>", cor: 1 },
        { ticker: "VALE3", cor: 0 },
      ],
    });
    expect(estado?.acoes).toEqual([
      { ticker: "PETR4", cor: 0 },
      { ticker: "VALE3", cor: 1 },
    ]);
  });

  it("aceita códigos americanos e só guarda preços válidos de ações selecionadas", () => {
    const estado = sanitizarEstado({
      acoesEua: [{ ticker: "brk-b", cor: 0 }, { ticker: "V", cor: 1 }, { ticker: "A B", cor: 2 }],
      precosEua: { V: 410.5, "BRK-B": -1, FORA: 10 },
    });
    expect(estado?.acoesEua.map(({ ticker }) => ticker)).toEqual(["BRK-B", "V"]);
    expect(estado?.precosEua).toEqual({ V: 410.5 });
  });

  it("limita o simulador e ignora ações fora da seleção", () => {
    const estado = sanitizarEstado({
      acoes: [{ ticker: "PETR4", cor: 0 }],
      simuladorAcoes: {
        modo: "garantido",
        percentuais: { PETR4: 500, VALE3: 10 },
        variacoes: { pessimista: -300, otimista: "muito" },
      },
    });
    expect(estado?.simuladorAcoes).toEqual({
      ...SIMULADOR_PADRAO,
      percentuais: { PETR4: 100 },
      variacoes: { ...SIMULADOR_PADRAO.variacoes, pessimista: -100 },
    });
  });

  it("links antigos, sem simulador, abrem com o padrão", () => {
    expect(sanitizarEstado({})?.simuladorAcoesEua).toEqual(SIMULADOR_PADRAO);
  });

  it("corrige cores e ids repetidos", () => {
    const repetida = { ...OFERTAS_EXEMPLO[0] };
    const estado = sanitizarEstado({ ofertas: [repetida, repetida] });
    const [a, b] = estado!.ofertas;
    expect(a.id).not.toBe(b.id);
    expect(a.cor).not.toBe(b.cor);
  });
});

describe("importação e exportação", () => {
  it("ida e volta", () => {
    expect(importarOfertas(exportarOfertas(OFERTAS_EXEMPLO))).toEqual(OFERTAS_EXEMPLO);
  });

  it("aceita lista direta e limita a 5", () => {
    const seis = [...OFERTAS_EXEMPLO, OFERTAS_EXEMPLO[0]];
    expect(importarOfertas(JSON.stringify(seis))).toHaveLength(5);
  });

  it("explica erros", () => {
    expect(() => importarOfertas("{")).toThrow("não é um JSON válido");
    expect(() => importarOfertas("{}")).toThrow("Nenhuma oferta válida");
  });
});

describe("proximaCor", () => {
  it("reaproveita a primeira cor livre", () => {
    expect(proximaCor([{ cor: 0 }, { cor: 2 }])).toBe(1);
  });
});

describe("formatação brasileira", () => {
  it("moeda e datas", () => {
    expect(formatarBRL(1234.5).replace(/\s/g, " ")).toBe("R$ 1.234,50");
    expect(formatarData("2026-10-30")).toBe("30/10/2026");
    expect(interpretarData("30/10/2026")).toBe("2026-10-30");
    expect(interpretarData("31/02/2026")).toBeNull();
  });

  it("interpreta números digitados", () => {
    expect(interpretarNumero("1.234,56")).toBe(1234.56);
    expect(interpretarNumero("R$ 50.000")).toBe(50000);
    expect(interpretarNumero("12,5%")).toBe(12.5);
    expect(interpretarNumero("12.5")).toBe(12.5);
    expect(interpretarNumero("abc")).toBeNull();
  });
});

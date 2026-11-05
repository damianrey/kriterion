import { describe, expect, it } from "vitest";
import { REGRAS_FISCAIS, type RegrasFiscais } from "@/config/regras-fiscais";
import { sanitizarEstado, sanitizarOferta } from "@/lib/estado";
import { diasCorridos, diasUteis, ehDiaUtil, adicionarDias } from "./calendario";
import { datasDePagamento, fluxoEfetivo, montarPagamentos, simularFluxos } from "./fluxos";
import { fatorBruto, simular } from "./simulacao";
import type { FluxoTesouro, Indexador, Oferta } from "./types";

const BASE = "2026-10-30";
const PREMISSAS = { cdiProjetado: 14.9, ipcaProjetado: 4.5 };

function titulo(indexador: Indexador, fluxo: FluxoTesouro, taxa: number, vencimento: string): Oferta {
  return {
    id: "t",
    cor: 0,
    nome: "Título",
    instituicao: "Tesouro Nacional",
    tipo: "Tesouro",
    indexador,
    taxa,
    prazo: { tipo: "data", data: vencimento },
    liquidez: "diaria",
    carenciaMeses: 0,
    aplicacaoMinima: 30,
    rating: "nao_informado",
    fluxo,
  };
}

/** Sem IR, IOF nem custódia: o que sobra é só a taxa do título. */
const SEM_DESCONTOS: RegrasFiscais = {
  ...REGRAS_FISCAIS,
  ir: { ...REGRAS_FISCAIS.ir, faixas: [{ ateDias: null, aliquota: 0 }] },
  iof: { ...REGRAS_FISCAIS.iof, tabela: [] },
  custodiaTesouro: { taxaAa: 0, isencaoSelic: 0 },
};

function fatorAte(oferta: Oferta, data: string): number {
  return fatorBruto(
    oferta,
    { corridos: diasCorridos(BASE, data), uteis: diasUteis(BASE, data) },
    PREMISSAS,
    REGRAS_FISCAIS,
  );
}

describe("dias úteis em cache", () => {
  it("contam o mesmo que dia a dia, inclusive virando o ano", () => {
    const contarDiaADia = (inicio: string, fim: string) => {
      let total = 0;
      for (let dia = inicio; dia < fim; dia = adicionarDias(dia, 1)) if (ehDiaUtil(dia)) total++;
      return total;
    };
    for (const [inicio, fim] of [
      ["2026-10-30", "2027-03-01"],
      ["2024-12-31", "2025-01-02"],
      ["2026-01-01", "2031-07-15"],
      ["2026-05-10", "2026-05-10"],
      ["2027-01-01", "2026-01-01"],
    ]) {
      expect(diasUteis(inicio, fim)).toBe(contarDiaADia(inicio, fim));
    }
  });
});

describe("forma de pagamento", () => {
  it("só vale nas combinações que existem no Tesouro", () => {
    expect(fluxoEfetivo(titulo("ipca", "renda", 7, "2049-12-15"))).toBe("renda");
    expect(fluxoEfetivo(titulo("pre", "semestral", 7, "2037-01-01"))).toBe("semestral");
    expect(fluxoEfetivo(titulo("pre", "renda", 7, "2049-12-15"))).toBe("unico");
    expect(fluxoEfetivo(titulo("selic", "semestral", 0.1, "2031-03-01"))).toBe("unico");
    expect(fluxoEfetivo({ ...titulo("ipca", "semestral", 7, "2037-05-15"), tipo: "CDB" })).toBe("unico");
  });

  it("links e arquivos guardam a forma só no Tesouro", () => {
    expect(sanitizarOferta(titulo("ipca", "renda", 7, "2049-12-15"), 0)?.fluxo).toBe("renda");
    expect(sanitizarOferta(titulo("ipca", "unico", 7, "2032-08-15"), 0)).not.toHaveProperty("fluxo");
    expect(sanitizarOferta({ ...titulo("ipca", "renda", 7, "2049"), tipo: "CDB" }, 0)).not.toHaveProperty("fluxo");
    expect(sanitizarOferta({ ...titulo("ipca", "renda", 7, "2049"), fluxo: "mensal" }, 0)).not.toHaveProperty("fluxo");
  });

  it("links antigos reinvestem na taxa do título, e a escolha salva é mantida", () => {
    expect(sanitizarEstado({})?.premissas.reinvestimento).toBe("taxa");
    expect(sanitizarEstado({ premissas: { reinvestimento: "selic" } })?.premissas.reinvestimento).toBe("selic");
    expect(sanitizarEstado({ premissas: { reinvestimento: "poupanca" } })?.premissas.reinvestimento).toBe("taxa");
  });
});

describe("datas de pagamento", () => {
  it("juros semestrais contam de seis em seis meses a partir do vencimento", () => {
    expect(datasDePagamento("semestral", "2029-01-01", BASE)).toEqual([
      "2027-01-01",
      "2027-07-01",
      "2028-01-01",
      "2028-07-01",
      "2029-01-01",
    ]);
  });

  it("Renda+ paga 240 parcelas e Educa+ paga 60, sempre no dia 15", () => {
    const renda = datasDePagamento("renda", "2049-12-15", BASE);
    expect(renda).toHaveLength(240);
    expect([renda[0], renda.at(-1)]).toEqual(["2030-01-15", "2049-12-15"]);
    const educa = datasDePagamento("educa", "2031-12-15", BASE);
    expect(educa).toHaveLength(60);
    expect(educa[0]).toBe("2027-01-15");
  });
});

describe("preço pela taxa de compra", () => {
  it("o Prefixado com Juros Semestrais fica perto do preço publicado pelo Tesouro", () => {
    // Taxas e preços de 30/10/2026. A diferença vem da liquidação no dia seguinte.
    for (const [vencimento, taxa, preco] of [
      ["2029-01-01", 14.77, 953.55],
      ["2037-01-01", 15.23, 780.7],
    ] as const) {
      const pagamentos = montarPagamentos(
        titulo("pre", "semestral", taxa, vencimento),
        "semestral",
        vencimento,
        BASE,
        PREMISSAS,
        REGRAS_FISCAIS,
        fatorBruto,
      );
      const cupom = Math.sqrt(1.1) - 1;
      expect((cupom / pagamentos[0].valor) * 1000).toBeCloseTo(preco, -1);
    }
  });

  it("cada pagamento descontado pelo fator do título soma o valor aplicado", () => {
    const oferta = titulo("ipca", "renda", 7.57, "2049-12-15");
    const pagamentos = montarPagamentos(oferta, "renda", "2049-12-15", BASE, PREMISSAS, REGRAS_FISCAIS, fatorBruto);
    expect(pagamentos.reduce((soma, { valor, fator }) => soma + valor / fator, 0)).toBeCloseTo(1, 10);
    expect(pagamentos.reduce((soma, { custo }) => soma + custo, 0)).toBeCloseTo(1, 10);
  });
});

describe("simulação com pagamentos antes do vencimento", () => {
  it("sem descontos, reinvestir na taxa do título rende o mesmo que o título sem cupom", () => {
    for (const [indexador, fluxo, vencimento, resgate] of [
      ["pre", "semestral", "2037-01-01", "2037-01-01"],
      ["pre", "semestral", "2037-01-01", "2031-06-10"],
      ["ipca", "semestral", "2045-05-15", "2045-05-15"],
      ["ipca", "renda", "2049-12-15", "2049-12-15"],
      ["ipca", "renda", "2049-12-15", "2036-03-01"],
      ["ipca", "educa", "2031-12-15", "2031-12-15"],
    ] as const) {
      const oferta = titulo(indexador, fluxo, 7.5, vencimento);
      const semCustodiaRenda = {
        ...SEM_DESCONTOS,
        rendaMensal: {
          renda: { ...SEM_DESCONTOS.rendaMensal.renda, vendaAntecipada: [{ ateAnos: null, taxaAa: 0 }] },
          educa: SEM_DESCONTOS.rendaMensal.educa,
        },
      };
      const resultado = simularFluxos(oferta, fluxo, 1000, BASE, vencimento, resgate, PREMISSAS, fatorBruto, semCustodiaRenda);
      expect(resultado.valorLiquido / (1000 * fatorAte(oferta, resgate))).toBeCloseTo(1, 9);
    }
  });

  it("o cupom recebido em menos de 180 dias paga 22,5% de IR sobre o valor inteiro", () => {
    const oferta = titulo("pre", "semestral", 14.77, "2029-01-01");
    // Resgate no dia do primeiro cupom, em 1º/1/2027. O resto do título, vendido no mesmo dia,
    // vale menos que o preço pago: só o cupom paga IR.
    const resultado = simularFluxos(oferta, "semestral", 10_000, BASE, "2029-01-01", "2027-01-01", PREMISSAS, fatorBruto);
    const [primeiro] = montarPagamentos(oferta, "semestral", "2029-01-01", BASE, PREMISSAS, REGRAS_FISCAIS, fatorBruto);
    const impostoDoCupom = 10_000 * primeiro.valor * 0.225;
    expect(resultado.ir).toBeCloseTo(impostoDoCupom, 6);
    expect(resultado.aliquotaIR).toBe(0.225);
  });

  it("os números fecham: bruto é o líquido mais IR, IOF e custódia", () => {
    const oferta = titulo("ipca", "semestral", 7.76, "2037-05-15");
    const s = simular(oferta, { valor: 10_000, horizonteMeses: 60 }, PREMISSAS, BASE);
    expect(s.valorBruto).toBeCloseTo(s.valorLiquido + s.ir + s.iof + s.custodia, 6);
    expect(s.custodia).toBeGreaterThan(0);
    expect(s.situacao).toBe("resgate_antecipado");
  });

  it("juros semestrais antecipam o IR e rendem um pouco menos que o título sem cupom", () => {
    const semCupom = simular(titulo("ipca", "unico", 7.76, "2037-05-15"), { valor: 10_000, horizonteMeses: 120 }, PREMISSAS, BASE);
    const comCupom = simular(titulo("ipca", "semestral", 7.76, "2037-05-15"), { valor: 10_000, horizonteMeses: 120 }, PREMISSAS, BASE);
    expect(comCupom.valorLiquido).toBeLessThan(semCupom.valorLiquido);
    expect(comCupom.valorLiquido).toBeGreaterThan(semCupom.valorLiquido * 0.95);
  });

  it("Renda+ vendido antes paga a tarifa da B3 pelo tempo aplicado", () => {
    const oferta = titulo("ipca", "renda", 7.57, "2049-12-15");
    const resgate = "2029-10-30";
    const resultado = simularFluxos(oferta, "renda", 10_000, BASE, "2049-12-15", resgate, PREMISSAS, fatorBruto);
    const anos = diasCorridos(BASE, resgate) / 365;
    const venda = 10_000 * fatorAte(oferta, resgate);
    expect(resultado.custodia).toBeCloseTo(venda * 0.005 * anos, 6);
  });

  it("Renda+ levado até o fim, com parcelas abaixo da isenção, não paga custódia", () => {
    const oferta = titulo("ipca", "renda", 7.57, "2049-12-15");
    const resultado = simularFluxos(oferta, "renda", 10_000, BASE, "2049-12-15", "2049-12-15", PREMISSAS, fatorBruto);
    // Toda a custódia vem das parcelas reinvestidas, que pagam os 0,20% a.a. de qualquer título.
    const semReinvestimento = simularFluxos(
      oferta,
      "renda",
      10_000,
      BASE,
      "2049-12-15",
      "2049-12-15",
      PREMISSAS,
      fatorBruto,
      { ...REGRAS_FISCAIS, custodiaTesouro: { taxaAa: 0, isencaoSelic: 0 } },
    );
    expect(semReinvestimento.custodia).toBe(0);
    expect(resultado.custodia).toBeGreaterThan(0);
  });

  it("parcelas acima de 6 salários-mínimos pagam 0,10% a.a. sobre o excedente", () => {
    const oferta = titulo("ipca", "renda", 7.57, "2049-12-15");
    const regras = { ...REGRAS_FISCAIS, custodiaTesouro: { taxaAa: 0, isencaoSelic: 0 } };
    const grande = simularFluxos(oferta, "renda", 5_000_000, BASE, "2049-12-15", "2049-12-15", PREMISSAS, fatorBruto, regras);
    expect(grande.custodia).toBeGreaterThan(0);
  });

  it("a premissa de reinvestimento muda só o destino dos pagamentos", () => {
    const oferta = titulo("ipca", "semestral", 7.76, "2037-05-15");
    const simularCom = (reinvestimento: "taxa" | "selic" | "parado") =>
      simularFluxos(oferta, "semestral", 10_000, BASE, "2037-05-15", "2033-05-15", { ...PREMISSAS, reinvestimento }, fatorBruto);
    const naTaxa = simularCom("taxa");
    const naSelic = simularCom("selic");
    const parado = simularCom("parado");
    // Com o CDI projetado de 14,9% acima de IPCA + 7,76%, a Selic rende mais; parado rende menos.
    expect(naSelic.valorLiquido).toBeGreaterThan(naTaxa.valorLiquido);
    expect(parado.valorLiquido).toBeLessThan(naTaxa.valorLiquido);
    // Parado, o dinheiro fora do Tesouro não paga custódia nem IR sobre rendimento que não houve.
    expect(parado.custodia).toBeLessThan(naTaxa.custodia);
    expect(parado.ir).toBeLessThan(naTaxa.ir);
  });

  it("sem reinvestir, o líquido é a soma dos pagamentos já sem IR mais a venda do restante", () => {
    const oferta = titulo("pre", "semestral", 14.77, "2029-01-01");
    const regras = { ...REGRAS_FISCAIS, custodiaTesouro: { taxaAa: 0, isencaoSelic: 0 } };
    const premissas = { ...PREMISSAS, reinvestimento: "parado" as const };
    const noVencimento = simularFluxos(oferta, "semestral", 10_000, BASE, "2029-01-01", "2029-01-01", premissas, fatorBruto, regras);
    const pagamentos = montarPagamentos(oferta, "semestral", "2029-01-01", BASE, premissas, regras, fatorBruto);
    const recebido = pagamentos.reduce((soma, { valor }) => soma + 10_000 * valor, 0);
    expect(noVencimento.valorLiquido).toBeCloseTo(recebido - noVencimento.ir, 6);
  });
});

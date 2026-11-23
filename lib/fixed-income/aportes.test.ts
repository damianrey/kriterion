import { describe, expect, it } from "vitest";
import { REGRAS_FISCAIS } from "@/config/regras-fiscais";
import { lotesDosAportes, resgatarLotes, simularComAportes, taxaInternaAnual, valorLiquidoDosLotesEm } from "./aportes";
import { adicionarMeses } from "./calendario";
import { compararOfertas, mesmoValorInvestido } from "./comparacao";
import { resgateEm, simular } from "./simulacao";
import type { Oferta } from "./types";

const DATA_BASE = "2026-01-05";
const PREMISSAS = { cdiProjetado: 13, ipcaProjetado: 5 };

function oferta(parcial: Partial<Oferta> = {}): Oferta {
  return {
    id: "o",
    cor: 0,
    nome: "Oferta",
    instituicao: "Banco Teste",
    tipo: "CDB",
    indexador: "pos",
    taxa: 100,
    prazo: { tipo: "meses", meses: 24 },
    liquidez: "vencimento",
    carenciaMeses: 0,
    aplicacaoMinima: 1000,
    rating: "AAA",
    ...parcial,
  };
}

describe("lotesDosAportes", () => {
  it("põe a aplicação inicial e um aporte por mês até o mês anterior ao resgate", () => {
    const { lotes, foraDoPrazo } = lotesDosAportes(DATA_BASE, 1000, 100, 12, adicionarMeses(DATA_BASE, 12));
    expect(lotes).toHaveLength(12);
    expect(lotes[0]).toEqual({ data: DATA_BASE, valor: 1000 });
    expect(lotes[11]).toEqual({ data: adicionarMeses(DATA_BASE, 11), valor: 100 });
    expect(foraDoPrazo).toBe(0);
  });

  it("deixa de fora os aportes depois do vencimento", () => {
    const { lotes, foraDoPrazo } = lotesDosAportes(DATA_BASE, 1000, 100, 12, adicionarMeses(DATA_BASE, 6));
    expect(lotes).toHaveLength(6);
    expect(foraDoPrazo).toBe(6);
  });
});

describe("taxaInternaAnual", () => {
  it("bate com um caso feito à mão", () => {
    // 1000 hoje e 1000 em um ano viram 2310 em dois anos: 10% ao ano.
    const taxa = taxaInternaAnual([
      { anos: 0, valor: -1000 },
      { anos: 1, valor: -1000 },
      { anos: 2, valor: 2310 },
    ]);
    expect(taxa).toBeCloseTo(0.1, 6);
  });
});

describe("IR por lote", () => {
  it("cada lote paga a alíquota do próprio prazo", () => {
    const resgate = adicionarMeses(DATA_BASE, 25);
    const antigo = resgateEm(oferta(), 1000, DATA_BASE, resgate, PREMISSAS, REGRAS_FISCAIS);
    expect(antigo.aliquotaIR).toBe(0.15);
    const recente = resgateEm(oferta(), 1000, adicionarMeses(DATA_BASE, 20), resgate, PREMISSAS, REGRAS_FISCAIS);
    expect(recente.aliquotaIR).toBe(0.225);
  });

  it("cobra IOF só do lote com menos de 30 dias", () => {
    const resgate = adicionarMeses(DATA_BASE, 2);
    const lotes = [
      { data: DATA_BASE, valor: 1000 },
      { data: adicionarMeses(DATA_BASE, 2).replace(/\d\d$/, "01"), valor: 1000 },
    ];
    const com = resgatarLotes(oferta({ liquidez: "diaria" }), lotes, resgate, PREMISSAS);
    const soAntigo = resgatarLotes(oferta({ liquidez: "diaria" }), lotes.slice(0, 1), resgate, PREMISSAS);
    expect(com.iof).toBeGreaterThan(soAntigo.iof);
    expect(soAntigo.iof).toBe(0);
  });

  it("LCI segue isenta em todos os lotes", () => {
    const resultado = simularComAportes(
      oferta({ tipo: "LCI", taxa: 90 }),
      { valor: 1000, horizonteMeses: 24, aporteMensal: 100 },
      PREMISSAS,
      DATA_BASE,
    )!;
    expect(resultado.ir).toBe(0);
    expect(resultado.iof).toBe(0);
  });
});

describe("simularComAportes", () => {
  const investidor = { valor: 10_000, horizonteMeses: 24, aporteMensal: 500 };

  it("sem aporte, devolve null e a simulação comum vale", () => {
    expect(simularComAportes(oferta(), { ...investidor, aporteMensal: 0 }, PREMISSAS, DATA_BASE)).toBeNull();
  });

  it("soma os lotes e pesa a alíquota média pelos lotes", () => {
    const resultado = simularComAportes(oferta(), investidor, PREMISSAS, DATA_BASE)!;
    expect(resultado.valorInvestido).toBe(10_000 + 23 * 500);
    expect(resultado.aportes).toEqual({ mensal: 500, quantidade: 23, foraDoPrazo: 0, emCarencia: 0 });
    // Entre 15% (aplicação inicial) e 22,5% (último aporte).
    expect(resultado.aliquotaIR).toBeGreaterThan(0.15);
    expect(resultado.aliquotaIR).toBeLessThan(0.225);
    expect(resultado.valorLiquido).toBeGreaterThan(resultado.valorInvestido);
  });

  it("um CDB de 100% do CDI tem 100% do CDI líquido e equivale a si mesmo", () => {
    const resultado = simularComAportes(oferta({ liquidez: "diaria" }), investidor, PREMISSAS, DATA_BASE)!;
    expect(resultado.pctCdiLiquido).toBeCloseTo(100, 3);
    expect(resultado.cdbEquivalentePctCdi).toBeCloseTo(100, 2);
  });

  it("LCI de 90% do CDI equivale a um CDB acima de 100% do CDI", () => {
    const resultado = simularComAportes(oferta({ tipo: "LCI", taxa: 90 }), investidor, PREMISSAS, DATA_BASE)!;
    expect(resultado.cdbEquivalentePctCdi).toBeGreaterThan(100);
    expect(resultado.pctCdiLiquido).toBeGreaterThan(100);
  });

  it("a taxa anual fica perto da do aporte único com o mesmo título", () => {
    const comAportes = simularComAportes(oferta(), investidor, PREMISSAS, DATA_BASE)!;
    const unico = simular(oferta(), investidor, PREMISSAS, DATA_BASE);
    // Com aportes, a alíquota média é maior: a taxa líquida fica um pouco abaixo.
    expect(comAportes.rentabilidadeLiquidaAa).toBeLessThan(unico.rentabilidadeLiquidaAa);
    expect(comAportes.rentabilidadeLiquidaAa).toBeGreaterThan(unico.rentabilidadeLiquidaAa - 1);
  });

  it("avisa os aportes depois do vencimento", () => {
    const resultado = simularComAportes(oferta({ prazo: { tipo: "meses", meses: 12 } }), investidor, PREMISSAS, DATA_BASE)!;
    expect(resultado.aportes?.foraDoPrazo).toBe(12);
  });

  it("títulos com pagamentos antes do vencimento ficam com a aplicação única", () => {
    const semestral = oferta({ tipo: "Tesouro", indexador: "ipca", taxa: 7, fluxo: "semestral" });
    expect(simularComAportes(semestral, investidor, PREMISSAS, DATA_BASE)).toBeNull();
  });
});

describe("valorLiquidoDosLotesEm", () => {
  it("conta só os lotes já aplicados na data", () => {
    const { lotes } = lotesDosAportes(DATA_BASE, 1000, 100, 12, adicionarMeses(DATA_BASE, 12));
    const meio = valorLiquidoDosLotesEm(oferta(), lotes, adicionarMeses(DATA_BASE, 3), PREMISSAS);
    expect(meio.investido).toBe(1300);
    expect(meio.liquido).toBeGreaterThan(1300);
  });
});

describe("custódia do Tesouro Selic com aportes", () => {
  const selic = oferta({ tipo: "Tesouro", indexador: "selic", taxa: 0.1, prazo: { tipo: "meses", meses: 72 }, liquidez: "diaria" });

  it("aplica a isenção de R$ 10 mil uma vez, sobre a posição toda", () => {
    const resultado = simularComAportes(selic, { valor: 5000, horizonteMeses: 60, aporteMensal: 1000 }, PREMISSAS, DATA_BASE)!;
    // Saldo chega a mais de R$ 80 mil: paga custódia sobre o que passa da isenção.
    expect(resultado.custodia).toBeGreaterThan(200);
    // Mas menos que uma aplicação única do total desde o início.
    const unico = simular(selic, { valor: resultado.valorInvestido, horizonteMeses: 60 }, PREMISSAS, DATA_BASE);
    expect(resultado.custodia).toBeLessThan(unico.custodia);
  });

  it("um lote só dá a mesma custódia da aplicação única", () => {
    const lotes = [{ data: DATA_BASE, valor: 50_000 }];
    const resgate = adicionarMeses(DATA_BASE, 24);
    const porLotes = resgatarLotes(selic, lotes, resgate, PREMISSAS);
    const unico = simular(selic, { valor: 50_000, horizonteMeses: 24 }, PREMISSAS, DATA_BASE);
    expect(porLotes.custodia).toBeCloseTo(unico.custodia, 6);
    expect(porLotes.valorLiquido).toBeCloseTo(unico.valorLiquido, 6);
  });

  it("posição abaixo da isenção não paga custódia", () => {
    const resultado = simularComAportes(selic, { valor: 1000, horizonteMeses: 12, aporteMensal: 200 }, PREMISSAS, DATA_BASE)!;
    expect(resultado.custodia).toBe(0);
  });
});

describe("carência por aporte", () => {
  it("conta os aportes que ainda estariam em carência no resgate", () => {
    const comCarencia = oferta({ liquidez: "carencia", carenciaMeses: 11, prazo: { tipo: "meses", meses: 36 } });
    const resultado = simularComAportes(comCarencia, { valor: 5000, horizonteMeses: 12, aporteMensal: 1000 }, PREMISSAS, DATA_BASE)!;
    expect(resultado.situacao).toBe("resgate_antecipado");
    // A aplicação inicial e o aporte do mês 1 cumprem 11 meses; os dos meses 2 a 11, não.
    expect(resultado.aportes?.emCarencia).toBe(10);
  });

  it("não conta nada quando o título vence no horizonte", () => {
    const comCarencia = oferta({ liquidez: "carencia", carenciaMeses: 6, prazo: { tipo: "meses", meses: 12 } });
    const resultado = simularComAportes(comCarencia, { valor: 5000, horizonteMeses: 12, aporteMensal: 1000 }, PREMISSAS, DATA_BASE)!;
    expect(resultado.aportes?.emCarencia).toBe(0);
  });
});

describe("comparação com aportes", () => {
  const premissas = { ...PREMISSAS, selicProjetada: 13, reinvestimento: "taxa" as const };
  const comparar = (ofertas: Oferta[], aporteMensal: number) =>
    compararOfertas({
      ofertas,
      investidor: { valor: 1000, horizonteMeses: 24, precisaLiquidez: false, perfil: "moderado", somarExposicao: false, aporteMensal },
      premissas: premissas as never,
      dataBase: DATA_BASE,
    });

  it("tira a linha de total aplicado quando as ofertas recebem totais diferentes", () => {
    const curto = oferta({ id: "curto", prazo: { tipo: "meses", meses: 12 } });
    const longo = oferta({ id: "longo", prazo: { tipo: "meses", meses: 24 } });
    const resultado = comparar([curto, longo], 1000);
    expect(mesmoValorInvestido(resultado.resultados)).toBe(false);
    expect(resultado.evolucao.every(({ investido }) => investido === undefined)).toBe(true);
    // A nota usa % do CDI: as duas empatam, sem penalizar a que vence antes.
    const [a, b] = resultado.resultados.map(({ simulacao }) => simulacao.pctCdiLiquido);
    expect(a).toBeCloseTo(b, 0);
  });

  it("mantém a linha quando todas recebem os mesmos aportes", () => {
    const resultado = comparar([oferta({ id: "a" }), oferta({ id: "b", taxa: 110 })], 1000);
    expect(mesmoValorInvestido(resultado.resultados)).toBe(true);
    expect(resultado.evolucao.at(-1)?.investido).toBe(1000 + 23 * 1000);
  });

  it("avisa os aportes em carência", () => {
    const resultado = comparar([oferta({ id: "a", liquidez: "carencia", carenciaMeses: 6, prazo: { tipo: "meses", meses: 60 } }), oferta({ id: "b" })], 500);
    expect(resultado.resultados[0].alertas.map(({ id }) => id)).toContain("aportes_em_carencia");
  });
});

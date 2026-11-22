import { describe, expect, it } from "vitest";
import { REGRAS_FISCAIS } from "@/config/regras-fiscais";
import { adicionarDias, adicionarMeses, diasUteis, ehDiaUtil, feriadosNacionais } from "./calendario";
import { aplicarProjecao, mediaIpcaNoHorizonte, mediaSelicNoHorizonte } from "./projecao";
import { fatorBruto, percentualDoCdi, simular, taxaDiariaCDI } from "./simulacao";
import { aliquotaIOF, aliquotaIR, calcularTributos } from "./tributos";
import { validarOferta } from "./validacao";
import { PREMISSAS_PADRAO } from "@/config/premissas-padrao";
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

describe("IR regressivo", () => {
  it.each([
    [1, 0.225],
    [180, 0.225],
    [181, 0.2],
    [360, 0.2],
    [361, 0.175],
    [720, 0.175],
    [721, 0.15],
    [3000, 0.15],
  ])("CDB com %i dias paga %f", (dias, esperado) => {
    expect(aliquotaIR("CDB", dias)).toBe(esperado);
  });

  it("LCI e LCA são isentas para pessoa física", () => {
    expect(aliquotaIR("LCI", 90)).toBe(0);
    expect(aliquotaIR("LCA", 90)).toBe(0);
  });

  it("isenção é parâmetro: se a lei mudar, basta alterar a regra", () => {
    const regras = {
      ...REGRAS_FISCAIS,
      ir: {
        ...REGRAS_FISCAIS.ir,
        isentoPessoaFisica: { CDB: false, LCI: false, LCA: true, Tesouro: false },
      },
    };
    expect(aliquotaIR("LCI", 90, regras)).toBe(0.225);
    expect(aliquotaIR("LCA", 90, regras)).toBe(0);
  });
});

describe("IOF regressivo", () => {
  it.each([
    [1, 0.96],
    [10, 0.66],
    [15, 0.5],
    [29, 0.03],
    [30, 0],
    [400, 0],
  ])("com %i dias a alíquota é %f", (dias, esperado) => {
    expect(aliquotaIOF("CDB", dias)).toBe(esperado);
  });

  it("IR incide sobre o rendimento já sem o IOF", () => {
    const tributos = calcularTributos(100, "CDB", 10);
    expect(tributos.iof).toBeCloseTo(66);
    expect(tributos.ir).toBeCloseTo(34 * 0.225);
    expect(tributos.rendimentoLiquido).toBeCloseTo(26.35);
  });

  it("sem rendimento não há imposto", () => {
    expect(calcularTributos(-10, "CDB", 10)).toMatchObject({ iof: 0, ir: 0, rendimentoLiquido: -10 });
  });
});

describe("rendimento bruto", () => {
  const dias = { corridos: 365, uteis: 252 };

  it("pós-fixado 100% do CDI acumula a taxa anual em 252 dias úteis", () => {
    expect(fatorBruto({ indexador: "pos", taxa: 100 }, dias, PREMISSAS)).toBeCloseTo(1.13, 10);
  });

  it("pós-fixado aplica o percentual sobre a taxa diária", () => {
    const diaria = taxaDiariaCDI(13);
    expect(fatorBruto({ indexador: "pos", taxa: 110 }, dias, PREMISSAS)).toBeCloseTo(
      (1 + 1.1 * diaria) ** 252,
      10,
    );
  });

  it("prefixado usa dias úteis por padrão", () => {
    expect(fatorBruto({ indexador: "pre", taxa: 12 }, dias, PREMISSAS)).toBeCloseTo(1.12, 10);
  });

  it("prefixado aceita dias corridos por configuração", () => {
    const regras = {
      ...REGRAS_FISCAIS,
      capitalizacao: { ...REGRAS_FISCAIS.capitalizacao, prefixado: "dc365" as const },
    };
    expect(
      fatorBruto({ indexador: "pre", taxa: 12 }, { corridos: 365, uteis: 200 }, PREMISSAS, regras),
    ).toBeCloseTo(1.12, 10);
  });

  it("IPCA+ compõe inflação e juro real", () => {
    expect(fatorBruto({ indexador: "ipca", taxa: 6 }, dias, PREMISSAS)).toBeCloseTo(1.05 * 1.06, 10);
  });

  it("percentualDoCdi é o inverso do pós-fixado", () => {
    const fator = fatorBruto({ indexador: "pos", taxa: 92 }, { corridos: 365, uteis: 200 }, PREMISSAS);
    expect(percentualDoCdi(fator, 200, 13)).toBeCloseTo(92, 8);
  });
});

describe("simulação", () => {
  const investidor = { valor: 10_000, horizonteMeses: 24 };

  it("CDB: líquido é o bruto menos IR sobre o rendimento", () => {
    const s = simular(oferta(), investidor, PREMISSAS, DATA_BASE);
    expect(s.diasCorridos).toBe(730);
    expect(s.aliquotaIR).toBe(0.15);
    expect(s.ir).toBeCloseTo(s.rendimentoBruto * 0.15);
    expect(s.valorLiquido).toBeCloseTo(s.valorBruto - s.ir);
  });

  it("CDB de 100% do CDI vale exatamente 100% do CDI líquido", () => {
    const s = simular(oferta(), investidor, PREMISSAS, DATA_BASE);
    expect(s.pctCdiLiquido).toBeCloseTo(100, 8);
  });

  it("LCI não paga IR", () => {
    const s = simular(oferta({ tipo: "LCI", taxa: 92 }), investidor, PREMISSAS, DATA_BASE);
    expect(s.ir).toBe(0);
    expect(s.valorLiquido).toBe(s.valorBruto);
  });

  it("gross-up: CDB com a taxa equivalente empata com a LCI", () => {
    const lci = simular(
      oferta({ tipo: "LCI", taxa: 92, prazo: { tipo: "meses", meses: 12 } }),
      { valor: 10_000, horizonteMeses: 12 },
      PREMISSAS,
      DATA_BASE,
    );
    expect(lci.cdbEquivalentePctCdi).toBeGreaterThan(105);
    expect(lci.cdbEquivalentePctCdi).toBeLessThan(115);
    const cdb = simular(
      oferta({ taxa: lci.cdbEquivalentePctCdi, prazo: { tipo: "meses", meses: 12 } }),
      { valor: 10_000, horizonteMeses: 12 },
      PREMISSAS,
      DATA_BASE,
    );
    expect(cdb.valorLiquido).toBeCloseTo(lci.valorLiquido, 6);
  });

  it("gross-up de um CDB pós devolve a própria taxa", () => {
    const s = simular(oferta({ taxa: 115 }), investidor, PREMISSAS, DATA_BASE);
    expect(s.cdbEquivalentePctCdi).toBeCloseTo(115, 6);
  });

  it("vencimento antes do horizonte: usa o valor no vencimento e marca reinvestimento", () => {
    const s = simular(
      oferta({ prazo: { tipo: "meses", meses: 12 } }),
      investidor,
      PREMISSAS,
      DATA_BASE,
    );
    expect(s.situacao).toBe("vence_no_horizonte");
    expect(s.venceAntesDoHorizonte).toBe(true);
    expect(s.dataResgate).toBe(adicionarMeses(DATA_BASE, 12));
  });

  it("vencimento depois do horizonte sem liquidez fica bloqueado", () => {
    const s = simular(
      oferta({ prazo: { tipo: "meses", meses: 36 } }),
      investidor,
      PREMISSAS,
      DATA_BASE,
    );
    expect(s.situacao).toBe("bloqueado");
    expect(s.dataResgate).toBe(adicionarMeses(DATA_BASE, 24));
  });

  it("vencimento poucos dias depois do horizonte conta como vencimento no horizonte", () => {
    const horizonte = adicionarMeses(DATA_BASE, 24);
    const logo = adicionarDias(horizonte, 3);
    const s = simular(oferta({ prazo: { tipo: "data", data: logo } }), investidor, PREMISSAS, DATA_BASE);
    expect(s.situacao).toBe("vence_no_horizonte");
    expect(s.venceAntesDoHorizonte).toBe(false);
    expect(s.dataResgate).toBe(logo);
    // Passada a tolerância, volta a bloquear.
    const longe = adicionarDias(horizonte, 60);
    const b = simular(oferta({ prazo: { tipo: "data", data: longe } }), investidor, PREMISSAS, DATA_BASE);
    expect(b.situacao).toBe("bloqueado");
  });

  it("vencimento depois do horizonte com liquidez diária resgata no horizonte", () => {
    const s = simular(
      oferta({ liquidez: "diaria", prazo: { tipo: "meses", meses: 36 } }),
      investidor,
      PREMISSAS,
      DATA_BASE,
    );
    expect(s.situacao).toBe("resgate_antecipado");
  });

  it("carência cumprida dentro do horizonte libera o resgate; maior que ele, bloqueia", () => {
    const longa = { prazo: { tipo: "meses", meses: 36 } as const, liquidez: "carencia" as const };
    const cumprida = simular(oferta({ ...longa, carenciaMeses: 12 }), investidor, PREMISSAS, DATA_BASE);
    const pendente = simular(oferta({ ...longa, carenciaMeses: 30 }), investidor, PREMISSAS, DATA_BASE);
    expect(cumprida.situacao).toBe("resgate_antecipado");
    expect(pendente.situacao).toBe("bloqueado");
  });

  it("resgate em menos de 30 dias paga IOF", () => {
    const s = simular(
      oferta({ liquidez: "diaria", prazo: { tipo: "data", data: "2026-01-15" } }),
      investidor,
      PREMISSAS,
      DATA_BASE,
    );
    expect(s.diasCorridos).toBe(10);
    expect(s.iof).toBeCloseTo(s.rendimentoBruto * 0.66);
  });
});

describe("calendário", () => {
  it("reconhece feriados móveis de 2026", () => {
    const feriados = feriadosNacionais(2026);
    for (const dia of ["2026-02-16", "2026-02-17", "2026-04-03", "2026-06-04"]) {
      expect(feriados.has(dia)).toBe(true);
    }
  });

  it("calcula a Páscoa de anos conhecidos pela Sexta-feira Santa", () => {
    expect(feriadosNacionais(2025).has("2025-04-18")).toBe(true);
    expect(feriadosNacionais(2027).has("2027-03-26")).toBe(true);
  });

  it("fim de semana não é dia útil", () => {
    expect(ehDiaUtil("2026-01-10")).toBe(false);
    expect(ehDiaUtil("2026-01-12")).toBe(true);
  });

  it("um ano tem perto de 252 dias úteis", () => {
    const uteis = diasUteis("2026-01-01", "2027-01-01");
    expect(uteis).toBeGreaterThanOrEqual(247);
    expect(uteis).toBeLessThanOrEqual(254);
  });

  it("somar meses respeita o fim do mês", () => {
    expect(adicionarMeses("2026-01-31", 1)).toBe("2026-02-28");
    expect(adicionarMeses("2026-11-15", 3)).toBe("2027-02-15");
  });
});

describe("projeções", () => {
  const curva = [
    { ano: 2026, valor: 12 },
    { ano: 2027, valor: 10 },
  ];

  it("interpola a Selic entre a taxa atual e as âncoras de fim de ano", () => {
    // Base em outubro: 2 meses até dezembro, caindo de 14 para 12.
    expect(mediaSelicNoHorizonte(14, curva, "2026-10-15", 2)).toBeCloseTo((13 + 12) / 2);
  });

  it("após a última âncora a Selic fica constante", () => {
    expect(mediaSelicNoHorizonte(10, [{ ano: 2026, valor: 10 }], "2026-10-15", 48)).toBeCloseTo(10);
  });

  it("IPCA é ponderado pelos meses de cada ano", () => {
    const media = mediaIpcaNoHorizonte(
      [{ ano: 2026, valor: 6 }, { ano: 2027, valor: 3 }],
      5,
      "2026-10-15",
      4,
    );
    expect(media).toBeCloseTo((6 * 2 + 3 * 2) / 4);
  });

  it("aplicarProjecao mantém a diferença entre CDI e Selic", () => {
    const p = { ...PREMISSAS_PADRAO, selicAtual: 14, cdiAtual: 13.9, selicFimDeAno: [{ ano: 2026, valor: 14 }] };
    expect(aplicarProjecao(p, "2026-10-15", 12).cdiProjetado).toBeCloseTo(13.9);
  });

  it("projeção manual não é sobrescrita", () => {
    const p = { ...PREMISSAS_PADRAO, projecaoAutomatica: false, cdiProjetado: 9 };
    expect(aplicarProjecao(p, "2026-10-15", 12).cdiProjetado).toBe(9);
  });
});

describe("validação de cadastro", () => {
  it("LCI com carência abaixo do mínimo regulatório gera aviso", () => {
    const problemas = validarOferta(
      oferta({ tipo: "LCI", liquidez: "carencia", carenciaMeses: 3 }),
      DATA_BASE,
    );
    expect(problemas).toContain("LCI exige carência mínima de 6 meses.");
  });

  it("LCI indexada ao IPCA exige 36 meses, LCA 12", () => {
    const base = { indexador: "ipca", liquidez: "carencia", carenciaMeses: 9 } as const;
    expect(validarOferta(oferta({ ...base, tipo: "LCI" }), DATA_BASE)[0]).toMatch(/36 meses/);
    expect(validarOferta(oferta({ ...base, tipo: "LCA" }), DATA_BASE)[0]).toMatch(/12 meses/);
  });

  it("LCA com liquidez diária é apontada; CDB não", () => {
    expect(validarOferta(oferta({ tipo: "LCA", liquidez: "diaria" }), DATA_BASE)).toHaveLength(1);
    expect(validarOferta(oferta({ liquidez: "diaria" }), DATA_BASE)).toHaveLength(0);
  });

  it("LCI só no vencimento com prazo de 6 meses é válida", () => {
    expect(
      validarOferta(oferta({ tipo: "LCI", prazo: { tipo: "meses", meses: 6 } }), DATA_BASE),
    ).toEqual([]);
  });

  it("carência maior que o prazo e vencimento passado são apontados", () => {
    expect(
      validarOferta(oferta({ liquidez: "carencia", carenciaMeses: 30 }), DATA_BASE),
    ).toContain("A carência não pode ser maior que o prazo até o vencimento.");
    expect(
      validarOferta(oferta({ prazo: { tipo: "data", data: "2025-01-01" } }), DATA_BASE),
    ).toContain("O vencimento precisa ser uma data futura.");
  });
});

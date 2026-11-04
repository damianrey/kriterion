import type { Rating } from "@/lib/fixed-income/types";

/** Faixas de referência que dão significado absoluto às notas de renda fixa. */
export const FAIXAS_REFERENCIA = {
  rentabilidade: {
    /** % do CDI líquido que vale nota 0 e nota 100. */
    pctCdiLiquidoMin: 90,
    pctCdiLiquidoMax: 120,
    /** Acima disso, a oferta paga muito mais que o mercado: sinal de risco do emissor. */
    pctCdiLiquidoSuspeito: 130,
  },
  seguranca: {
    pesoFgc: 0.6,
    pesoRating: 0.4,
    notaRating: {
      AAA: 100,
      AA: 90,
      A: 80,
      BBB: 60,
      BB: 40,
      B: 25,
      CCC: 15,
      CC: 10,
      C: 5,
      nao_informado: 40,
    } satisfies Record<Rating, number>,
    /** Ratings considerados bons na red flag de exposição acima do FGC. */
    ratingsBons: ["AAA", "AA", "A"] as readonly Rating[],
  },
  liquidez: {
    diaria: 100,
    somenteVencimento: 10,
    /** Pontos [meses de carência, nota]. */
    carencia: [
      [1, 85],
      [3, 70],
      [6, 55],
      [12, 40],
      [24, 20],
    ] as ReadonlyArray<readonly [number, number]>,
  },
  aderencia: {
    /** Tolerância, em dias, para tratar vencimento e horizonte como coincidentes. */
    toleranciaDias: 15,
    coincide: 100,
    resgateLivre: 90,
    resgateAposCarencia: 75,
    bloqueado: 0,
    /** Nota de quem vence muito antes do horizonte; sobe até 100 quando coincide. */
    venceMuitoAntes: 30,
  },
  acessibilidade: {
    /** Pontos [aplicação mínima ÷ valor investido, nota]. */
    pontos: [
      [0.1, 100],
      [0.5, 80],
      [1, 50],
      [1.0001, 0],
    ] as ReadonlyArray<readonly [number, number]>,
  },
} as const;

import type { TipoOferta } from "@/lib/fixed-income/types";

/**
 * Único ponto de configuração das regras fiscais e regulatórias.
 * Se a legislação mudar, altere aqui: as funções de cálculo recebem este objeto.
 */
export interface RegrasFiscais {
  /** Data ISO em que estes parâmetros foram conferidos pela última vez. */
  conferidoEm: string;
  ir: {
    /** Faixas por dias corridos; `ateDias: null` é a faixa final. */
    faixas: ReadonlyArray<{ ateDias: number | null; aliquota: number }>;
    isentoPessoaFisica: Record<TipoOferta, boolean>;
  };
  iof: {
    incide: Record<TipoOferta, boolean>;
    /** Índice 0 = 1º dia; a partir do fim da tabela a alíquota é zero. */
    tabela: readonly number[];
  };
  carenciaMinimaMeses: Record<"LCI" | "LCA", { padrao: number; indicePrecos: number }>;
  fgc: {
    limitePorInstituicao: number;
    tetoGlobal: number;
    cobre: Record<TipoOferta, boolean>;
  };
  /** Tarifa da B3 sobre o saldo em títulos do Tesouro Direto. */
  custodiaTesouro: {
    /** Fração ao ano. */
    taxaAa: number;
    /** No Tesouro Selic, só o saldo acima deste valor por CPF paga custódia. */
    isencaoSelic: number;
  };
  capitalizacao: {
    diasUteisPorAno: number;
    diasCorridosPorAno: number;
    /** "du252" (padrão de mercado) ou "dc365" (dias corridos). */
    prefixado: "du252" | "dc365";
  };
}

export const REGRAS_FISCAIS: RegrasFiscais = {
  conferidoEm: "2026-10-30",
  ir: {
    faixas: [
      { ateDias: 180, aliquota: 0.225 },
      { ateDias: 360, aliquota: 0.2 },
      { ateDias: 720, aliquota: 0.175 },
      { ateDias: null, aliquota: 0.15 },
    ],
    isentoPessoaFisica: { CDB: false, LCI: true, LCA: true, Tesouro: false },
  },
  iof: {
    incide: { CDB: true, LCI: true, LCA: true, Tesouro: true },
    tabela: [
      0.96, 0.93, 0.9, 0.86, 0.83, 0.8, 0.76, 0.73, 0.7, 0.66, 0.63, 0.6, 0.56, 0.53, 0.5, 0.46,
      0.43, 0.4, 0.36, 0.33, 0.3, 0.26, 0.23, 0.2, 0.16, 0.13, 0.1, 0.06, 0.03,
    ],
  },
  // Resolução CMN 5.215/2025: 6 meses em geral; indexadas a preços mantêm 36 (LCI) e 12 (LCA).
  carenciaMinimaMeses: {
    LCI: { padrao: 6, indicePrecos: 36 },
    LCA: { padrao: 6, indicePrecos: 12 },
  },
  fgc: {
    limitePorInstituicao: 250_000,
    tetoGlobal: 1_000_000,
    // Título público não tem FGC: o risco é o do Tesouro Nacional.
    cobre: { CDB: true, LCI: true, LCA: true, Tesouro: false },
  },
  // Tabela de tarifas de Tesouro Direto da B3, conferida em 04/11/2026.
  custodiaTesouro: { taxaAa: 0.002, isencaoSelic: 10_000 },
  capitalizacao: {
    diasUteisPorAno: 252,
    diasCorridosPorAno: 365,
    prefixado: "du252",
  },
};

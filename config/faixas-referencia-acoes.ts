/** Faixas de referência da classe ações. Pontos [valor, nota], com interpolação linear. */
export const FAIXAS_ACOES = {
  /** ROE em %. */
  rentabilidade: [
    [0, 0],
    [10, 40],
    [15, 65],
    [25, 100],
  ],
  /** P/L: quanto menor, mais barato em relação ao lucro. Prejuízo vale zero. */
  preco: [
    [5, 100],
    [10, 80],
    [15, 60],
    [25, 30],
    [40, 0],
  ],
  /** Dívida líquida ÷ EBIT. Caixa líquido vale 100. */
  endividamento: [
    [0, 100],
    [2, 75],
    [4, 40],
    [7, 0],
  ],
  /** Dividend yield em %. */
  dividendos: [
    [0, 0],
    [3, 50],
    [6, 85],
    [10, 100],
  ],
  /** Volume financeiro médio por pregão, em R$. */
  liquidez: [
    [1_000_000, 0],
    [10_000_000, 40],
    [50_000_000, 70],
    [200_000_000, 100],
  ],
  alertas: {
    dividaAlta: 6,
    liquidezMinima: 1_000_000,
    dividendYieldAlto: 15,
    balancoAntigoDias: 270,
  },
} as const satisfies {
  rentabilidade: ReadonlyArray<readonly [number, number]>;
  preco: ReadonlyArray<readonly [number, number]>;
  endividamento: ReadonlyArray<readonly [number, number]>;
  dividendos: ReadonlyArray<readonly [number, number]>;
  liquidez: ReadonlyArray<readonly [number, number]>;
  alertas: Record<string, number>;
};

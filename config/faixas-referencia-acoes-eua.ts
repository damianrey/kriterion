/** Faixas das ações americanas: o mercado negocia a múltiplos maiores e paga menos dividendos. */
export const FAIXAS_ACOES_EUA = {
  /** ROE em %. */
  rentabilidade: [
    [0, 0],
    [10, 40],
    [18, 65],
    [30, 100],
  ],
  /** P/L: quanto menor, mais barato em relação ao lucro. Prejuízo vale zero. */
  preco: [
    [10, 100],
    [20, 75],
    [30, 50],
    [45, 25],
    [70, 0],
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
    [1.5, 50],
    [3, 85],
    [5, 100],
  ],
  alertas: {
    dividaAlta: 6,
    dividendYieldAlto: 10,
  },
} as const;

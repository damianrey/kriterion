import type { AcaoSelecionada } from "../lib/acoes/types";

/** Mesma categoria de propósito: a nota de ETFs só forma ranking entre fundos parecidos. */
export const ETFS_PADRAO: AcaoSelecionada[] = [
  { ticker: "BOVA11", cor: 0 },
  { ticker: "BOVV11", cor: 1 },
  { ticker: "BOVX11", cor: 2 },
  { ticker: "BBOV11", cor: 3 },
  { ticker: "IBOB11", cor: 4 },
];

export const ETFS_EUA_PADRAO: AcaoSelecionada[] = [
  { ticker: "VOO", cor: 0 },
  { ticker: "IVV", cor: 1 },
  { ticker: "SPYM", cor: 2 },
  { ticker: "SPY", cor: 3 },
];

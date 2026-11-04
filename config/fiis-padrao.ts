import type { AcaoSelecionada } from "../lib/acoes/types";

/** Todos de tijolo, de propósito: a nota de FIIs só forma ranking entre fundos do mesmo tipo. */
export const FIIS_PADRAO: AcaoSelecionada[] = [
  { ticker: "HGLG11", cor: 0 },
  { ticker: "BTLG11", cor: 1 },
  { ticker: "XPML11", cor: 2 },
  { ticker: "KNRI11", cor: 3 },
  { ticker: "VISC11", cor: 4 },
];

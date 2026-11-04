import type { AcaoSelecionada } from "@/lib/acoes/types";

/** Ações muito negociadas de setores diferentes, só para abrir a comparação preenchida. */
export const ACOES_PADRAO: AcaoSelecionada[] = [
  { ticker: "PETR4", cor: 0 },
  { ticker: "VALE3", cor: 1 },
  { ticker: "ITUB4", cor: 2 },
  { ticker: "WEGE3", cor: 3 },
  { ticker: "BBAS3", cor: 4 },
];

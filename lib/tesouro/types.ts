export interface TituloTesouro {
  /** Indexador e vencimento, como "selic-2031-03-01" ou "renda-2049-12-15". */
  id: string;
  /** Como o Tesouro Direto exibe, por exemplo "Tesouro Selic 2031". No Renda+ e no Educa+, o ano
   * é o da primeira parcela, como "Tesouro Renda+ 2030". */
  nome: string;
  indexador: "selic" | "pre" | "ipca";
  /**
   * Como paga: tudo no vencimento, juros semestrais, ou parcelas mensais (Renda+ e Educa+). O
   * mesmo tipo de lib/fixed-income, repetido aqui porque o script de dados roda fora do Next.
   */
  fluxo: "unico" | "semestral" | "renda" | "educa";
  /** Data ISO. No Renda+ e no Educa+, a da última parcela. */
  vencimento: string;
  /** Taxa de compra em % a.a.: prefixada, ou spread sobre a Selic ou o IPCA. */
  taxa: number;
  /** Preço unitário de compra, em R$. */
  pu: number;
  /** Investimento mínimo estimado: 1% do preço, com piso de R$ 30. */
  minimo: number;
}

export interface BaseTesouro {
  geradoEm: string;
  /** Dia das taxas, em ISO. */
  dataBase: string;
  /** Última venda publicada, usada para saber o que está à venda. */
  ultimaVenda: string;
  titulos: TituloTesouro[];
}

export interface HistoricoTesouro {
  geradoEm: string;
  /** Por id do título: [data ISO, taxa de compra em % a.a.], uma por semana, em ordem de data. */
  series: Record<string, [string, number][]>;
}

/** Onde a taxa de hoje fica no histórico do título. */
export interface PosicaoDaTaxa {
  /** Fração (0 a 1) das semanas com taxa menor que a de hoje. */
  percentil: number;
  minimo: number;
  maximo: number;
  mediana: number;
  /** Primeira data da série, em ISO. */
  desde: string;
}

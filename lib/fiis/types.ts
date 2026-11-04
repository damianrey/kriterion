import type { GrupoSetor } from "../../config/setores-acoes";
import type { AcaoSelecionada } from "../acoes/types";
import type { Perfil, Pesos, ResultadoPontuacao } from "../engine/types";

/** Pela carteira informada à CVM: o segmento declarado pelo próprio fundo nem sempre bate com ela. */
export type TipoFii = "tijolo" | "papel" | "fundo-de-fundos" | "hibrido";

/** Registro por código em data/fiis.json, gerado por `npm run dados:fiis`. */
export interface Fii {
  t: string;
  cnpj: string;
  nome: string;
  tipo: TipoFii;
  /** Segmento declarado à CVM, só para referência. */
  segmento: string;
  /** Parte da carteira, de 0 a 1, em imóveis, em recebíveis e em cotas de outros FIIs. */
  composicao: { imoveis: number; papel: number; fundos: number };
  /** Último fechamento na B3. */
  preco: number;
  /** Volume financeiro médio por pregão, em R$. */
  volume: number;
  /** Valor patrimonial por cota no último informe. */
  vpCota: number;
  patrimonio: number;
  /** Rendimentos por cota nos últimos 12 meses, estimados pelo informe mensal. */
  rendimento12m: number;
  /** Meses de informe usados no rendimento: com menos de 12, o valor foi anualizado. */
  mesesRendimento: number;
  /** Desvio padrão dividido pela média dos rendimentos mensais. Menor é mais estável. */
  variacaoRendimento: number;
  /** Taxa de administração e gestão, em % ao ano. */
  taxaAdm: number;
  cotistas: number;
  /** Houve devolução de capital nos últimos 12 meses: parte do rendimento pode ser amortização. */
  amortizou: boolean;
  publicoQualificado: boolean;
  dataInforme: string;
}

export interface BaseFiis {
  geradoEm: string;
  dataCotacao: string;
  fiis: Fii[];
}

export type IdIndicadorFii =
  | "rendimento"
  | "preco"
  | "estabilidade"
  | "custo"
  | "liquidez"
  | "patrimonio";

export interface MetricasFii {
  /** Rendimento de 12 meses sobre o preço, em %. */
  dividendYield: number;
  pvp: number;
}

export interface ContextoFii {
  fii: Fii;
  metricas: MetricasFii;
}

export interface AlertaFii {
  id: string;
  severidade: "info" | "aviso" | "critico";
  mensagem: string;
}

export interface ResultadoFii {
  fii: Fii;
  cor: number;
  grupo: GrupoSetor;
  metricas: MetricasFii;
  pontuacao: ResultadoPontuacao<IdIndicadorFii>;
  alertas: AlertaFii[];
}

export interface ResultadoComparacaoFiis {
  resultados: ResultadoFii[];
  /** Ordem pela nota. Vazia com tipos diferentes, que não formam ranking. */
  ranking: string[];
  mesmoTipo: boolean;
  resumo: string[];
}

export interface EntradaFiis {
  selecao: readonly AcaoSelecionada[];
  base: readonly Fii[];
  perfil: Perfil;
  precisaLiquidez?: boolean;
  pesosManuais?: Pesos<IdIndicadorFii> | null;
}

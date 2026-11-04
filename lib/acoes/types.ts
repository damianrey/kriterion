import type { GrupoSetor } from "../../config/setores-acoes";
import type { ConfiguracaoClasse, Perfil, Pesos, ResultadoPontuacao } from "../engine/types";

export interface CotacaoB3 {
  preco: number;
  volume: number;
  /** Liga a cota de FII ao fundo na CVM. */
  isin: string;
}

/** Registro por ticker em data/acoes.json, gerado por `npm run dados:acoes`. */
export interface FundamentosAcao {
  t: string;
  nome: string;
  setor: string;
  /** Último fechamento disponível. */
  preco: number;
  /** Data do preço, quando varia por ação. */
  dataPreco?: string;
  /** Volume financeiro médio por pregão, em R$. Zero onde não há fonte aberta. */
  volume: number;
  acoes: number;
  lucro12m: number;
  receita12m: number | null;
  ebit12m: number | null;
  patrimonio: number;
  /** Null em bancos e seguradoras, onde o indicador não se aplica. */
  dividaLiquida: number | null;
  dividendosAno: number;
  financeiro: boolean;
  /** Data ISO do último balanço. */
  dataBalanco: string;
}

export interface BaseAcoes {
  geradoEm: string;
  dataCotacao: string;
  /** Dólar PTAX da geração da base, só na base americana. */
  dolar?: { valor: number; data: string };
  acoes: FundamentosAcao[];
}

export interface AcaoSelecionada {
  ticker: string;
  /** Posição fixa na paleta: a cor acompanha a ação. */
  cor: number;
}

export type IdIndicadorAcao =
  | "rentabilidade"
  | "preco"
  | "endividamento"
  | "dividendos"
  | "liquidez";

export interface MetricasAcao {
  preco: number;
  /** Null quando a empresa teve prejuízo em 12 meses. */
  pl: number | null;
  pvp: number | null;
  /** ROE em %. Null com patrimônio negativo. */
  roe: number | null;
  margemLiquida: number | null;
  dividendYield: number;
  /** Null se não se aplicar ou não der para calcular. */
  dividaLiquidaEbit: number | null;
  /** Empresa com mais caixa que dívida. */
  caixaLiquido: boolean;
  valorMercado: number;
  volume: number;
}

type Pontos = ReadonlyArray<readonly [number, number]>;

/** O que muda entre bolsas: a régua, a moeda, os setores e de onde vêm os dados. */
export interface MercadoAcoes {
  id: "br" | "eua";
  classe: ConfiguracaoClasse<ContextoAcao, IdIndicadorAcao>;
  faixas: {
    preco: Pontos;
    endividamento: Pontos;
    alertas: { dividaAlta: number; dividendYieldAlto: number };
  };
  grupoDoSetor: (setor: string) => GrupoSetor;
  formatarMoeda: (valor: number) => string;
  simboloMoeda: string;
  urlBase: string;
  exemploTicker: string;
  /** Acima disso, avisa que a atualização automática pode ter falhado. */
  diasBaseDefasada: number;
}

export interface ContextoAcao {
  acao: FundamentosAcao;
  metricas: MetricasAcao;
  grupo: GrupoSetor;
  /** Data ISO da simulação. */
  dataBase: string;
}

export interface AlertaAcao {
  id: string;
  severidade: "info" | "aviso" | "critico";
  mensagem: string;
}

export interface ResultadoAcao {
  acao: FundamentosAcao;
  cor: number;
  metricas: MetricasAcao;
  grupo: GrupoSetor;
  pontuacao: ResultadoPontuacao<IdIndicadorAcao>;
  alertas: AlertaAcao[];
}

export interface ResultadoComparacaoAcoes {
  resultados: ResultadoAcao[];
  ranking: string[];
  resumo: string[];
}

export interface EntradaAcoes {
  selecao: readonly AcaoSelecionada[];
  base: readonly FundamentosAcao[];
  perfil: Perfil;
  precisaLiquidez: boolean;
  dataBase: string;
  /** Pesos escolhidos à mão; quando presentes, substituem perfil e ajustes. */
  pesosManuais?: Pesos<IdIndicadorAcao> | null;
  /** Preços mais recentes por ticker, quando disponíveis. */
  precos?: Record<string, number>;
  /** Bolsa das ações; o padrão é a brasileira. */
  mercado?: MercadoAcoes;
}

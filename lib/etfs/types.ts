import type { GrupoSetor } from "../../config/setores-acoes";
import type { AcaoSelecionada } from "../acoes/types";
import type { ConfiguracaoClasse, Pesos, ResultadoPontuacao } from "../engine/types";

export type IdCategoriaEtf =
  | "ibovespa"
  | "small-caps"
  | "brasil-amplo"
  | "setores-dividendos"
  | "sp500"
  | "tecnologia-eua"
  | "global"
  | "ouro-dolar"
  | "cripto"
  | "eua-sp500"
  | "eua-amplo"
  | "eua-crescimento"
  | "eua-valor-dividendos"
  | "eua-menores"
  | "eua-tecnologia"
  | "eua-setores"
  | "eua-mundo"
  | "eua-desenvolvidos"
  | "eua-emergentes"
  | "eua-tesouro"
  | "eua-credito"
  | "eua-agregado"
  | "eua-metais"
  | "eua-cripto";

/**
 * "gestora": conferida no site de quem gere o fundo. "agregador": ainda sem essa conferência.
 * "sec": lida de um documento entregue à SEC.
 */
export type FonteTaxa = "gestora" | "agregador" | "sec";

/** Linha da tabela mantida à mão: a CVM não publica o código nem a taxa dos ETFs. */
export interface EtfCadastrado {
  t: string;
  cnpj: string;
  nome: string;
  categoria: IdCategoriaEtf;
  /** Taxa total anual, em %. */
  taxa: number;
  fonteTaxa: FonteTaxa;
  urlTaxa: string;
}

/** Registro por ticker em data/etfs.json e data/etfs-eua.json. */
export interface Etf extends Omit<EtfCadastrado, "cnpj"> {
  cnpj?: string;
  /** Último preço da base, na moeda do mercado. */
  preco: number;
  /** Só nos EUA: a fonte aberta traz o preço com semanas de atraso. */
  dataPreco?: string;
  /** Volume financeiro médio por pregão. Zero nos EUA, sem fonte aberta por ETF. */
  volume: number;
  patrimonio: number;
  dataPatrimonio: string;
  /** Data do documento de onde saiu a taxa, nos EUA. */
  dataTaxa?: string;
  /** O patrimônio soma outras classes do fundo além do ETF, como é comum na Vanguard. */
  todasAsClasses?: boolean;
}

export interface BaseEtfs {
  geradoEm: string;
  dataCotacao: string;
  /** Data da última conferência das taxas. */
  taxasConferidasEm: string;
  /** Dólar PTAX de referência, só nos EUA. */
  dolar?: { valor: number; data: string };
  etfs: Etf[];
}

/** O que muda entre os ETFs da B3 e os dos EUA. O restante da comparação é igual. */
export interface MercadoEtfs {
  id: "br" | "eua";
  classe: ConfiguracaoClasse<ContextoEtf, IdIndicadorEtf>;
  formatarMoeda: (valor: number) => string;
  simboloMoeda: string;
  urlBase: string;
  exemploTicker: string;
  diasBaseDefasada: number;
}

export type IdIndicadorEtf = "custo" | "liquidez" | "patrimonio";

export interface ContextoEtf {
  etf: Etf;
}

export interface AlertaEtf {
  id: string;
  severidade: "info" | "aviso" | "critico";
  mensagem: string;
}

export interface ResultadoEtf {
  etf: Etf;
  cor: number;
  grupo: GrupoSetor;
  pontuacao: ResultadoPontuacao<IdIndicadorEtf>;
  alertas: AlertaEtf[];
}

export interface ResultadoComparacaoEtfs {
  resultados: ResultadoEtf[];
  /** Ordem pela nota. Vazia com categorias diferentes, que não formam ranking. */
  ranking: string[];
  mesmaCategoria: boolean;
  resumo: string[];
}

export interface EntradaEtfs {
  selecao: readonly AcaoSelecionada[];
  base: readonly Etf[];
  /** B3, se omitido. */
  mercado?: MercadoEtfs;
  pesosManuais?: Pesos<IdIndicadorEtf> | null;
}

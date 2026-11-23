import type { Perfil, ResultadoPontuacao, Pesos } from "@/lib/engine/types";

/** "Tesouro" é o Tesouro Direto: título público, sem FGC e com custódia da B3. */
export type TipoOferta = "CDB" | "LCI" | "LCA" | "Tesouro";
/** "selic" só existe no Tesouro Selic: a taxa é o acréscimo sobre a Selic. */
export type Indexador = "pos" | "pre" | "ipca" | "selic";
/**
 * Como o título do Tesouro paga: tudo no vencimento ("unico"), juros a cada seis meses
 * ("semestral") ou em parcelas mensais depois de uma data de conversão ("renda", o Renda+, e
 * "educa", o Educa+).
 */
export type FluxoTesouro = "unico" | "semestral" | "renda" | "educa";
/**
 * Onde entram os pagamentos de títulos que pagam antes do vencimento: na taxa do próprio
 * título, no Tesouro Selic, ou parados até o resgate.
 */
export type Reinvestimento = "taxa" | "selic" | "parado";
export type TipoLiquidez = "diaria" | "carencia" | "vencimento";
export type Rating =
  | "AAA"
  | "AA"
  | "A"
  | "BBB"
  | "BB"
  | "B"
  | "CCC"
  | "CC"
  | "C"
  | "nao_informado";

export type PrazoOferta =
  | { tipo: "meses"; meses: number }
  /** Data ISO (AAAA-MM-DD). */
  | { tipo: "data"; data: string };

export interface Oferta {
  id: string;
  /** Posição fixa na paleta de gráficos: a cor acompanha a oferta. */
  cor: number;
  nome: string;
  instituicao: string;
  tipo: TipoOferta;
  indexador: Indexador;
  /** % do CDI (pós), % a.a. (pré), spread sobre o IPCA (híbrido) ou sobre a Selic, em % a.a. */
  taxa: number;
  prazo: PrazoOferta;
  liquidez: TipoLiquidez;
  /** Usado só quando `liquidez` é "carencia". */
  carenciaMeses: number;
  aplicacaoMinima: number;
  rating: Rating;
  /** Só no Tesouro. Ausente é "unico": o valor sai todo no vencimento ou no resgate. */
  fluxo?: FluxoTesouro;
}

export interface Investidor {
  valor: number;
  horizonteMeses: number;
  precisaLiquidez: boolean;
  perfil: Perfil;
  /**
   * Quando ativo, soma o valor de todas as ofertas da mesma instituição na
   * verificação do FGC (carteira). Desativado, trata as ofertas como alternativas.
   */
  somarExposicao: boolean;
  /** Aporte todo mês além do valor inicial; zero ou ausente simula só a aplicação inicial. */
  aporteMensal?: number;
}

export interface CurvaAnual {
  ano: number;
  valor: number;
}

/** Taxas em % a.a. */
export interface Premissas {
  cdiAtual: number;
  selicAtual: number;
  cdiProjetado: number;
  ipcaProjetado: number;
  ipca12Meses: number;
  /** Quando verdadeiro, as projeções acompanham o horizonte a partir da curva Focus. */
  projecaoAutomatica: boolean;
  /** Destino dos juros semestrais e das parcelas do Renda+ e do Educa+ recebidos até o resgate. */
  reinvestimento: Reinvestimento;
  selicFimDeAno: CurvaAnual[];
  ipcaAnual: CurvaAnual[];
  origem: "bcb" | "padrao";
  /** Data ISO da última atualização dos dados de mercado. */
  atualizadoEm: string;
  /** Data ISO do último Boletim Focus usado, se houver. */
  dataFocus: string | null;
}

export type IdIndicador =
  | "rentabilidade"
  | "seguranca"
  | "liquidez"
  | "aderencia"
  | "acessibilidade";

export type SituacaoPrazo =
  /** O vencimento cai no horizonte ou antes dele. */
  | "vence_no_horizonte"
  /** Vence depois, mas pode ser resgatado no horizonte. */
  | "resgate_antecipado"
  /** Vence depois e não há como resgatar no horizonte. */
  | "bloqueado";

export interface Simulacao {
  situacao: SituacaoPrazo;
  dataVencimento: string;
  dataResgate: string;
  diasCorridos: number;
  diasUteis: number;
  venceAntesDoHorizonte: boolean;
  valorInvestido: number;
  valorBruto: number;
  rendimentoBruto: number;
  iof: number;
  ir: number;
  /** Taxa de custódia da B3 no período. Só no Tesouro Direto; zero nas demais. */
  custodia: number;
  aliquotaIR: number;
  valorLiquido: number;
  /** Taxa líquida anualizada (base 252), em %. */
  rentabilidadeLiquidaAa: number;
  /** Quanto o rendimento líquido representa do CDI bruto, em % do CDI. */
  pctCdiBruto: number;
  /** Comparação com um CDB de 100% do CDI após os mesmos impostos: a métrica da nota. */
  pctCdiLiquido: number;
  /** % do CDI que um CDB tributado precisaria pagar para empatar. */
  cdbEquivalentePctCdi: number;
  /** Taxa bruta anual que um CDB tributado precisaria pagar para empatar, em %. */
  cdbEquivalenteTaxaAa: number;
  /**
   * Só com aportes mensais: valor, quantos entraram, quantos ficaram depois do vencimento e
   * quantos ainda estariam em carência na data de resgate.
   */
  aportes?: { mensal: number; quantidade: number; foraDoPrazo: number; emCarencia: number };
}

export type Severidade = "info" | "aviso" | "critico";

export interface Alerta {
  id: string;
  severidade: Severidade;
  mensagem: string;
}

export interface ContextoRendaFixa {
  oferta: Oferta;
  investidor: Investidor;
  simulacao: Simulacao;
  /** Valor considerado na instituição para o limite do FGC. */
  exposicaoInstituicao: number;
}

export interface ResultadoOferta {
  oferta: Oferta;
  simulacao: Simulacao;
  exposicaoInstituicao: number;
  pontuacao: ResultadoPontuacao<IdIndicador>;
  alertas: Alerta[];
}

export interface PontoEvolucao {
  mes: number;
  /** Valor líquido por oferta (id → R$), se resgatado naquele mês. */
  valores: Record<string, number>;
  /** Só com aportes mensais: total aplicado até o mês. */
  investido?: number;
}

export interface ResultadoComparacao {
  pesos: Pesos<IdIndicador>;
  resultados: ResultadoOferta[];
  /** Ids ordenados pela nota, com desempate pela rentabilidade líquida. */
  ranking: string[];
  evolucao: PontoEvolucao[];
  resumo: string[];
}

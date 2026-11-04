/**
 * Tipos do motor de pontuação genérico. Nada aqui conhece renda fixa: cada
 * classe de ativo fornece uma `ConfiguracaoClasse` e os valores dos indicadores.
 */

export type Perfil = "conservador" | "moderado" | "arrojado";

export type Classificacao = "destaque" | "neutro" | "atencao";

/** Como converter o valor bruto de um indicador para a escala 0–100. */
export type RegraNormalizacao =
  /** `min` vira 0 e `max` vira 100; aceita `min > max` para escalas invertidas. */
  | { tipo: "linear"; min: number; max: number }
  /** Interpolação linear entre pontos [valor, nota]; fora da faixa, usa a nota da ponta. */
  | { tipo: "pontos"; pontos: ReadonlyArray<readonly [number, number]> }
  /** O valor já está em 0–100. */
  | { tipo: "direta" };

export interface DefinicaoIndicador<Id extends string = string> {
  id: Id;
  rotulo: string;
  /** Explicação em linguagem simples, exibida nas dicas da interface. */
  descricao: string;
  normalizacao: RegraNormalizacao;
}

/** Valor calculado de um indicador para um item avaliado. */
export interface Indicador<Id extends string = string> {
  id: Id;
  valor: number;
  /** Valor pronto para exibição, por exemplo "108,3% do CDI líquido". */
  valorTexto: string;
  /** Substitui a regra da classe só para este item, como faixas por setor. */
  normalizacao?: RegraNormalizacao;
}

export type Pesos<Id extends string = string> = Record<Id, number>;

/** Fixa o peso de um indicador quando uma condição do investidor está ativa. */
export interface AjustePeso<Id extends string = string> {
  condicao: string;
  indicador: Id;
  peso: number;
}

export interface RegraRedFlag<Ctx> {
  id: string;
  ativa: (contexto: Ctx) => boolean;
  mensagem: (contexto: Ctx) => string;
}

export interface FaixaClassificacao {
  classificacao: Classificacao;
  /** Nota mínima (inclusiva). */
  notaMinima: number;
}

export interface ConfiguracaoClasse<Ctx, Id extends string = string> {
  id: string;
  rotulo: string;
  indicadores: ReadonlyArray<DefinicaoIndicador<Id>>;
  pesosPorPerfil: Record<Perfil, Pesos<Id>>;
  ajustesDePeso: ReadonlyArray<AjustePeso<Id>>;
  redFlags: ReadonlyArray<RegraRedFlag<Ctx>>;
  notaMaximaComRedFlag: number;
  /** Ordem decrescente de `notaMinima`. */
  faixas: ReadonlyArray<FaixaClassificacao>;
}

export interface Contribuicao<Id extends string = string> {
  id: Id;
  rotulo: string;
  valor: number;
  valorTexto: string;
  notaNormalizada: number;
  /** Fração de 0 a 1; a soma dos pesos é 1. */
  peso: number;
  pontos: number;
}

export interface RedFlagAtiva {
  id: string;
  mensagem: string;
}

export interface ResultadoPontuacao<Id extends string = string> {
  /** Nota final inteira, já com o limite das red flags. */
  nota: number;
  /** Soma dos pontos antes do limite. */
  notaSemLimite: number;
  classificacao: Classificacao;
  limitadaPorRedFlag: boolean;
  redFlags: RedFlagAtiva[];
  contribuicoes: Contribuicao<Id>[];
}

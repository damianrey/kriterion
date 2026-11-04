import { normalizarPesos } from "@/lib/engine/pontuacao";

export type ModoDivisao = "iguais" | "nota" | "manual";
export type IdCenario = "pessimista" | "base" | "otimista";

/** O que fica salvo por aba. O valor é um só, o "valor a investir" do investidor. */
export interface ConfiguracaoSimulador {
  modo: ModoDivisao;
  /** Por ticker, no modo manual. São reescalados para somar 100%. */
  percentuais: Record<string, number>;
  /** Variação do preço em 1 ano, em %, escolhida por quem simula. */
  variacoes: Record<IdCenario, number>;
  /** Variação do dólar em 1 ano, em %. Só afeta ações cotadas em dólar. */
  variacaoDolar: number;
}

export interface ParametrosSimulador extends ConfiguracaoSimulador {
  /** Valor total, em reais. */
  valor: number;
}

export interface AcaoSimulada {
  ticker: string;
  nota: number;
  /** Em %, sobre o preço usado na comparação. */
  dividendYield: number;
}

export interface LinhaSimulacao {
  ticker: string;
  /** Parte do valor, de 0 a 1. */
  fracao: number;
  aporte: number;
  dividendos: number;
  /** Valor final com dividendos, por cenário. */
  finais: Record<IdCenario, number>;
}

export interface ResultadoSimulacao {
  linhas: LinhaSimulacao[];
  dividendos: number;
  finais: Record<IdCenario, number>;
}

const IDS: readonly IdCenario[] = ["pessimista", "base", "otimista"];

/** Devolve a parte de cada ação. Sem nenhum peso válido, divide em partes iguais. */
export function dividirValor(
  acoes: readonly AcaoSimulada[],
  { modo, percentuais }: Pick<ParametrosSimulador, "modo" | "percentuais">,
): Record<string, number> {
  const peso = ({ ticker, nota }: AcaoSimulada) =>
    modo === "iguais" ? 1 : modo === "nota" ? nota : (percentuais[ticker] ?? 0);
  return normalizarPesos(Object.fromEntries(acoes.map((acao) => [acao.ticker, peso(acao)])));
}

/** Conta hipotética de 1 ano, sem impostos, custos ou reinvestimento de dividendos. */
export function simular(
  acoes: readonly AcaoSimulada[],
  parametros: ParametrosSimulador,
): ResultadoSimulacao {
  const fracoes = dividirValor(acoes, parametros);
  const cambio = 1 + parametros.variacaoDolar / 100;
  const linhas = acoes.map(({ ticker, dividendYield }): LinhaSimulacao => {
    const fracao = fracoes[ticker];
    const aporte = parametros.valor * fracao;
    const dividendos = aporte * (dividendYield / 100) * cambio;
    const finalDe = (id: IdCenario) =>
      aporte * (1 + parametros.variacoes[id] / 100) * cambio + dividendos;
    return {
      ticker,
      fracao,
      aporte,
      dividendos,
      finais: { pessimista: finalDe("pessimista"), base: finalDe("base"), otimista: finalDe("otimista") },
    };
  });
  const totalDe = (id: IdCenario) => linhas.reduce((soma, linha) => soma + linha.finais[id], 0);
  return {
    linhas,
    dividendos: linhas.reduce((soma, linha) => soma + linha.dividendos, 0),
    finais: Object.fromEntries(IDS.map((id) => [id, totalDe(id)])) as Record<IdCenario, number>,
  };
}

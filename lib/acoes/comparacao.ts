import { MERCADO_BR } from "@/config/classes/acoes";
import type { GrupoSetor } from "@/config/setores-acoes";
import { normalizarPesos, pontuar, resolverPesos } from "@/lib/engine/pontuacao";
import type { Indicador, Pesos } from "@/lib/engine/types";
import { formatarNumero, formatarPercentual } from "@/lib/format";
import type {
  AlertaAcao,
  ContextoAcao,
  EntradaAcoes,
  FundamentosAcao,
  IdIndicadorAcao,
  MercadoAcoes,
  MetricasAcao,
  ResultadoAcao,
  ResultadoComparacaoAcoes,
} from "./types";

/** Nota exibida onde o indicador não se aplica. O peso é zero, então não afeta o resultado. */
const NOTA_NAO_APLICAVEL = 50;
/** Valores acima das faixas: fazem prejuízo e patrimônio negativo valerem nota zero. */
const PL_SEM_LUCRO = 1_000;
const DIVIDA_SEM_EBIT = 1_000;

export function calcularMetricas(acao: FundamentosAcao, precoAtual?: number): MetricasAcao {
  const preco = precoAtual ?? acao.preco;
  const valorMercado = preco * acao.acoes;
  const { lucro12m, patrimonio, receita12m, ebit12m, dividaLiquida } = acao;
  const temDivida = dividaLiquida !== null && dividaLiquida > 0;
  return {
    preco,
    pl: lucro12m > 0 ? valorMercado / lucro12m : null,
    pvp: patrimonio > 0 ? valorMercado / patrimonio : null,
    roe: patrimonio > 0 ? (lucro12m / patrimonio) * 100 : null,
    margemLiquida: receita12m && receita12m > 0 ? (lucro12m / receita12m) * 100 : null,
    dividendYield: (acao.dividendosAno / valorMercado) * 100,
    dividaLiquidaEbit:
      temDivida && ebit12m !== null && ebit12m > 0 ? dividaLiquida / ebit12m : null,
    caixaLiquido: dividaLiquida !== null && dividaLiquida <= 0,
    valorMercado,
    volume: acao.volume,
  };
}

/** Faixa da régua geral com os valores multiplicados pelo fator do setor. */
function faixaDoSetor(pontos: ReadonlyArray<readonly [number, number]>, fator: number) {
  return { tipo: "pontos" as const, pontos: pontos.map(([valor, nota]) => [valor * fator, nota] as const) };
}

/** Indicador de dívida só existe para quem tem dívida calculável: não para bancos. */
function dividaSeAplica(acao: FundamentosAcao): boolean {
  return acao.dividaLiquida !== null;
}

function indicadorEndividamento(
  acao: FundamentosAcao,
  m: MetricasAcao,
  grupo: GrupoSetor,
  mercado: MercadoAcoes,
): Indicador<IdIndicadorAcao> {
  if (!dividaSeAplica(acao)) {
    return {
      id: "endividamento",
      valor: 0,
      valorTexto: acao.financeiro ? "Não se aplica" : "Não identificada",
    };
  }
  if (m.caixaLiquido) return { id: "endividamento", valor: 0, valorTexto: "Caixa líquido" };
  if (m.dividaLiquidaEbit === null) {
    return { id: "endividamento", valor: DIVIDA_SEM_EBIT, valorTexto: "Dívida com EBIT negativo" };
  }
  return {
    id: "endividamento",
    valor: m.dividaLiquidaEbit,
    valorTexto: `${formatarNumero(m.dividaLiquidaEbit, 1)} × EBIT`,
    normalizacao: faixaDoSetor(mercado.faixas.endividamento, grupo.fatorDivida),
  };
}

export function calcularIndicadoresAcao(
  acao: FundamentosAcao,
  m: MetricasAcao,
  grupo: GrupoSetor,
  mercado: MercadoAcoes = MERCADO_BR,
): Indicador<IdIndicadorAcao>[] {
  return [
    {
      id: "rentabilidade",
      valor: m.roe ?? -1,
      valorTexto: m.roe === null ? "Patrimônio negativo" : `ROE de ${formatarPercentual(m.roe, 1)}`,
    },
    {
      id: "preco",
      valor: m.pl ?? PL_SEM_LUCRO,
      valorTexto: m.pl === null ? "Sem lucro" : `P/L de ${formatarNumero(m.pl, 1)}`,
      normalizacao: faixaDoSetor(mercado.faixas.preco, grupo.fatorPl),
    },
    indicadorEndividamento(acao, m, grupo, mercado),
    {
      id: "dividendos",
      valor: m.dividendYield,
      valorTexto: `Yield de ${formatarPercentual(m.dividendYield, 1)}`,
    },
    {
      id: "liquidez",
      valor: m.volume,
      valorTexto: `${formatarVolume(m.volume, mercado)} por pregão`,
    },
  ];
}

export function formatarVolume(
  valor: number,
  { simboloMoeda, formatarMoeda }: Pick<MercadoAcoes, "simboloMoeda" | "formatarMoeda"> = MERCADO_BR,
): string {
  if (valor >= 1e12) return `${simboloMoeda} ${formatarNumero(valor / 1e12, 1)} tri`;
  if (valor >= 1e9) return `${simboloMoeda} ${formatarNumero(valor / 1e9, 1)} bi`;
  if (valor >= 1e6) return `${simboloMoeda} ${formatarNumero(valor / 1e6, 1)} mi`;
  return formatarMoeda(valor);
}

function montarAlertas(
  contexto: ContextoAcao,
  redFlags: string[],
  mercado: MercadoAcoes,
): AlertaAcao[] {
  const { acao, metricas } = contexto;
  const alertas: AlertaAcao[] = redFlags.map((mensagem, i) => ({
    id: `red-flag-${i}`,
    severidade: "critico",
    mensagem,
  }));
  if (metricas.dividendYield > mercado.faixas.alertas.dividendYieldAlto) {
    alertas.push({
      id: "yield_alto",
      severidade: "aviso",
      mensagem: `Yield de ${formatarPercentual(metricas.dividendYield, 1)}, bem alto: pode incluir pagamento extraordinário, que não se repete.`,
    });
  }
  if (acao.financeiro) {
    alertas.push({
      id: "financeira",
      severidade: "info",
      mensagem: "Instituição financeira: endividamento não se aplica, e o peso foi redistribuído.",
    });
  } else if (!dividaSeAplica(acao)) {
    alertas.push({
      id: "divida_nao_identificada",
      severidade: "aviso",
      mensagem: "A dívida não foi identificada no balanço entregue à SEC, e o peso foi redistribuído.",
    });
  }
  return alertas;
}

function gerarResumo(resultados: readonly ResultadoAcao[], ranking: readonly string[]): string[] {
  const porTicker = (ticker: string) => resultados.find(({ acao }) => acao.t === ticker)!;
  const lider = porTicker(ranking[0]);
  const { roe, pl } = lider.metricas;
  const detalhes = [
    roe === null ? null : `ROE de ${formatarPercentual(roe, 1)}`,
    pl === null ? null : `P/L de ${formatarNumero(pl, 1)}`,
  ].filter(Boolean);
  const frases = [
    `${lider.acao.t} tem a maior nota entre as selecionadas, com ${lider.pontuacao.nota} pontos${detalhes.length ? ` (${detalhes.join(" e ")})` : ""}.`,
  ];

  const comPl = resultados.filter(({ metricas }) => metricas.pl !== null);
  if (comPl.length > 1) {
    const maisBarata = comPl.reduce((a, b) => (b.metricas.pl! < a.metricas.pl! ? b : a));
    if (maisBarata.acao.t !== lider.acao.t) {
      frases.push(
        `O menor P/L é o de ${maisBarata.acao.t}, com ${formatarNumero(maisBarata.metricas.pl!, 1)}.`,
      );
    }
  }

  if (new Set(resultados.map(({ acao }) => acao.setor)).size > 1) {
    frases.push(
      "As ações são de setores diferentes: as faixas de P/L e endividamento foram ajustadas a cada setor, mas a comparação direta ainda pede cuidado.",
    );
  }

  const limitadas = resultados.filter(({ pontuacao }) => pontuacao.redFlags.length > 0);
  if (limitadas.length > 0) {
    const nomes = limitadas.map(({ acao }) => acao.t).join(", ");
    frases.push(
      limitadas.length === 1
        ? `${nomes} tem nota limitada por um alerta importante.`
        : `${nomes} têm nota limitada por alertas importantes.`,
    );
  }
  return frases;
}

/** Tira a dívida da conta de quem não a tem, redistribuindo o peso entre os demais indicadores. */
function pesosSemDivida(pesos: Pesos<IdIndicadorAcao>): Pesos<IdIndicadorAcao> {
  const demais = Object.fromEntries(
    Object.entries(pesos).filter(([id]) => id !== "endividamento"),
  ) as Pesos<Exclude<IdIndicadorAcao, "endividamento">>;
  return { ...normalizarPesos(demais), endividamento: 0 };
}

/** Pontua e ordena as ações selecionadas com fundamentos e preços atuais, sem projeção. */
export function compararAcoes({
  selecao,
  base,
  perfil,
  precisaLiquidez,
  dataBase,
  pesosManuais,
  precos = {},
  mercado = MERCADO_BR,
}: EntradaAcoes): ResultadoComparacaoAcoes {
  const { classe } = mercado;
  const pesosBase = resolverPesos(classe, {
    perfil,
    condicoes: precisaLiquidez ? ["precisaLiquidez"] : [],
    manuais: pesosManuais,
  });

  const resultados = selecao.flatMap(({ ticker, cor }): ResultadoAcao[] => {
    const acao = base.find(({ t }) => t === ticker);
    if (!acao) return [];
    const metricas = calcularMetricas(acao, precos[ticker]);
    const grupo = mercado.grupoDoSetor(acao.setor);
    const contexto: ContextoAcao = { acao, metricas, grupo, dataBase };
    const pesos = dividaSeAplica(acao) ? pesosBase : pesosSemDivida(pesosBase);
    const pontuacao = pontuar({
      config: classe,
      indicadores: calcularIndicadoresAcao(acao, metricas, grupo, mercado),
      pesos,
      contexto,
    });
    if (!dividaSeAplica(acao)) {
      const linha = pontuacao.contribuicoes.find(({ id }) => id === "endividamento")!;
      linha.notaNormalizada = NOTA_NAO_APLICAVEL;
    }
    return [
      {
        acao,
        cor,
        metricas,
        grupo,
        pontuacao,
        alertas: montarAlertas(
          contexto,
          pontuacao.redFlags.map(({ mensagem }) => mensagem),
          mercado,
        ),
      },
    ];
  });

  const ranking = [...resultados]
    .sort((a, b) => b.pontuacao.nota - a.pontuacao.nota || a.acao.t.localeCompare(b.acao.t))
    .map(({ acao }) => acao.t);

  return {
    resultados,
    ranking,
    resumo: resultados.length > 0 ? gerarResumo(resultados, ranking) : [],
  };
}

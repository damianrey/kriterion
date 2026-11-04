import { AVISOS_FII, FIIS, grupoDoTipo, rotuloDoTipo } from "@/config/classes/fiis";
import { formatarVolume } from "@/lib/acoes/comparacao";
import { pontuar, resolverPesos } from "@/lib/engine/pontuacao";
import type { Indicador } from "@/lib/engine/types";
import { formatarNumero, formatarPercentual } from "@/lib/format";
import type {
  AlertaFii,
  EntradaFiis,
  Fii,
  IdIndicadorFii,
  MetricasFii,
  ResultadoComparacaoFiis,
  ResultadoFii,
} from "./types";

export function metricasDoFii(fii: Fii): MetricasFii {
  return {
    dividendYield: (fii.rendimento12m / fii.preco) * 100,
    pvp: fii.preco / fii.vpCota,
  };
}

function indicadoresDoFii(fii: Fii, metricas: MetricasFii): Indicador<IdIndicadorFii>[] {
  return [
    {
      id: "rendimento",
      valor: metricas.dividendYield,
      valorTexto: `${formatarPercentual(metricas.dividendYield, 1)} em 12 meses`,
    },
    { id: "preco", valor: metricas.pvp, valorTexto: `P/VP de ${formatarNumero(metricas.pvp, 2)}` },
    {
      id: "estabilidade",
      valor: fii.variacaoRendimento,
      valorTexto: `Variação de ${formatarPercentual(fii.variacaoRendimento * 100, 0)}`,
    },
    { id: "custo", valor: fii.taxaAdm, valorTexto: `${formatarNumero(fii.taxaAdm, 2)}% ao ano` },
    { id: "liquidez", valor: fii.volume, valorTexto: `${formatarVolume(fii.volume)} por pregão` },
    { id: "patrimonio", valor: fii.patrimonio, valorTexto: formatarVolume(fii.patrimonio) },
  ];
}

function gerarResumo(
  resultados: readonly ResultadoFii[],
  ranking: readonly string[],
  mesmoTipo: boolean,
): string[] {
  if (!mesmoTipo) {
    const tipos = [...new Set(resultados.map(({ fii }) => rotuloDoTipo(fii.tipo)))];
    return [
      `Os FIIs são de tipos diferentes (${tipos.join(", ")}): rendimento e preço têm leituras distintas, então as notas não formam um ranking entre eles.`,
    ];
  }
  const lider = resultados.find(({ fii }) => fii.t === ranking[0])!;
  const { nota } = lider.pontuacao;
  const empatados = ranking.filter(
    (t) => resultados.find(({ fii }) => fii.t === t)?.pontuacao.nota === nota,
  );
  const maiorRendimento = resultados.reduce((a, b) =>
    b.metricas.dividendYield > a.metricas.dividendYield ? b : a,
  );
  const frases = [
    empatados.length > 1
      ? `${empatados.slice(0, -1).join(", ")} e ${empatados.at(-1)} empatam com a maior nota entre os selecionados, ${nota} pontos.`
      : `${lider.fii.t} tem a maior nota entre os selecionados, com ${nota} pontos.`,
  ];
  if (maiorRendimento.fii.t !== lider.fii.t) {
    frases.push(
      `O maior rendimento em 12 meses é o de ${maiorRendimento.fii.t}, com ${formatarPercentual(maiorRendimento.metricas.dividendYield, 1)}.`,
    );
  }
  return frases;
}

/** Pontua rendimento, preço e estrutura. Não prevê rendimentos futuros nem avalia os imóveis. */
export function compararFiis({
  selecao,
  base,
  perfil,
  precisaLiquidez = false,
  pesosManuais,
}: EntradaFiis): ResultadoComparacaoFiis {
  const pesos = resolverPesos(FIIS, {
    perfil,
    condicoes: precisaLiquidez ? ["precisaLiquidez"] : [],
    manuais: pesosManuais,
  });
  const resultados = selecao.flatMap(({ ticker, cor }): ResultadoFii[] => {
    const fii = base.find(({ t }) => t === ticker);
    if (!fii) return [];
    const metricas = metricasDoFii(fii);
    const contexto = { fii, metricas };
    const pontuacao = pontuar({
      config: FIIS,
      indicadores: indicadoresDoFii(fii, metricas),
      pesos,
      contexto,
    });
    const alertas: AlertaFii[] = [
      ...pontuacao.redFlags.map(({ id, mensagem }) => ({ id, severidade: "critico" as const, mensagem })),
      ...AVISOS_FII.filter(({ ativo }) => ativo(contexto)).map(({ id, mensagem }) => ({
        id,
        severidade: "aviso" as const,
        mensagem: mensagem(contexto),
      })),
    ];
    return [{ fii, cor, grupo: grupoDoTipo(fii.tipo), metricas, pontuacao, alertas }];
  });

  const mesmoTipo = new Set(resultados.map(({ fii }) => fii.tipo)).size <= 1;
  const ranking = mesmoTipo
    ? [...resultados]
        .sort((a, b) => b.pontuacao.nota - a.pontuacao.nota || a.fii.t.localeCompare(b.fii.t))
        .map(({ fii }) => fii.t)
    : [];

  return {
    resultados,
    ranking,
    mesmoTipo,
    resumo: resultados.length > 0 ? gerarResumo(resultados, ranking, mesmoTipo) : [],
  };
}

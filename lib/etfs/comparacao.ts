import { grupoDaCategoria, MERCADO_ETFS_BR, rotuloDaCategoria } from "@/config/classes/etfs";
import { pontuar, resolverPesos } from "@/lib/engine/pontuacao";
import type { Indicador } from "@/lib/engine/types";
import { formatarNumero, formatarPercentual } from "@/lib/format";
import { formatarVolume } from "@/lib/acoes/comparacao";
import type {
  AlertaEtf,
  EntradaEtfs,
  Etf,
  IdIndicadorEtf,
  MercadoEtfs,
  ResultadoComparacaoEtfs,
  ResultadoEtf,
} from "./types";

function indicadoresDoEtf(etf: Etf, mercado: MercadoEtfs): Indicador<IdIndicadorEtf>[] {
  return [
    { id: "custo", valor: etf.taxa, valorTexto: `${formatarNumero(etf.taxa, 2)}% ao ano` },
    {
      id: "liquidez",
      valor: etf.volume,
      valorTexto: `${formatarVolume(etf.volume, mercado)} por pregão`,
    },
    { id: "patrimonio", valor: etf.patrimonio, valorTexto: formatarVolume(etf.patrimonio, mercado) },
  ];
}

function gerarResumo(
  resultados: readonly ResultadoEtf[],
  ranking: readonly string[],
  mesmaCategoria: boolean,
): string[] {
  if (!mesmaCategoria) {
    const categorias = [...new Set(resultados.map(({ etf }) => rotuloDaCategoria(etf.categoria)))];
    return [
      `Os ETFs são de categorias diferentes (${categorias.join(", ")}): seguem índices e riscos distintos, então as notas não formam um ranking entre eles.`,
    ];
  }
  const lider = resultados.find(({ etf }) => etf.t === ranking[0])!;
  const menorTaxa = resultados.reduce((a, b) => (b.etf.taxa < a.etf.taxa ? b : a));
  const { nota } = lider.pontuacao;
  const empatados = ranking.filter(
    (t) => resultados.find(({ etf }) => etf.t === t)?.pontuacao.nota === nota,
  );
  const frases = [
    empatados.length > 1
      ? `${empatados.slice(0, -1).join(", ")} e ${empatados.at(-1)} empatam com a maior nota entre os selecionados, ${nota} pontos.`
      : `${lider.etf.t} tem a maior nota entre os selecionados, com ${nota} pontos.`,
  ];
  if (menorTaxa.etf.t !== lider.etf.t) {
    frases.push(
      `A menor taxa é a de ${menorTaxa.etf.t}, com ${formatarPercentual(menorTaxa.etf.taxa, 2)} ao ano.`,
    );
  }
  return frases;
}

/** Pontua custo e estrutura. Não compara retorno nem indica qual ETF seguirá melhor o índice. */
export function compararEtfs({
  selecao,
  base,
  mercado = MERCADO_ETFS_BR,
  pesosManuais,
}: EntradaEtfs): ResultadoComparacaoEtfs {
  const pesos = resolverPesos(mercado.classe, { perfil: "moderado", manuais: pesosManuais });
  const resultados = selecao.flatMap(({ ticker, cor }): ResultadoEtf[] => {
    const etf = base.find(({ t }) => t === ticker);
    if (!etf) return [];
    const pontuacao = pontuar({
      config: mercado.classe,
      indicadores: indicadoresDoEtf(etf, mercado),
      pesos,
      contexto: { etf },
    });
    const alertas: AlertaEtf[] = pontuacao.redFlags.map(({ id, mensagem }) => ({
      id,
      severidade: "critico",
      mensagem,
    }));
    return [{ etf, cor, grupo: grupoDaCategoria(etf.categoria), pontuacao, alertas }];
  });

  const mesmaCategoria = new Set(resultados.map(({ etf }) => etf.categoria)).size <= 1;
  const ranking = mesmaCategoria
    ? [...resultados]
        .sort((a, b) => b.pontuacao.nota - a.pontuacao.nota || a.etf.t.localeCompare(b.etf.t))
        .map(({ etf }) => etf.t)
    : [];

  return {
    resultados,
    ranking,
    mesmaCategoria,
    resumo: resultados.length > 0 ? gerarResumo(resultados, ranking, mesmaCategoria) : [],
  };
}

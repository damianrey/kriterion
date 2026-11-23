import { mediana } from "../estatistica";
import { metricasDoFii } from "./comparacao";
import type { Fii, MetricasFii, TipoFii } from "./types";

export interface MedianasSegmento {
  /** Segmento declarado à CVM; com poucos fundos, o tipo pela carteira. */
  rotulo: string;
  fundos: number;
  valores: Record<keyof MetricasFii, number | null>;
}

/** Com menos fundos que isso, a mediana do segmento oscila demais: usa o tipo pela carteira. */
export const MINIMO_FUNDOS_SEGMENTO = 5;

const ROTULO_TIPO: Record<TipoFii, string> = {
  tijolo: "FIIs de tijolo",
  papel: "FIIs de papel",
  "fundo-de-fundos": "fundos de fundos",
  hibrido: "FIIs híbridos",
};

/** Fora destas faixas, quase sempre é cota sem negócio ou informe defasado. */
const LIMITES: Record<keyof MetricasFii, readonly [number, number]> = {
  dividendYield: [0, 30],
  pvp: [0.1, 3],
};

function calcular(rotulo: string, fiis: readonly Fii[]): MedianasSegmento {
  const metricas = fiis.map(metricasDoFii);
  const valores = Object.fromEntries(
    (Object.keys(LIMITES) as (keyof MetricasFii)[]).map((campo) => {
      const [minimo, maximo] = LIMITES[campo];
      const validos = metricas.map((m) => m[campo]).filter((v) => Number.isFinite(v) && v >= minimo && v <= maximo);
      return [campo, validos.length >= MINIMO_FUNDOS_SEGMENTO ? mediana(validos) : null];
    }),
  ) as MedianasSegmento["valores"];
  return { rotulo, fundos: fiis.length, valores };
}

/**
 * Medianas de DY e P/VP por segmento, para comparar o fundo com os parecidos. Cada fundo conta uma
 * vez (a cota mais negociada), e só entram os com o volume mínimo por pregão.
 */
export function medianasPorSegmento(
  base: readonly Fii[],
  volumeMinimo = 0,
): (fii: Pick<Fii, "segmento" | "tipo">) => MedianasSegmento {
  const porFundo = new Map<string, Fii>();
  for (const fii of base) {
    if (fii.volume < volumeMinimo) continue;
    const atual = porFundo.get(fii.cnpj);
    if (!atual || fii.volume > atual.volume) porFundo.set(fii.cnpj, fii);
  }
  const fundos = [...porFundo.values()];
  const cache = new Map<string, MedianasSegmento>();
  return ({ segmento, tipo }) => {
    const chave = `${segmento}|${tipo}`;
    const salvo = cache.get(chave);
    if (salvo) return salvo;
    const doSegmento = segmento ? fundos.filter((fii) => fii.segmento === segmento) : [];
    const resultado =
      doSegmento.length >= MINIMO_FUNDOS_SEGMENTO
        ? calcular(segmento, doSegmento)
        : calcular(ROTULO_TIPO[tipo], fundos.filter((fii) => fii.tipo === tipo));
    cache.set(chave, resultado);
    return resultado;
  };
}

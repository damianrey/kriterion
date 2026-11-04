import { ACOES } from "@/config/classes/acoes";
import { FAIXAS_ACOES_EUA as F } from "@/config/faixas-referencia-acoes-eua";
import { grupoDoSetorEua } from "@/config/setores-acoes-eua";
import type { ContextoAcao, IdIndicadorAcao, MercadoAcoes } from "@/lib/acoes/types";
import type { ConfiguracaoClasse } from "@/lib/engine/types";
import { formatarUSD } from "@/lib/format";

const AJUSTES: Partial<
  Record<IdIndicadorAcao, { pontos: ReadonlyArray<readonly [number, number]>; descricao?: string }>
> = {
  rentabilidade: { pontos: F.rentabilidade },
  preco: { pontos: F.preco },
  endividamento: { pontos: F.endividamento },
  dividendos: {
    pontos: F.dividendos,
    descricao:
      "Dividendos do último ano fechado, divididos pelo valor de mercado. Muitas empresas americanas preferem recomprar ações, o que não entra nesta conta.",
  },
};

/** Sem fonte aberta de volume, a liquidez sai da nota. A base já só tem as maiores empresas. */
const ACOES_EUA: ConfiguracaoClasse<ContextoAcao, IdIndicadorAcao> = {
  ...ACOES,
  id: "acoes-eua",
  rotulo: "Ações EUA",
  indicadores: ACOES.indicadores
    .filter(({ id }) => id !== "liquidez")
    .map((indicador) => {
      const ajuste = AJUSTES[indicador.id];
      return {
        ...indicador,
        descricao: ajuste?.descricao ?? indicador.descricao,
        normalizacao: { tipo: "pontos", pontos: ajuste?.pontos ?? [] },
      };
    }),
  pesosPorPerfil: {
    conservador: { rentabilidade: 30, preco: 30, endividamento: 25, dividendos: 15, liquidez: 0 },
    moderado: { rentabilidade: 35, preco: 35, endividamento: 20, dividendos: 10, liquidez: 0 },
    arrojado: { rentabilidade: 40, preco: 40, endividamento: 15, dividendos: 5, liquidez: 0 },
  },
  ajustesDePeso: [],
  redFlags: ACOES.redFlags
    .filter(({ id }) => id !== "liquidez_baixa")
    .map((regra) =>
      regra.id === "prejuizo"
        ? {
            ...regra,
            mensagem: ({ acao }: ContextoAcao) =>
              `Prejuízo de ${formatarUSD(Math.abs(acao.lucro12m))} nos últimos 12 meses.`,
          }
        : regra,
    ),
};

export const MERCADO_EUA: MercadoAcoes = {
  id: "eua",
  classe: ACOES_EUA,
  faixas: F,
  grupoDoSetor: grupoDoSetorEua,
  formatarMoeda: formatarUSD,
  simboloMoeda: "US$",
  urlBase: "/api/acoes-eua",
  exemploTicker: "AAPL",
  // A SEC publica duas vezes por mês, com cerca de duas semanas de atraso.
  diasBaseDefasada: 45,
};

import { CATEGORIAS_ETF } from "@/config/etfs-b3";
import { CATEGORIAS_ETF_EUA } from "@/config/etfs-eua";
import type { GrupoSetor } from "@/config/setores-acoes";
import type { ConfiguracaoClasse } from "@/lib/engine/types";
import type {
  ContextoEtf,
  IdCategoriaEtf,
  IdIndicadorEtf,
  MercadoEtfs,
} from "@/lib/etfs/types";
import { formatarBRL, formatarUSD } from "@/lib/format";

const LIQUIDEZ_MINIMA = 1_000_000;
const PATRIMONIO_MINIMO = 100_000_000;

/** O perfil não muda a nota: custo e estrutura pesam igual para qualquer investidor. */
const PESOS = { custo: 50, liquidez: 30, patrimonio: 20 };
const PESOS_EUA = { custo: 70, liquidez: 0, patrimonio: 30 };

export const ETFS: ConfiguracaoClasse<ContextoEtf, IdIndicadorEtf> = {
  id: "etfs",
  rotulo: "ETFs",
  indicadores: [
    {
      id: "custo",
      rotulo: "Custo da taxa",
      descricao:
        "Taxa total cobrada por ano. Em ETFs que seguem o mesmo índice, quanto menor a taxa, mais do retorno fica com o investidor.",
      normalizacao: {
        tipo: "pontos",
        pontos: [
          [0.05, 100],
          [0.25, 75],
          [0.5, 50],
          [1, 20],
          [1.5, 0],
        ],
      },
    },
    {
      id: "liquidez",
      rotulo: "Liquidez",
      descricao:
        "Volume médio negociado por pregão na B3: indica a facilidade de comprar e vender sem afetar o preço.",
      normalizacao: {
        tipo: "pontos",
        pontos: [
          [1_000_000, 0],
          [10_000_000, 50],
          [100_000_000, 100],
        ],
      },
    },
    {
      id: "patrimonio",
      rotulo: "Patrimônio",
      descricao:
        "Patrimônio do fundo informado à CVM. Fundos maiores tendem a ter menor risco de encerramento.",
      normalizacao: {
        tipo: "pontos",
        pontos: [
          [100_000_000, 20],
          [1_000_000_000, 70],
          [10_000_000_000, 100],
        ],
      },
    },
  ],
  pesosPorPerfil: { conservador: PESOS, moderado: PESOS, arrojado: PESOS },
  ajustesDePeso: [],
  redFlags: [
    {
      id: "liquidez_baixa",
      ativa: ({ etf }) => etf.volume < LIQUIDEZ_MINIMA,
      mensagem: ({ etf }) =>
        `Negocia em média ${formatarBRL(etf.volume)} por pregão: pode ser difícil vender.`,
    },
    {
      id: "patrimonio_pequeno",
      ativa: ({ etf }) => etf.patrimonio < PATRIMONIO_MINIMO,
      mensagem: ({ etf }) => `Patrimônio de ${formatarBRL(etf.patrimonio)}, pequeno para um ETF.`,
    },
  ],
  notaMaximaComRedFlag: 49,
  faixas: [
    { classificacao: "destaque", notaMinima: 75 },
    { classificacao: "neutro", notaMinima: 50 },
    { classificacao: "atencao", notaMinima: 0 },
  ],
};

/** Sem fonte aberta de volume por ETF, a liquidez sai da nota. A base só tem fundos grandes. */
const ETFS_EUA: ConfiguracaoClasse<ContextoEtf, IdIndicadorEtf> = {
  ...ETFS,
  id: "etfs-eua",
  rotulo: "ETFs EUA",
  indicadores: [
    {
      id: "custo",
      rotulo: "Custo da taxa",
      descricao:
        "Taxa anual informada à SEC, já com descontos contratuais. A escala é mais exigente que a da B3 porque os ETFs americanos costumam cobrar menos.",
      normalizacao: {
        tipo: "pontos",
        pontos: [
          [0.02, 100],
          [0.1, 80],
          [0.2, 60],
          [0.5, 30],
          [1, 0],
        ],
      },
    },
    {
      id: "patrimonio",
      rotulo: "Patrimônio",
      descricao:
        "Patrimônio do fundo informado à SEC. Fundos maiores tendem a ter menor risco de encerramento.",
      normalizacao: {
        tipo: "pontos",
        pontos: [
          [1_000_000_000, 30],
          [10_000_000_000, 70],
          [100_000_000_000, 100],
        ],
      },
    },
  ],
  pesosPorPerfil: { conservador: PESOS_EUA, moderado: PESOS_EUA, arrojado: PESOS_EUA },
  redFlags: [
    {
      id: "patrimonio_pequeno",
      ativa: ({ etf }) => etf.patrimonio < PATRIMONIO_MINIMO,
      mensagem: ({ etf }) => `Patrimônio de ${formatarUSD(etf.patrimonio)}, pequeno para um ETF.`,
    },
  ],
};

export const MERCADO_ETFS_BR: MercadoEtfs = {
  id: "br",
  classe: ETFS,
  formatarMoeda: formatarBRL,
  simboloMoeda: "R$",
  urlBase: "/api/etfs",
  exemploTicker: "IVVB11",
  diasBaseDefasada: 7,
};

export const MERCADO_ETFS_EUA: MercadoEtfs = {
  id: "eua",
  classe: ETFS_EUA,
  formatarMoeda: formatarUSD,
  simboloMoeda: "US$",
  urlBase: "/api/etfs-eua",
  exemploTicker: "VOO",
  // A SEC publica os preços duas vezes por mês, com cerca de duas semanas de atraso.
  diasBaseDefasada: 45,
};

export function rotuloDaCategoria(id: IdCategoriaEtf): string {
  return (
    [...CATEGORIAS_ETF, ...CATEGORIAS_ETF_EUA].find((categoria) => categoria.id === id)?.rotulo ?? id
  );
}

/** O selo do card usa o mesmo formato dos grupos de setores das ações. */
export function grupoDaCategoria(id: IdCategoriaEtf): GrupoSetor {
  return { id, rotulo: rotuloDaCategoria(id), fatorPl: 1, fatorDivida: 1 };
}

import type { GrupoSetor } from "@/config/setores-acoes";
import type { ConfiguracaoClasse } from "@/lib/engine/types";
import type { ContextoFii, IdIndicadorFii, TipoFii } from "@/lib/fiis/types";
import { formatarBRL, formatarNumero, formatarPercentual } from "@/lib/format";

const LIQUIDEZ_MINIMA = 500_000;
const PATRIMONIO_MINIMO = 200_000_000;
/** Acima disso, o rendimento costuma incluir ganhos que não se repetem. */
const RENDIMENTO_ALTO = 16;
const DESCONTO_ALTO = 0.7;

export const TIPOS_FII: ReadonlyArray<{ id: TipoFii; rotulo: string }> = [
  { id: "tijolo", rotulo: "Tijolo (imóveis)" },
  { id: "papel", rotulo: "Papel (recebíveis)" },
  { id: "fundo-de-fundos", rotulo: "Fundo de fundos" },
  { id: "hibrido", rotulo: "Híbrido" },
];

export const FIIS: ConfiguracaoClasse<ContextoFii, IdIndicadorFii> = {
  id: "fiis",
  rotulo: "FIIs",
  indicadores: [
    {
      id: "rendimento",
      rotulo: "Rendimento",
      descricao:
        "Rendimentos dos últimos 12 meses divididos pelo preço da cota. Rendimento muito alto pode incluir ganhos que não se repetem.",
      normalizacao: {
        tipo: "pontos",
        pontos: [
          [6, 0],
          [9, 60],
          [12, 90],
          [14, 100],
        ],
      },
    },
    {
      id: "preco",
      rotulo: "Preço (P/VP)",
      descricao:
        "Preço dividido pelo valor patrimonial da cota. Abaixo de 1, a cota custa menos que o patrimônio informado. Desconto grande também pode refletir dúvidas sobre esse patrimônio.",
      normalizacao: {
        tipo: "pontos",
        pontos: [
          [0.75, 100],
          [1, 70],
          [1.15, 35],
          [1.4, 0],
        ],
      },
    },
    {
      id: "estabilidade",
      rotulo: "Estabilidade",
      descricao:
        "Quanto os rendimentos mensais variaram nos últimos 12 meses. Quanto menos variam, mais previsíveis foram.",
      normalizacao: {
        tipo: "pontos",
        pontos: [
          [0.05, 100],
          [0.15, 70],
          [0.3, 30],
          [0.6, 0],
        ],
      },
    },
    {
      id: "custo",
      rotulo: "Custo",
      descricao: "Taxas de administração e gestão pagas pelo fundo nos últimos 12 meses, em % ao ano.",
      normalizacao: {
        tipo: "pontos",
        pontos: [
          [0.5, 100],
          [0.8, 70],
          [1.2, 30],
          [1.6, 0],
        ],
      },
    },
    {
      id: "liquidez",
      rotulo: "Liquidez",
      descricao: "Volume médio negociado por pregão na B3: indica a facilidade de comprar e vender.",
      normalizacao: {
        tipo: "pontos",
        pontos: [
          [LIQUIDEZ_MINIMA, 0],
          [3_000_000, 50],
          [20_000_000, 100],
        ],
      },
    },
    {
      id: "patrimonio",
      // Outra inicial: "P" já é do preço, e o radar identifica os eixos pela letra.
      rotulo: "Tamanho (patrimônio)",
      descricao:
        "Patrimônio informado à CVM. Fundos maiores tendem a ter carteira mais diversificada.",
      normalizacao: {
        tipo: "pontos",
        pontos: [
          [300_000_000, 20],
          [1_000_000_000, 60],
          [5_000_000_000, 100],
        ],
      },
    },
  ],
  pesosPorPerfil: {
    conservador: { rendimento: 20, preco: 15, estabilidade: 25, custo: 10, liquidez: 15, patrimonio: 15 },
    moderado: { rendimento: 25, preco: 20, estabilidade: 20, custo: 10, liquidez: 15, patrimonio: 10 },
    arrojado: { rendimento: 30, preco: 30, estabilidade: 10, custo: 10, liquidez: 10, patrimonio: 10 },
  },
  ajustesDePeso: [{ condicao: "precisaLiquidez", indicador: "liquidez", peso: 25 }],
  redFlags: [
    {
      id: "liquidez_baixa",
      ativa: ({ fii }) => fii.volume < LIQUIDEZ_MINIMA,
      mensagem: ({ fii }) => `Negocia em média ${formatarBRL(fii.volume)} por pregão: pode ser difícil vender.`,
    },
    {
      id: "patrimonio_pequeno",
      ativa: ({ fii }) => fii.patrimonio < PATRIMONIO_MINIMO,
      mensagem: ({ fii }) => `Patrimônio de ${formatarBRL(fii.patrimonio)}, pequeno para um FII.`,
    },
  ],
  notaMaximaComRedFlag: 49,
  faixas: [
    { classificacao: "destaque", notaMinima: 75 },
    { classificacao: "neutro", notaMinima: 50 },
    { classificacao: "atencao", notaMinima: 0 },
  ],
};

/** Avisos sem efeito na nota: mostram o que o número sozinho não conta. */
export const AVISOS_FII: ReadonlyArray<{
  id: string;
  ativo: (contexto: ContextoFii) => boolean;
  mensagem: (contexto: ContextoFii) => string;
}> = [
  {
    id: "rendimento_alto",
    ativo: ({ metricas }) => metricas.dividendYield > RENDIMENTO_ALTO,
    mensagem: ({ metricas }) =>
      `Rendimento de ${formatarPercentual(metricas.dividendYield, 1)} em 12 meses: pode incluir ganhos que não se repetem.`,
  },
  {
    id: "desconto_alto",
    ativo: ({ metricas }) => metricas.pvp < DESCONTO_ALTO,
    mensagem: ({ metricas }) =>
      `P/VP de ${formatarNumero(metricas.pvp, 2)}: desconto grande pode indicar dúvida do mercado sobre o patrimônio.`,
  },
  {
    id: "amortizacao",
    ativo: ({ fii }) => fii.amortizou,
    mensagem: () =>
      "Devolveu capital nos últimos 12 meses: parte do valor pago pode ser amortização, e não rendimento.",
  },
  {
    id: "historico_curto",
    ativo: ({ fii }) => fii.mesesRendimento < 12,
    mensagem: ({ fii }) =>
      `Só ${fii.mesesRendimento} meses de informe: o rendimento de 12 meses foi estimado.`,
  },
  {
    id: "qualificado",
    ativo: ({ fii }) => fii.publicoQualificado,
    mensagem: () =>
      "Fundo destinado a investidor qualificado: confira com a corretora se você pode comprar.",
  },
];

export function rotuloDoTipo(id: TipoFii): string {
  return TIPOS_FII.find((tipo) => tipo.id === id)?.rotulo ?? id;
}

/** O selo do card usa o mesmo formato dos grupos de setores das ações. */
export function grupoDoTipo(id: TipoFii): GrupoSetor {
  return { id: `fii-${id}`, rotulo: rotuloDoTipo(id), fatorPl: 1, fatorDivida: 1 };
}

import { FAIXAS_ACOES as F } from "@/config/faixas-referencia-acoes";
import type { ConfiguracaoClasse } from "@/lib/engine/types";
import { grupoDoSetor } from "@/config/setores-acoes";
import type { ContextoAcao, IdIndicadorAcao, MercadoAcoes } from "@/lib/acoes/types";
import { diasCorridos } from "@/lib/fixed-income/calendario";
import { formatarBRL, formatarData, formatarNumero } from "@/lib/format";

export const ACOES: ConfiguracaoClasse<ContextoAcao, IdIndicadorAcao> = {
  id: "acoes",
  rotulo: "Ações",
  indicadores: [
    {
      id: "rentabilidade",
      rotulo: "Rentabilidade (ROE)",
      descricao:
        "Lucro dos últimos 12 meses dividido pelo patrimônio líquido: quanto a empresa ganha sobre o dinheiro dos acionistas.",
      normalizacao: { tipo: "pontos", pontos: F.rentabilidade },
    },
    {
      id: "preco",
      rotulo: "Preço (P/L)",
      descricao:
        "Preço dividido pelo lucro por ação. Quanto menor, mais barata a ação em relação ao lucro atual. P/L muito baixo também pode refletir risco ou lucro passageiro. As faixas variam por setor.",
      normalizacao: { tipo: "pontos", pontos: F.preco },
    },
    {
      id: "endividamento",
      rotulo: "Endividamento",
      descricao:
        "Dívida líquida dividida pelo lucro operacional (EBIT). Empresas com mais caixa que dívida recebem nota máxima. As faixas variam por setor. Não se aplica a bancos e seguradoras, e o peso é redistribuído.",
      normalizacao: { tipo: "pontos", pontos: F.endividamento },
    },
    {
      id: "dividendos",
      rotulo: "Dividendos",
      descricao:
        "Dividendos e juros sobre capital próprio do último ano fechado, divididos pelo valor de mercado. Pagamentos extraordinários podem inflar este número.",
      normalizacao: { tipo: "pontos", pontos: F.dividendos },
    },
    {
      id: "liquidez",
      rotulo: "Liquidez",
      descricao:
        "Volume médio negociado por pregão: indica a facilidade de comprar e vender sem afetar o preço.",
      normalizacao: { tipo: "pontos", pontos: F.liquidez },
    },
  ],
  pesosPorPerfil: {
    conservador: { rentabilidade: 25, preco: 25, endividamento: 25, dividendos: 15, liquidez: 10 },
    moderado: { rentabilidade: 30, preco: 30, endividamento: 20, dividendos: 10, liquidez: 10 },
    arrojado: { rentabilidade: 35, preco: 35, endividamento: 15, dividendos: 5, liquidez: 10 },
  },
  ajustesDePeso: [{ condicao: "precisaLiquidez", indicador: "liquidez", peso: 20 }],
  redFlags: [
    {
      id: "prejuizo",
      ativa: ({ acao }) => acao.lucro12m <= 0,
      mensagem: ({ acao }) =>
        `Prejuízo de ${formatarBRL(Math.abs(acao.lucro12m))} nos últimos 12 meses.`,
    },
    {
      id: "patrimonio_negativo",
      ativa: ({ acao }) => acao.patrimonio <= 0,
      mensagem: () => "Patrimônio líquido negativo: as dívidas superam os ativos.",
    },
    {
      id: "divida_alta",
      ativa: ({ acao, metricas, grupo }) =>
        acao.dividaLiquida !== null &&
        acao.dividaLiquida > 0 &&
        (metricas.dividaLiquidaEbit === null ||
          metricas.dividaLiquidaEbit > F.alertas.dividaAlta * grupo.fatorDivida),
      mensagem: ({ metricas }) =>
        metricas.dividaLiquidaEbit === null
          ? "Tem dívida líquida e lucro operacional negativo."
          : `Dívida líquida de ${formatarNumero(metricas.dividaLiquidaEbit, 1)} vezes o lucro operacional.`,
    },
    {
      id: "liquidez_baixa",
      ativa: ({ metricas }) => metricas.volume < F.alertas.liquidezMinima,
      mensagem: ({ metricas }) =>
        `Negocia em média ${formatarBRL(metricas.volume)} por pregão: pode ser difícil vender.`,
    },
    {
      id: "balanco_antigo",
      ativa: ({ acao, dataBase }) =>
        diasCorridos(acao.dataBalanco, dataBase) > F.alertas.balancoAntigoDias,
      mensagem: ({ acao }) =>
        `O último balanço disponível é de ${formatarData(acao.dataBalanco)}: os números podem estar desatualizados.`,
    },
  ],
  notaMaximaComRedFlag: 49,
  faixas: [
    { classificacao: "destaque", notaMinima: 75 },
    { classificacao: "neutro", notaMinima: 50 },
    { classificacao: "atencao", notaMinima: 0 },
  ],
};

export const MERCADO_BR: MercadoAcoes = {
  id: "br",
  classe: ACOES,
  faixas: F,
  grupoDoSetor,
  formatarMoeda: formatarBRL,
  simboloMoeda: "R$",
  urlBase: "/api/acoes",
  exemploTicker: "WEGE3",
  // Folga para feriados prolongados, sem avisar à toa.
  diasBaseDefasada: 7,
};

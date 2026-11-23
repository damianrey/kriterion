import { MERCADO_EUA } from "@/config/classes/acoes-eua";
import { MERCADO_BR } from "@/config/classes/acoes";
import { MERCADO_ETFS_BR, MERCADO_ETFS_EUA } from "@/config/classes/etfs";
import { compararAcoes } from "@/lib/acoes/comparacao";
import type { FundamentosAcao } from "@/lib/acoes/types";
import { compararEtfs } from "@/lib/etfs/comparacao";
import type { Etf } from "@/lib/etfs/types";
import { compararFiis } from "@/lib/fiis/comparacao";
import type { Fii } from "@/lib/fiis/types";
import type { Classificacao } from "@/lib/engine/types";
import { retratar, type ClasseCarteira, type RetratoAtivo } from "./carteira";

export type BaseDaClasse =
  | { classe: "acoes" | "acoes-eua"; itens: readonly FundamentosAcao[] }
  | { classe: "fiis"; itens: readonly Fii[] }
  | { classe: "etfs" | "etfs-eua"; itens: readonly Etf[] };

export const URL_DA_CLASSE: Record<ClasseCarteira, string> = {
  acoes: MERCADO_BR.urlBase,
  "acoes-eua": MERCADO_EUA.urlBase,
  fiis: "/api/fiis",
  etfs: MERCADO_ETFS_BR.urlBase,
  "etfs-eua": MERCADO_ETFS_EUA.urlBase,
};

/** Situação atual de um ativo da carteira, para o retrato e para a lista. */
export interface SituacaoAtivo {
  retrato: RetratoAtivo;
  nome: string;
  classificacao: Classificacao;
}

/**
 * Nota de cada ativo com critérios fixos (perfil moderado, sem pesos à mão e sem exigir
 * liquidez): assim, a mudança no retrato vem dos dados, não dos ajustes feitos nas abas.
 * Ticker fora da base sai como null.
 */
export function situacoesDaClasse(
  base: BaseDaClasse,
  tickers: readonly string[],
  data: string,
): Record<string, SituacaoAtivo | null> {
  const selecao = tickers.map((ticker, cor) => ({ ticker, cor }));
  const porTicker = new Map<string, SituacaoAtivo>();
  if (base.classe === "acoes" || base.classe === "acoes-eua") {
    const mercado = base.classe === "acoes" ? MERCADO_BR : MERCADO_EUA;
    const { resultados } = compararAcoes({
      selecao,
      base: base.itens,
      perfil: "moderado",
      precisaLiquidez: false,
      dataBase: data,
      mercado,
    });
    for (const { acao, metricas, pontuacao } of resultados) {
      porTicker.set(acao.t, {
        retrato: retratar(pontuacao, metricas.dividendYield, data),
        nome: acao.nome,
        classificacao: pontuacao.classificacao,
      });
    }
  } else if (base.classe === "fiis") {
    const { resultados } = compararFiis({ selecao, base: base.itens, perfil: "moderado" });
    for (const { fii, metricas, pontuacao } of resultados) {
      porTicker.set(fii.t, {
        retrato: retratar(pontuacao, metricas.dividendYield, data),
        nome: fii.nome,
        classificacao: pontuacao.classificacao,
      });
    }
  } else {
    const mercado = base.classe === "etfs" ? MERCADO_ETFS_BR : MERCADO_ETFS_EUA;
    // O TypeScript não estreita uniões com dois valores no discriminante.
    const { resultados } = compararEtfs({ selecao, base: base.itens as readonly Etf[], mercado });
    for (const { etf, pontuacao } of resultados) {
      porTicker.set(etf.t, {
        retrato: retratar(pontuacao, null, data),
        nome: etf.nome,
        classificacao: pontuacao.classificacao,
      });
    }
  }
  return Object.fromEntries(tickers.map((ticker) => [ticker, porTicker.get(ticker) ?? null]));
}

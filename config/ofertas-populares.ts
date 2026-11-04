import { INVESTIDOR_PADRAO } from "@/config/ofertas-exemplo";
import type { Investidor, Oferta } from "@/lib/fixed-income/types";

/** Data ISO da pesquisa destas taxas. Revise as ofertas ao atualizar esta data. */
export const REFERENCIA_POPULARES = "2026-10-30";

export const PREFIXO_POPULAR = "popular-";

/** 12 meses: é o prazo assumido para a LCI e a LCA, e assim todas vencem ou resgatam juntas. */
export const INVESTIDOR_POPULARES: Investidor = { ...INVESTIDOR_PADRAO, horizonteMeses: 12 };

/**
 * Ofertas conhecidas, com taxas de referência vindas de rankings e sites de
 * finanças, não das instituições. Só entram taxas sem condição especial, e
 * promoções ficam de fora (Caixinha Turbo, 105% do Mercado Pago, CDBs de 30 dias).
 *
 * Rating fica "nao_informado" porque não foi possível confirmar os atuais.
 * Prazo de LCI e LCA e aplicação mínima são suposições, exceto o R$ 1 do Nubank.
 *
 * Referências: Nubank e PicPay, outubro/2026; Bradesco e XP, agosto/2026;
 * Banco do Brasil, fevereiro/2026.
 */
export const OFERTAS_POPULARES: Oferta[] = [
  {
    id: `${PREFIXO_POPULAR}nubank`,
    cor: 0,
    // Tecnicamente um RDB: mesma tributação e cobertura do FGC de um CDB.
    nome: "Caixinha Nubank",
    instituicao: "Nubank",
    tipo: "CDB",
    indexador: "pos",
    taxa: 100,
    prazo: { tipo: "meses", meses: 36 },
    liquidez: "diaria",
    carenciaMeses: 0,
    aplicacaoMinima: 1,
    rating: "nao_informado",
  },
  {
    id: `${PREFIXO_POPULAR}bb`,
    cor: 1,
    nome: "CDB Banco do Brasil",
    instituicao: "Banco do Brasil",
    tipo: "CDB",
    indexador: "pos",
    taxa: 98.5,
    prazo: { tipo: "meses", meses: 36 },
    liquidez: "diaria",
    carenciaMeses: 0,
    aplicacaoMinima: 100,
    rating: "nao_informado",
  },
  {
    id: `${PREFIXO_POPULAR}picpay`,
    cor: 2,
    nome: "CDB PicPay",
    instituicao: "PicPay",
    tipo: "CDB",
    indexador: "pos",
    taxa: 102,
    prazo: { tipo: "meses", meses: 36 },
    liquidez: "carencia",
    carenciaMeses: 1,
    aplicacaoMinima: 100,
    rating: "nao_informado",
  },
  {
    id: `${PREFIXO_POPULAR}bradesco`,
    cor: 3,
    nome: "LCI Bradesco",
    instituicao: "Bradesco",
    tipo: "LCI",
    indexador: "pos",
    taxa: 90,
    prazo: { tipo: "meses", meses: 12 },
    liquidez: "vencimento",
    carenciaMeses: 0,
    aplicacaoMinima: 1_000,
    rating: "nao_informado",
  },
  {
    id: `${PREFIXO_POPULAR}xp`,
    cor: 4,
    nome: "LCA XP",
    instituicao: "XP",
    tipo: "LCA",
    indexador: "pos",
    taxa: 95,
    prazo: { tipo: "meses", meses: 12 },
    liquidez: "vencimento",
    carenciaMeses: 0,
    aplicacaoMinima: 1_000,
    rating: "nao_informado",
  },
];

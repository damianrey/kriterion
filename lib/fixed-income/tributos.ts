import { REGRAS_FISCAIS, type RegrasFiscais } from "@/config/regras-fiscais";
import type { Oferta, TipoOferta } from "./types";

/** Alíquota de IR (fração) para o prazo em dias corridos. */
export function aliquotaIR(
  tipo: TipoOferta,
  dias: number,
  regras: RegrasFiscais = REGRAS_FISCAIS,
): number {
  if (regras.ir.isentoPessoaFisica[tipo]) return 0;
  const faixa = regras.ir.faixas.find(({ ateDias }) => ateDias === null || dias <= ateDias);
  return faixa?.aliquota ?? 0;
}

/** Alíquota de IOF (fração do rendimento) para o prazo em dias corridos. */
export function aliquotaIOF(
  tipo: TipoOferta,
  dias: number,
  regras: RegrasFiscais = REGRAS_FISCAIS,
): number {
  if (!regras.iof.incide[tipo] || dias < 1) return 0;
  return regras.iof.tabela[dias - 1] ?? 0;
}

export interface Tributos {
  iof: number;
  ir: number;
  aliquotaIR: number;
  rendimentoLiquido: number;
}

/**
 * O IOF incide primeiro, sobre o rendimento; o IR incide sobre o rendimento já
 * sem o IOF. Rendimento negativo não gera imposto.
 */
export function calcularTributos(
  rendimentoBruto: number,
  tipo: TipoOferta,
  dias: number,
  regras: RegrasFiscais = REGRAS_FISCAIS,
): Tributos {
  const aliquota = aliquotaIR(tipo, dias, regras);
  if (rendimentoBruto <= 0) {
    return { iof: 0, ir: 0, aliquotaIR: aliquota, rendimentoLiquido: rendimentoBruto };
  }
  const iof = rendimentoBruto * aliquotaIOF(tipo, dias, regras);
  const ir = (rendimentoBruto - iof) * aliquota;
  return { iof, ir, aliquotaIR: aliquota, rendimentoLiquido: rendimentoBruto - iof - ir };
}

/**
 * Taxa de custódia da B3 no Tesouro Direto, proporcional aos dias, sobre o saldo médio do
 * período. No Tesouro Selic, só o saldo acima da isenção paga. Simplificação conservadora: a
 * custódia não é descontada da base do IR, o que deixa o líquido um pouco abaixo do real.
 */
export function custodiaTesouro(
  oferta: Pick<Oferta, "tipo" | "indexador">,
  valorInicial: number,
  valorBruto: number,
  dias: number,
  regras: RegrasFiscais = REGRAS_FISCAIS,
): number {
  if (oferta.tipo !== "Tesouro" || dias <= 0) return 0;
  const { taxaAa, isencaoSelic } = regras.custodiaTesouro;
  const saldoMedio = (valorInicial + valorBruto) / 2;
  const base = oferta.indexador === "selic" ? Math.max(0, saldoMedio - isencaoSelic) : saldoMedio;
  return base * taxaAa * (dias / regras.capitalizacao.diasCorridosPorAno);
}

import { FAIXAS_REFERENCIA as F } from "@/config/faixas-referencia";
import { REGRAS_FISCAIS, type RegrasFiscais } from "@/config/regras-fiscais";
import { normalizar } from "@/lib/engine/pontuacao";
import type { Indicador } from "@/lib/engine/types";
import { formatarMeses, formatarPercentual } from "@/lib/format";
import { adicionarMeses, diasCorridos } from "./calendario";
import type { ContextoRendaFixa, IdIndicador, Oferta, Rating, Simulacao } from "./types";

export const ROTULO_RATING: Record<Rating, string> = {
  AAA: "AAA",
  AA: "AA",
  A: "A",
  BBB: "BBB",
  BB: "BB",
  B: "B",
  CCC: "CCC",
  CC: "CC",
  C: "C",
  nao_informado: "não informado",
};

/** Fração do valor na instituição que fica dentro da cobertura do FGC. */
export function coberturaFgc(
  oferta: Oferta,
  exposicao: number,
  regras: RegrasFiscais = REGRAS_FISCAIS,
): number {
  if (!regras.fgc.cobre[oferta.tipo]) return 0;
  return exposicao > 0 ? Math.min(1, regras.fgc.limitePorInstituicao / exposicao) : 1;
}

export function notaSeguranca(
  oferta: Oferta,
  exposicao: number,
  regras: RegrasFiscais = REGRAS_FISCAIS,
): number {
  // Risco do Tesouro Nacional: a referência de menor risco de crédito no país.
  if (oferta.tipo === "Tesouro") return 100;
  const { pesoFgc, pesoRating, notaRating } = F.seguranca;
  return coberturaFgc(oferta, exposicao, regras) * 100 * pesoFgc + notaRating[oferta.rating] * pesoRating;
}

export function notaLiquidez(oferta: Oferta): number {
  if (oferta.liquidez === "diaria") return F.liquidez.diaria;
  if (oferta.liquidez === "vencimento") return F.liquidez.somenteVencimento;
  return normalizar(oferta.carenciaMeses, { tipo: "pontos", pontos: F.liquidez.carencia });
}

export function notaAderencia(
  oferta: Oferta,
  simulacao: Simulacao,
  horizonteMeses: number,
  dataBase: string,
): number {
  const { aderencia } = F;
  if (simulacao.situacao === "bloqueado") return aderencia.bloqueado;
  if (simulacao.situacao === "resgate_antecipado") {
    return oferta.liquidez === "diaria" ? aderencia.resgateLivre : aderencia.resgateAposCarencia;
  }
  if (!simulacao.venceAntesDoHorizonte) return aderencia.coincide;
  const diasHorizonte = diasCorridos(dataBase, adicionarMeses(dataBase, horizonteMeses));
  const proporcao = diasHorizonte > 0 ? simulacao.diasCorridos / diasHorizonte : 0;
  return aderencia.venceMuitoAntes + proporcao * (aderencia.coincide - aderencia.venceMuitoAntes);
}

function descreverLiquidez(oferta: Oferta): string {
  if (oferta.liquidez === "diaria") return "Diária";
  if (oferta.liquidez === "vencimento") return "Só no vencimento";
  return `Carência de ${formatarMeses(oferta.carenciaMeses)}`;
}

function descreverAderencia(simulacao: Simulacao): string {
  if (simulacao.situacao === "bloqueado") return "Vence depois, sem resgate";
  if (simulacao.situacao === "resgate_antecipado") return "Vence depois, com resgate";
  return simulacao.venceAntesDoHorizonte ? "Vence antes" : "Coincide";
}

/** Valores dos cinco indicadores usados pelo motor de pontuação. */
export function calcularIndicadores(
  { oferta, investidor, simulacao, exposicaoInstituicao }: ContextoRendaFixa,
  dataBase: string,
  regras: RegrasFiscais = REGRAS_FISCAIS,
): Indicador<IdIndicador>[] {
  const cobertura = coberturaFgc(oferta, exposicaoInstituicao, regras);
  const proporcaoMinimo = investidor.valor > 0 ? oferta.aplicacaoMinima / investidor.valor : Infinity;
  return [
    {
      id: "rentabilidade",
      valor: simulacao.pctCdiLiquido,
      valorTexto: `${formatarPercentual(simulacao.pctCdiLiquido, 1)} do CDI líquido`,
    },
    {
      id: "seguranca",
      valor: notaSeguranca(oferta, exposicaoInstituicao, regras),
      valorTexto:
        oferta.tipo === "Tesouro"
          ? "Tesouro Nacional, sem FGC"
          : `FGC ${formatarPercentual(cobertura * 100, 0)}, rating ${ROTULO_RATING[oferta.rating]}`,
    },
    { id: "liquidez", valor: notaLiquidez(oferta), valorTexto: descreverLiquidez(oferta) },
    {
      id: "aderencia",
      valor: notaAderencia(oferta, simulacao, investidor.horizonteMeses, dataBase),
      valorTexto: descreverAderencia(simulacao),
    },
    {
      id: "acessibilidade",
      valor: proporcaoMinimo,
      valorTexto: `Mínimo = ${formatarPercentual(proporcaoMinimo * 100, 1)} do valor`,
    },
  ];
}

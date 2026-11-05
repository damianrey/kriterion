import { REGRAS_FISCAIS, type RegrasFiscais } from "@/config/regras-fiscais";
import { formatarMeses } from "@/lib/format";
import { diasCorridos } from "./calendario";
import { dataDeVencimento } from "./simulacao";
import type { Oferta } from "./types";

/** Problemas de cadastro. Avisam o usuário, mas não impedem a simulação. */
export function validarOferta(
  oferta: Oferta,
  dataBase: string,
  regras: RegrasFiscais = REGRAS_FISCAIS,
): string[] {
  const problemas: string[] = [];
  if (!oferta.nome.trim()) problemas.push("Informe um nome para a oferta.");
  if (!oferta.instituicao.trim()) problemas.push("Informe a instituição emissora.");
  // No Tesouro Selic, a taxa é um acréscimo sobre a Selic e pode ser zero.
  if (oferta.indexador === "selic" ? oferta.taxa < 0 : oferta.taxa <= 0) {
    problemas.push("A taxa precisa ser maior que zero.");
  }

  const vencimento = dataDeVencimento(oferta, dataBase);
  const prazoDias = diasCorridos(dataBase, vencimento);
  if (prazoDias <= 0) problemas.push("O vencimento precisa ser uma data futura.");

  if (oferta.liquidez === "carencia") {
    if (oferta.carenciaMeses <= 0) problemas.push("Informe o prazo de carência.");
    if (oferta.prazo.tipo === "meses" && oferta.carenciaMeses > oferta.prazo.meses) {
      problemas.push("A carência não pode ser maior que o prazo até o vencimento.");
    }
  }

  if (oferta.tipo === "LCI" || oferta.tipo === "LCA") {
    const { padrao, indicePrecos } = regras.carenciaMinimaMeses[oferta.tipo];
    const minimo = oferta.indexador === "ipca" ? indicePrecos : padrao;
    const prazoMeses = prazoDias / 30.4375;
    const carenciaEfetiva =
      oferta.liquidez === "diaria"
        ? 0
        : oferta.liquidez === "carencia"
          ? oferta.carenciaMeses
          : prazoMeses;
    // Meio mês de folga: "6 meses" pode ter poucos dias a menos que 6 × 30,44.
    if (carenciaEfetiva < minimo - 0.5) {
      problemas.push(
        `${oferta.tipo}${oferta.indexador === "ipca" ? " corrigida por índice de preços" : ""} exige carência mínima de ${formatarMeses(minimo)}.`,
      );
    }
  }
  return problemas;
}

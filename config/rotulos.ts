import type { Perfil } from "@/lib/engine/types";
import { formatarData, formatarMeses, formatarNumero } from "@/lib/format";
import type { FluxoTesouro, Indexador, Oferta, Reinvestimento, Rating, TipoLiquidez, TipoOferta } from "@/lib/fixed-income/types";

export const OPCOES_TIPO: { value: TipoOferta; label: string }[] = [
  { value: "CDB", label: "CDB" },
  { value: "LCI", label: "LCI" },
  { value: "LCA", label: "LCA" },
  { value: "Tesouro", label: "Tesouro Direto" },
];

export const OPCOES_INDEXADOR: { value: Indexador; label: string }[] = [
  { value: "pos", label: "Pós-fixado (% do CDI)" },
  { value: "pre", label: "Prefixado (% a.a.)" },
  { value: "ipca", label: "Híbrido (IPCA + % a.a.)" },
];

export const OPCOES_INDEXADOR_TESOURO: { value: Indexador; label: string }[] = [
  { value: "selic", label: "Tesouro Selic (Selic + % a.a.)" },
  { value: "pre", label: "Tesouro Prefixado (% a.a.)" },
  { value: "ipca", label: "Tesouro IPCA+ (IPCA + % a.a.)" },
];

/** Formas de pagamento do Tesouro que existem para cada indexador. */
export const OPCOES_FLUXO_TESOURO: Record<"pre" | "ipca", { value: FluxoTesouro; label: string }[]> = {
  pre: [
    { value: "unico", label: "Tudo no vencimento" },
    { value: "semestral", label: "Juros semestrais" },
  ],
  ipca: [
    { value: "unico", label: "Tudo no vencimento" },
    { value: "semestral", label: "Juros semestrais" },
    { value: "renda", label: "Renda+ (240 parcelas mensais)" },
    { value: "educa", label: "Educa+ (60 parcelas mensais)" },
  ],
};

export const OPCOES_REINVESTIMENTO: { value: Reinvestimento; label: string }[] = [
  { value: "taxa", label: "Na taxa do próprio título" },
  { value: "selic", label: "No Tesouro Selic" },
  { value: "parado", label: "Sem reinvestir" },
];

/** Completa frases sobre os pagamentos recebidos antes do resgate: masculino plural. */
export const DESCRICAO_REINVESTIMENTO: Record<Reinvestimento, string> = {
  taxa: "reinvestidos na mesma taxa do título",
  selic: "reinvestidos no Tesouro Selic",
  parado: "guardados sem render até o resgate",
};

export const OPCOES_LIQUIDEZ: { value: TipoLiquidez; label: string }[] = [
  { value: "diaria", label: "Diária" },
  { value: "carencia", label: "Com carência" },
  { value: "vencimento", label: "Somente no vencimento" },
];

export const OPCOES_PERFIL: { value: Perfil; label: string }[] = [
  { value: "conservador", label: "Conservador" },
  { value: "moderado", label: "Moderado" },
  { value: "arrojado", label: "Arrojado" },
];

export const OPCOES_RATING: { value: Rating; label: string }[] = [
  { value: "nao_informado", label: "Não informado" },
  ...(["AAA", "AA", "A", "BBB", "BB", "B", "CCC", "CC", "C"] as const).map((rating) => ({
    value: rating,
    label: rating,
  })),
];

export function descreverTaxa({ indexador, taxa }: Pick<Oferta, "indexador" | "taxa">): string {
  if (indexador === "pos") return `${formatarNumero(taxa, taxa % 1 ? 1 : 0)}% do CDI`;
  if (indexador === "pre") return `${formatarNumero(taxa, 2)}% a.a.`;
  if (indexador === "selic") return `Selic + ${formatarNumero(taxa, 2)}% a.a.`;
  return `IPCA + ${formatarNumero(taxa, 2)}% a.a.`;
}

export function descreverPrazo({ prazo }: Pick<Oferta, "prazo">): string {
  return prazo.tipo === "meses" ? formatarMeses(prazo.meses) : `até ${formatarData(prazo.data)}`;
}

export function descreverLiquidez({
  liquidez,
  carenciaMeses,
}: Pick<Oferta, "liquidez" | "carenciaMeses">): string {
  if (liquidez === "diaria") return "liquidez diária";
  if (liquidez === "carencia") return `carência de ${formatarMeses(carenciaMeses)}`;
  return "resgate no vencimento";
}

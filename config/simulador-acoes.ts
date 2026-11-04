import type { ConfiguracaoSimulador, ModoDivisao } from "@/lib/acoes/simulador";

export const CENARIOS = [
  {
    id: "pessimista",
    rotulo: "Pessimista",
    ajuda:
      "Quanto o preço das ações variaria em 1 ano se o período fosse ruim. Use um número negativo para queda. É uma hipótese sua: −20% é só um exemplo.",
  },
  {
    id: "base",
    rotulo: "Base",
    ajuda:
      "Quanto o preço das ações variaria em 1 ano no cenário intermediário. Com 0%, o preço fica igual, e o ganho vem só dos dividendos. É uma hipótese sua.",
  },
  {
    id: "otimista",
    rotulo: "Otimista",
    ajuda:
      "Quanto o preço das ações variaria em 1 ano se o período fosse bom. É uma hipótese sua: +20% é só um exemplo, não uma estimativa do site.",
  },
] as const;

export const OPCOES_DIVISAO: { value: ModoDivisao; label: string }[] = [
  { value: "iguais", label: "Partes iguais" },
  { value: "nota", label: "Proporcional à nota" },
  { value: "manual", label: "Percentuais definidos por você" },
];

/** Exemplos editáveis, não projeções: o site não estima a valorização de nenhuma ação. */
export const SIMULADOR_PADRAO: ConfiguracaoSimulador = {
  modo: "iguais",
  percentuais: {},
  variacoes: { pessimista: -20, base: 0, otimista: 20 },
  variacaoDolar: 0,
};

import { FAIXAS_REFERENCIA as F } from "@/config/faixas-referencia";
import { REGRAS_FISCAIS } from "@/config/regras-fiscais";
import type { ConfiguracaoClasse } from "@/lib/engine/types";
import { formatarBRL, formatarPercentual } from "@/lib/format";
import type { ContextoRendaFixa, IdIndicador } from "@/lib/fixed-income/types";

const LIMITE_FGC = REGRAS_FISCAIS.fgc.limitePorInstituicao;

export const RENDA_FIXA_BANCARIA: ConfiguracaoClasse<ContextoRendaFixa, IdIndicador> = {
  id: "renda-fixa-bancaria",
  rotulo: "Renda fixa bancária",
  indicadores: [
    {
      id: "rentabilidade",
      rotulo: "Rentabilidade líquida",
      descricao:
        "Quanto a oferta rende depois de IR e IOF, comparada a um CDB de 100% do CDI com os mesmos impostos. 100% significa empate com o CDI líquido.",
      normalizacao: {
        tipo: "linear",
        min: F.rentabilidade.pctCdiLiquidoMin,
        max: F.rentabilidade.pctCdiLiquidoMax,
      },
    },
    {
      id: "seguranca",
      rotulo: "Segurança",
      descricao:
        "Combina quanto do valor fica coberto pelo FGC com o rating do emissor. Ofertas sem rating recebem nota intermediária.",
      normalizacao: { tipo: "direta" },
    },
    {
      id: "liquidez",
      rotulo: "Liquidez",
      descricao:
        "Facilidade de resgatar antes do vencimento. Resgate diário vale mais que carência curta, que vale mais que resgate só no vencimento.",
      normalizacao: { tipo: "direta" },
    },
    {
      id: "aderencia",
      rotulo: "Aderência ao horizonte",
      descricao:
        "Se o vencimento combina com o prazo que você pretende ficar aplicado. Vencer muito antes traz risco de reinvestimento; vencer depois sem resgate é o pior caso.",
      normalizacao: { tipo: "direta" },
    },
    {
      id: "acessibilidade",
      rotulo: "Acessibilidade",
      descricao:
        "Quanto a aplicação mínima pesa em relação ao valor que você vai investir. Se a mínima for maior que o valor, a nota é zero.",
      normalizacao: { tipo: "pontos", pontos: F.acessibilidade.pontos },
    },
  ],
  pesosPorPerfil: {
    conservador: { rentabilidade: 40, seguranca: 30, liquidez: 15, aderencia: 10, acessibilidade: 5 },
    moderado: { rentabilidade: 50, seguranca: 20, liquidez: 15, aderencia: 10, acessibilidade: 5 },
    arrojado: { rentabilidade: 60, seguranca: 10, liquidez: 15, aderencia: 10, acessibilidade: 5 },
  },
  ajustesDePeso: [{ condicao: "precisaLiquidez", indicador: "liquidez", peso: 30 }],
  redFlags: [
    {
      id: "fgc_sem_rating_bom",
      ativa: ({ exposicaoInstituicao, oferta }) =>
        oferta.tipo !== "Tesouro" &&
        exposicaoInstituicao > LIMITE_FGC &&
        !F.seguranca.ratingsBons.includes(oferta.rating),
      mensagem: ({ exposicaoInstituicao, oferta }) =>
        `${formatarBRL(exposicaoInstituicao)} em ${oferta.instituicao} excede a cobertura do FGC, e o emissor não tem rating bom.`,
    },
    {
      id: "vencimento_sem_liquidez",
      ativa: ({ simulacao }) => simulacao.situacao === "bloqueado",
      mensagem: () => "Não é possível resgatar no seu horizonte.",
    },
    {
      id: "minimo_acima_do_valor",
      ativa: ({ oferta, investidor }) => oferta.aplicacaoMinima > investidor.valor,
      mensagem: ({ oferta }) =>
        `A aplicação mínima de ${formatarBRL(oferta.aplicacaoMinima)} é maior que o valor a investir.`,
    },
    {
      id: "rentabilidade_acima_do_mercado",
      ativa: ({ simulacao }) => simulacao.pctCdiLiquido > F.rentabilidade.pctCdiLiquidoSuspeito,
      mensagem: ({ simulacao }) =>
        `Rende ${formatarPercentual(simulacao.pctCdiLiquido, 1)} do CDI líquido, muito acima do mercado. Taxas assim costumam indicar maior risco do emissor.`,
    },
  ],
  notaMaximaComRedFlag: 49,
  faixas: [
    { classificacao: "destaque", notaMinima: 75 },
    { classificacao: "neutro", notaMinima: 50 },
    { classificacao: "atencao", notaMinima: 0 },
  ],
};

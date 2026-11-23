import { REGRAS_FISCAIS, type RegrasFiscais } from "@/config/regras-fiscais";
import { adicionarMeses, diasCorridos, diasUteis } from "./calendario";
import { fluxoEfetivo } from "./fluxos";
import { percentualDoCdi, resgateEm, resolverResgate } from "./simulacao";
import type { Investidor, Oferta, Premissas, Simulacao } from "./types";

type PremissasCalculo = Pick<Premissas, "cdiProjetado" | "ipcaProjetado"> &
  Partial<Pick<Premissas, "reinvestimento">>;

export interface Lote {
  /** Data ISO da aplicação. */
  data: string;
  valor: number;
}

/**
 * Aplicação inicial na data base e um aporte por mês até o mês anterior ao resgate. Aportes na
 * data do resgate ou depois dela não entram: o título já venceu ou foi resgatado.
 */
export function lotesDosAportes(
  dataBase: string,
  valorInicial: number,
  aporteMensal: number,
  horizonteMeses: number,
  dataResgate: string,
): { lotes: Lote[]; foraDoPrazo: number } {
  const lotes: Lote[] = valorInicial > 0 ? [{ data: dataBase, valor: valorInicial }] : [];
  let foraDoPrazo = 0;
  if (aporteMensal > 0) {
    for (let mes = 1; mes < horizonteMeses; mes++) {
      const data = adicionarMeses(dataBase, mes);
      if (diasCorridos(data, dataResgate) > 0) lotes.push({ data, valor: aporteMensal });
      else foraDoPrazo++;
    }
  }
  return { lotes, foraDoPrazo };
}

/**
 * Soma o resgate de cada lote na mesma data. Cada um paga IR e IOF pelo próprio prazo: o aporte
 * mais recente cai em alíquota maior. Supõe a mesma taxa da oferta em todos os aportes.
 *
 * No Tesouro Selic, a isenção de custódia (saldo até R$ 10 mil) vale uma vez para a posição
 * toda, não por lote: os lotes pagam custódia cheia e a isenção é abatida no fim, sobre o saldo
 * médio da posição no período.
 */
export function resgatarLotes(
  oferta: Oferta,
  lotes: readonly Lote[],
  dataResgate: string,
  premissas: PremissasCalculo,
  regras: RegrasFiscais = REGRAS_FISCAIS,
) {
  const selic = oferta.tipo === "Tesouro" && oferta.indexador === "selic";
  const regrasDoLote = selic
    ? { ...regras, custodiaTesouro: { ...regras.custodiaTesouro, isencaoSelic: 0 } }
    : regras;
  const total = { valorInvestido: 0, valorBruto: 0, iof: 0, ir: 0, custodia: 0, valorLiquido: 0 };
  let primeiraData: string | null = null;
  for (const { data, valor } of lotes) {
    if (diasCorridos(data, dataResgate) < 0) continue;
    if (primeiraData === null || data < primeiraData) primeiraData = data;
    const resgate = resgateEm(oferta, valor, data, dataResgate, premissas, regrasDoLote);
    total.valorInvestido += valor;
    total.valorBruto += resgate.valorBruto;
    total.iof += resgate.iof;
    total.ir += resgate.ir;
    total.custodia += resgate.custodia;
    total.valorLiquido += resgate.valorLiquido;
  }
  if (selic && primeiraData !== null && total.custodia > 0) {
    // Custódia cheia = taxa × saldo médio × dias; a isenção tira taxa × R$ 10 mil × dias.
    const { taxaAa, isencaoSelic } = regras.custodiaTesouro;
    const dias = Math.max(0, diasCorridos(primeiraData, dataResgate));
    const isencao = isencaoSelic * taxaAa * (dias / regras.capitalizacao.diasCorridosPorAno);
    const abatimento = Math.min(total.custodia, isencao);
    total.custodia -= abatimento;
    total.valorLiquido += abatimento;
  }
  return total;
}

/**
 * Taxa interna de retorno anual (base 252) de aplicações e de um resgate. `anos` é o tempo de
 * cada fluxo desde o primeiro; saídas negativas, entrada positiva. Bisseção: a função é monótona
 * nesse formato de fluxo.
 */
export function taxaInternaAnual(fluxos: readonly { anos: number; valor: number }[]): number {
  const vpl = (taxa: number) => fluxos.reduce((soma, { anos, valor }) => soma + valor / (1 + taxa) ** anos, 0);
  let baixa = -0.99;
  let alta = 10;
  if (vpl(baixa) * vpl(alta) > 0) return 0;
  for (let i = 0; i < 100 && alta - baixa > 1e-10; i++) {
    const meio = (baixa + alta) / 2;
    if (vpl(baixa) * vpl(meio) <= 0) alta = meio;
    else baixa = meio;
  }
  return (baixa + alta) / 2;
}

/** Taxa que faz a função crescente chegar ao alvo, por bisseção entre os limites. */
function resolverTaxa(funcao: (taxa: number) => number, alvo: number, minimo: number, maximo: number): number {
  let baixa = minimo;
  let alta = maximo;
  for (let i = 0; i < 60 && alta - baixa > 1e-6; i++) {
    const meio = (baixa + alta) / 2;
    if (funcao(meio) < alvo) baixa = meio;
    else alta = meio;
  }
  return (baixa + alta) / 2;
}

/** CDB de referência, tributado, com resgate a qualquer momento. */
function cdbReferencia(indexador: "pos" | "pre", taxa: number): Oferta {
  return {
    id: "referencia",
    nome: "CDB de referência",
    instituicao: "",
    tipo: "CDB",
    indexador,
    taxa,
    prazo: { tipo: "meses", meses: 1200 },
    liquidez: "diaria",
    carenciaMeses: 0,
    aplicacaoMinima: 0,
    rating: "nao_informado",
    cor: 0,
  };
}

/**
 * Simulação com aplicação inicial e aportes mensais, para títulos que pagam tudo no resgate. As
 * métricas anuais saem da taxa interna de retorno dos fluxos; as comparações com o CDI usam um
 * CDB com os mesmos aportes, tributado lote a lote.
 */
export function simularComAportes(
  oferta: Oferta,
  investidor: Pick<Investidor, "valor" | "horizonteMeses" | "aporteMensal">,
  premissas: PremissasCalculo,
  dataBase: string,
  regras: RegrasFiscais = REGRAS_FISCAIS,
): Simulacao | null {
  const aporteMensal = investidor.aporteMensal ?? 0;
  if (aporteMensal <= 0 || fluxoEfetivo(oferta) !== "unico") return null;
  const prazo = resolverResgate(oferta, investidor.horizonteMeses, dataBase);
  const { lotes, foraDoPrazo } = lotesDosAportes(
    dataBase,
    investidor.valor,
    aporteMensal,
    investidor.horizonteMeses,
    prazo.dataResgate,
  );
  const total = resgatarLotes(oferta, lotes, prazo.dataResgate, premissas, regras);
  // Resgate antes do vencimento: cada aporte cumpre a própria carência, contada da data dele.
  const emCarencia =
    prazo.situacao === "resgate_antecipado" && oferta.liquidez === "carencia"
      ? lotes.filter(({ data }) => diasCorridos(adicionarMeses(data, oferta.carenciaMeses), prazo.dataResgate) < 0).length
      : 0;
  const corridos = Math.max(0, diasCorridos(dataBase, prazo.dataResgate));
  const uteis = diasUteis(dataBase, prazo.dataResgate);
  const { diasUteisPorAno } = regras.capitalizacao;
  const anosDe = (data: string) => diasUteis(dataBase, data) / diasUteisPorAno;
  const anosResgate = anosDe(prazo.dataResgate);
  const aplicacoes = lotes.map(({ data, valor }) => ({ anos: anosDe(data), valor: -valor }));
  const taxaDe = (valorLiquido: number) =>
    taxaInternaAnual([...aplicacoes, { anos: anosResgate, valor: valorLiquido }]);

  const taxa = taxaDe(total.valorLiquido);
  // Fator do período equivalente à taxa interna, para expressar em % do CDI como no aporte único.
  const fatorEquivalente = (1 + taxa) ** (uteis / diasUteisPorAno);
  const liquidoCdb = (indexador: "pos" | "pre", taxaCdb: number) =>
    resgatarLotes(cdbReferencia(indexador, taxaCdb), lotes, prazo.dataResgate, premissas, regras).valorLiquido;
  const taxaCdi = taxaDe(liquidoCdb("pos", 100));
  const diaria = (anual: number) => (1 + anual) ** (1 / diasUteisPorAno) - 1;
  const cdbEquivalentePctCdi = resolverTaxa((pct) => liquidoCdb("pos", pct), total.valorLiquido, 0, 1000);
  const cdbEquivalenteTaxaAa = resolverTaxa((aa) => liquidoCdb("pre", aa), total.valorLiquido, 0, 200);
  const rendimentoBruto = total.valorBruto - total.valorInvestido;
  const baseIr = rendimentoBruto - total.iof;

  return {
    ...prazo,
    diasCorridos: corridos,
    diasUteis: uteis,
    valorInvestido: total.valorInvestido,
    valorBruto: total.valorBruto,
    rendimentoBruto,
    iof: total.iof,
    ir: total.ir,
    custodia: total.custodia,
    // Média ponderada dos lotes: os aportes recentes pagam alíquota maior.
    aliquotaIR: baseIr > 0 ? total.ir / baseIr : 0,
    valorLiquido: total.valorLiquido,
    rentabilidadeLiquidaAa: taxa * 100,
    pctCdiBruto: percentualDoCdi(fatorEquivalente, uteis, premissas.cdiProjetado, regras),
    pctCdiLiquido: diaria(taxaCdi) > 0 ? (diaria(taxa) / diaria(taxaCdi)) * 100 : 0,
    cdbEquivalentePctCdi,
    cdbEquivalenteTaxaAa,
    aportes: {
      mensal: aporteMensal,
      quantidade: lotes.length - (investidor.valor > 0 ? 1 : 0),
      foraDoPrazo,
      emCarencia,
    },
  };
}

/** Valor líquido de todos os lotes já aplicados até a data, como se fossem resgatados nela. */
export function valorLiquidoDosLotesEm(
  oferta: Oferta,
  lotes: readonly Lote[],
  data: string,
  premissas: PremissasCalculo,
  regras: RegrasFiscais = REGRAS_FISCAIS,
): { investido: number; liquido: number } {
  const aplicados = lotes.filter((lote) => diasCorridos(lote.data, data) >= 0);
  const { valorInvestido, valorLiquido } = resgatarLotes(oferta, aplicados, data, premissas, regras);
  return { investido: valorInvestido, liquido: valorLiquido };
}

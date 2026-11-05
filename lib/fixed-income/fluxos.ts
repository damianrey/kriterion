import { REGRAS_FISCAIS, type RegrasFiscais } from "@/config/regras-fiscais";
import { adicionarMeses, diasCorridos, diasUteis } from "./calendario";
import { aliquotaIR, calcularTributos, custodiaTesouro } from "./tributos";
import type { FluxoTesouro, Oferta, Premissas } from "./types";

type PremissasCalculo = Pick<Premissas, "cdiProjetado" | "ipcaProjetado"> &
  Partial<Pick<Premissas, "reinvestimento">>;
type FatorBruto = (
  oferta: Pick<Oferta, "indexador" | "taxa">,
  dias: { corridos: number; uteis: number },
  premissas: PremissasCalculo,
  regras: RegrasFiscais,
) => number;

/**
 * Títulos do Tesouro que pagam antes do vencimento. Juros semestrais existem no Prefixado e no
 * IPCA+; Renda+ e Educa+ são sempre IPCA+. Outras combinações são tratadas como pagamento único.
 */
export function fluxoEfetivo(oferta: Pick<Oferta, "tipo" | "indexador" | "fluxo">): FluxoTesouro {
  const { tipo, indexador, fluxo = "unico" } = oferta;
  if (tipo !== "Tesouro") return "unico";
  if (fluxo === "semestral" && (indexador === "pre" || indexador === "ipca")) return fluxo;
  if ((fluxo === "renda" || fluxo === "educa") && indexador === "ipca") return fluxo;
  return "unico";
}

/** Primeira parcela do Renda+ ou do Educa+: 15 de janeiro do ano de conversão. */
export function inicioDasParcelas(
  fluxo: "renda" | "educa",
  vencimento: string,
  regras: RegrasFiscais = REGRAS_FISCAIS,
): string {
  const ano = Number(vencimento.slice(0, 4)) - regras.rendaMensal[fluxo].anosDePagamento + 1;
  return `${ano}-01-15`;
}

/** Datas de pagamento depois da data-base, em ordem. */
export function datasDePagamento(
  fluxo: Exclude<FluxoTesouro, "unico">,
  vencimento: string,
  dataBase: string,
  regras: RegrasFiscais = REGRAS_FISCAIS,
): string[] {
  const datas: string[] = [];
  if (fluxo === "semestral") {
    for (let data = vencimento; data > dataBase; data = adicionarMeses(data, -6)) datas.unshift(data);
    return datas;
  }
  const inicio = inicioDasParcelas(fluxo, vencimento, regras);
  for (let parcela = 0; parcela < regras.rendaMensal[fluxo].parcelas; parcela++) {
    const data = adicionarMeses(inicio, parcela);
    if (data > dataBase) datas.push(data);
  }
  return datas;
}

export interface Pagamento {
  data: string;
  /** Valor pago por real aplicado. */
  valor: number;
  /** Quanto do pagamento devolve o capital, por real aplicado: fica fora da base do IR. */
  custo: number;
  /** Fator de acumulação do título da data-base até o pagamento. */
  fator: number;
}

/**
 * Pagamentos de cada real aplicado, com o preço calculado pela própria taxa de compra: cada
 * pagamento descontado pelo fator do título soma exatamente 1.
 *
 * - Juros semestrais: cupom fixo sobre o valor de face (NTN-F) ou sobre o valor corrigido pelo
 *   IPCA (NTN-B). O IR incide sobre o cupom inteiro e, no fim, sobre o principal menos o preço
 *   pago, como no Tesouro Direto.
 * - Renda+ e Educa+: parcelas iguais em termos reais. Cada uma devolve parte do capital, e só o
 *   rendimento paga IR.
 */
export function montarPagamentos(
  oferta: Oferta,
  fluxo: Exclude<FluxoTesouro, "unico">,
  vencimento: string,
  dataBase: string,
  premissas: PremissasCalculo,
  regras: RegrasFiscais,
  fatorBruto: FatorBruto,
): Pagamento[] {
  const datas = datasDePagamento(fluxo, vencimento, dataBase, regras);
  const cupom =
    fluxo === "semestral"
      ? Math.sqrt(1 + regras.cupomSemestralAa[oferta.indexador === "pre" ? "pre" : "ipca"]) - 1
      : 0;
  const brutos = datas.map((data, indice) => {
    const fator = fatorBruto(
      oferta,
      { corridos: diasCorridos(dataBase, data), uteis: diasUteis(dataBase, data) },
      premissas,
      regras,
    );
    // Correção pelo IPCA até a data: o fator do título sem a taxa real.
    const correcao =
      oferta.indexador === "ipca"
        ? (1 + premissas.ipcaProjetado / 100) ** (diasCorridos(dataBase, data) / regras.capitalizacao.diasCorridosPorAno)
        : 1;
    const ultimo = indice === datas.length - 1;
    const unidades = fluxo === "semestral" ? cupom + (ultimo ? 1 : 0) : 1;
    return { data, fator, nominal: unidades * correcao, ultimo };
  });
  const preco = brutos.reduce((soma, { nominal, fator }) => soma + nominal / fator, 0);
  return brutos.map(({ data, fator, nominal, ultimo }) => {
    const valor = nominal / preco;
    const custo = fluxo === "semestral" ? (ultimo ? 1 : 0) : valor / fator;
    return { data, valor, custo, fator };
  });
}

export interface ResultadoFluxos {
  /** Líquido mais tudo o que foi descontado: soma das linhas da tabela. */
  valorBruto: number;
  valorLiquido: number;
  iof: number;
  ir: number;
  custodia: number;
  /** Alíquota de IR pelo tempo total aplicado. */
  aliquotaIR: number;
}

/** Taxa da venda antecipada do Renda+ e do Educa+, pelo tempo aplicado, já multiplicada por ele. */
function custodiaVendaRenda(
  fluxo: "renda" | "educa",
  valorResgate: number,
  dias: number,
  regras: RegrasFiscais,
): number {
  const anos = dias / regras.capitalizacao.diasCorridosPorAno;
  const faixa = regras.rendaMensal[fluxo].vendaAntecipada.find(
    ({ ateAnos }) => ateAnos === null || anos <= ateAnos,
  );
  return valorResgate * (faixa?.taxaAa ?? 0) * anos;
}

/**
 * Valor de resgate de um título que paga antes do vencimento. Os pagamentos recebidos até a
 * data, já sem IR e custódia, seguem a premissa de reinvestimento: na mesma taxa do título
 * (padrão), no Tesouro Selic ou parados. Reinvestidos, pagam IR e custódia sobre o próprio
 * rendimento. O que ainda não foi pago é vendido pela taxa de compra: na venda real, o preço
 * segue o mercado.
 */
export function simularFluxos(
  oferta: Oferta,
  fluxo: Exclude<FluxoTesouro, "unico">,
  valor: number,
  dataBase: string,
  vencimento: string,
  dataResgate: string,
  premissas: PremissasCalculo,
  fatorBruto: FatorBruto,
  regras: RegrasFiscais = REGRAS_FISCAIS,
): ResultadoFluxos {
  const pagamentos = montarPagamentos(
    oferta,
    fluxo,
    vencimento,
    dataBase,
    premissas,
    regras,
    fatorBruto,
  );
  const { diasCorridosPorAno } = regras.capitalizacao;
  const diasTotais = Math.max(0, diasCorridos(dataBase, dataResgate));
  const fatorResgate = fatorBruto(
    oferta,
    { corridos: diasTotais, uteis: diasUteis(dataBase, dataResgate) },
    premissas,
    regras,
  );
  const { taxaAa } = regras.custodiaTesouro;
  const reinvestimento = premissas.reinvestimento ?? "taxa";
  // Título que recebe os pagamentos. No Tesouro Selic, o acréscimo sobre a Selic é desprezado.
  const destino: Pick<Oferta, "indexador" | "taxa"> =
    reinvestimento === "selic" ? { indexador: "selic", taxa: 0 } : oferta;
  const fatorDestino = (data: string) =>
    fatorBruto(
      destino,
      { corridos: diasCorridos(dataBase, data), uteis: diasUteis(dataBase, data) },
      premissas,
      regras,
    );
  const fatorDestinoNoResgate = reinvestimento === "selic" ? fatorDestino(dataResgate) : fatorResgate;
  const correcaoAte = (dias: number) =>
    oferta.indexador === "ipca" ? (1 + premissas.ipcaProjetado / 100) ** (dias / diasCorridosPorAno) : 1;

  let liquido = 0;
  let ir = 0;
  let iof = 0;
  let custodia = 0;
  // Saldo ainda no título, a valor de compra (soma dos pagamentos restantes descontados).
  let saldoNaBase = 1;
  let fatorAnterior = 1;
  let diasAnterior = 0;

  /** Custódia de 0,20% a.a. dos títulos com juros semestrais, sobre o saldo médio do trecho. */
  const custodiaDoTrecho = (fator: number, dias: number) =>
    fluxo === "semestral"
      ? taxaAa * valor * saldoNaBase * ((fatorAnterior + fator) / 2) * ((dias - diasAnterior) / diasCorridosPorAno)
      : 0;

  for (const pagamento of pagamentos) {
    const dias = diasCorridos(dataBase, pagamento.data);
    if (dias > diasTotais) break;
    const recebido = valor * pagamento.valor;
    const imposto = Math.max(0, recebido - valor * pagamento.custo) * aliquotaIR("Tesouro", dias, regras);
    let tarifa = custodiaDoTrecho(pagamento.fator, dias);
    if (fluxo !== "semestral") {
      const isencao =
        regras.salarioMinimo * regras.rendaMensal[fluxo].isencaoSalarios * correcaoAte(dias);
      tarifa = Math.max(0, recebido - isencao) * regras.custodiaExcedenteRendaAa * (dias / diasCorridosPorAno);
    }
    const reinvestido = recebido - imposto - tarifa;
    const crescimento =
      reinvestimento === "parado"
        ? 1
        : reinvestimento === "selic"
          ? fatorDestinoNoResgate / fatorDestino(pagamento.data)
          : fatorResgate / pagamento.fator;
    const diasReinvestido = diasTotais - dias;
    const tributosLote = calcularTributos(reinvestido * (crescimento - 1), "Tesouro", diasReinvestido, regras);
    // Parado, o dinheiro sai do Tesouro e não paga custódia.
    const custodiaLote =
      reinvestimento === "parado"
        ? 0
        : custodiaTesouro(
            { tipo: "Tesouro", indexador: destino.indexador },
            reinvestido,
            reinvestido * crescimento,
            diasReinvestido,
            regras,
          );
    liquido += reinvestido + tributosLote.rendimentoLiquido - custodiaLote;
    ir += imposto + tributosLote.ir;
    iof += tributosLote.iof;
    custodia += tarifa + custodiaLote;
    saldoNaBase -= pagamento.valor / pagamento.fator;
    fatorAnterior = pagamento.fator;
    diasAnterior = dias;
  }

  // O que falta pagar é vendido na data de resgate.
  const custoRestante = pagamentos
    .filter(({ data }) => diasCorridos(dataBase, data) > diasTotais)
    .reduce((soma, { custo }) => soma + custo, 0);
  if (saldoNaBase > 1e-9) {
    const venda = valor * saldoNaBase * fatorResgate;
    const tributos = calcularTributos(venda - valor * custoRestante, "Tesouro", diasTotais, regras);
    const tarifa =
      fluxo === "semestral"
        ? custodiaDoTrecho(fatorResgate, diasTotais)
        : custodiaVendaRenda(fluxo, venda, diasTotais, regras);
    liquido += venda - tributos.iof - tributos.ir - tarifa;
    ir += tributos.ir;
    iof += tributos.iof;
    custodia += tarifa;
  }

  return {
    valorBruto: liquido + ir + iof + custodia,
    valorLiquido: liquido,
    iof,
    ir,
    custodia,
    aliquotaIR: aliquotaIR("Tesouro", diasTotais, regras),
  };
}

import { REGRAS_FISCAIS, type RegrasFiscais } from "@/config/regras-fiscais";
import { FAIXAS_REFERENCIA as F } from "@/config/faixas-referencia";
import { adicionarMeses, diasCorridos, diasUteis } from "./calendario";
import { fluxoEfetivo, simularFluxos } from "./fluxos";
import { aliquotaIOF, aliquotaIR, calcularTributos, custodiaTesouro } from "./tributos";
import type { Investidor, Oferta, Premissas, SituacaoPrazo, Simulacao } from "./types";

type PremissasCalculo = Pick<Premissas, "cdiProjetado" | "ipcaProjetado"> &
  Partial<Pick<Premissas, "reinvestimento">>;

/** Taxa diária (fração) equivalente a uma taxa anual em %, em base 252. */
export function taxaDiariaCDI(cdiAa: number, regras: RegrasFiscais = REGRAS_FISCAIS): number {
  return (1 + cdiAa / 100) ** (1 / regras.capitalizacao.diasUteisPorAno) - 1;
}

/** Fator de acumulação bruto da oferta no período. */
export function fatorBruto(
  oferta: Pick<Oferta, "indexador" | "taxa">,
  dias: { corridos: number; uteis: number },
  premissas: PremissasCalculo,
  regras: RegrasFiscais = REGRAS_FISCAIS,
): number {
  const { diasUteisPorAno, diasCorridosPorAno, prefixado } = regras.capitalizacao;
  const taxa = oferta.taxa / 100;
  switch (oferta.indexador) {
    case "pos":
      return (1 + taxa * taxaDiariaCDI(premissas.cdiProjetado, regras)) ** dias.uteis;
    case "pre":
      return prefixado === "du252"
        ? (1 + taxa) ** (dias.uteis / diasUteisPorAno)
        : (1 + taxa) ** (dias.corridos / diasCorridosPorAno);
    case "selic":
      // O Tesouro Selic rende a Selic efetiva, que anda praticamente junto com o CDI.
      return (
        (1 + taxaDiariaCDI(premissas.cdiProjetado, regras)) ** dias.uteis *
        (1 + taxa) ** (dias.uteis / diasUteisPorAno)
      );
    case "ipca":
      return (
        (1 + premissas.ipcaProjetado / 100) ** (dias.corridos / diasCorridosPorAno) *
        (1 + taxa) ** (dias.uteis / diasUteisPorAno)
      );
  }
}

/** Expressa um fator do período como "X% do CDI". 0 se o prazo for nulo. */
export function percentualDoCdi(
  fator: number,
  uteis: number,
  cdiAa: number,
  regras: RegrasFiscais = REGRAS_FISCAIS,
): number {
  if (uteis <= 0) return 0;
  const diaria = taxaDiariaCDI(cdiAa, regras);
  return diaria > 0 ? ((fator ** (1 / uteis) - 1) / diaria) * 100 : 0;
}

export function dataDeVencimento(oferta: Pick<Oferta, "prazo">, dataBase: string): string {
  return oferta.prazo.tipo === "data"
    ? oferta.prazo.data
    : adicionarMeses(dataBase, oferta.prazo.meses);
}

export function resolverResgate(oferta: Oferta, horizonteMeses: number, dataBase: string) {
  const dataVencimento = dataDeVencimento(oferta, dataBase);
  const dataHorizonte = adicionarMeses(dataBase, horizonteMeses);
  const folga = diasCorridos(dataHorizonte, dataVencimento);

  if (folga <= F.aderencia.toleranciaDias) {
    return {
      situacao: "vence_no_horizonte" as SituacaoPrazo,
      dataVencimento,
      dataResgate: dataVencimento,
      venceAntesDoHorizonte: -folga > F.aderencia.toleranciaDias,
    };
  }
  const podeResgatar =
    oferta.liquidez === "diaria" ||
    (oferta.liquidez === "carencia" && oferta.carenciaMeses <= horizonteMeses);
  return {
    situacao: (podeResgatar ? "resgate_antecipado" : "bloqueado") as SituacaoPrazo,
    dataVencimento,
    // Bloqueado: o valor no horizonte é teórico e serve só para comparar no mesmo prazo.
    dataResgate: dataHorizonte,
    venceAntesDoHorizonte: false,
  };
}

/**
 * Bruto, tributos, custódia e líquido do resgate em uma data, sem considerar liquidez. Títulos
 * do Tesouro que pagam antes do vencimento seguem os próprios fluxos.
 */
export function resgateEm(
  oferta: Oferta,
  valor: number,
  dataBase: string,
  dataResgate: string,
  premissas: PremissasCalculo,
  regras: RegrasFiscais,
) {
  const fluxo = fluxoEfetivo(oferta);
  if (fluxo !== "unico") {
    return simularFluxos(
      oferta,
      fluxo,
      valor,
      dataBase,
      dataDeVencimento(oferta, dataBase),
      dataResgate,
      premissas,
      fatorBruto,
      regras,
    );
  }
  const dias = {
    corridos: Math.max(0, diasCorridos(dataBase, dataResgate)),
    uteis: diasUteis(dataBase, dataResgate),
  };
  const valorBruto = valor * fatorBruto(oferta, dias, premissas, regras);
  const tributos = calcularTributos(valorBruto - valor, oferta.tipo, dias.corridos, regras);
  const custodia = custodiaTesouro(oferta, valor, valorBruto, dias.corridos, regras);
  return {
    valorBruto,
    valorLiquido: valor + tributos.rendimentoLiquido - custodia,
    iof: tributos.iof,
    ir: tributos.ir,
    custodia,
    aliquotaIR: tributos.aliquotaIR,
  };
}

/** Valor líquido de resgate de uma oferta em uma data, sem considerar liquidez. */
export function valorLiquidoEm(
  oferta: Oferta,
  valor: number,
  dataBase: string,
  dataResgate: string,
  premissas: PremissasCalculo,
  regras: RegrasFiscais = REGRAS_FISCAIS,
): number {
  return resgateEm(oferta, valor, dataBase, dataResgate, premissas, regras).valorLiquido;
}

/** Calcula bruto, tributos e métricas de rentabilidade da oferta. */
export function simular(
  oferta: Oferta,
  investidor: Pick<Investidor, "valor" | "horizonteMeses">,
  premissas: PremissasCalculo,
  dataBase: string,
  regras: RegrasFiscais = REGRAS_FISCAIS,
): Simulacao {
  const { valor, horizonteMeses } = investidor;
  const prazo = resolverResgate(oferta, horizonteMeses, dataBase);
  const corridos = Math.max(0, diasCorridos(dataBase, prazo.dataResgate));
  const uteis = diasUteis(dataBase, prazo.dataResgate);
  const { diasUteisPorAno } = regras.capitalizacao;
  const cdi = premissas.cdiProjetado;

  const { valorBruto, valorLiquido, iof, ir, custodia, aliquotaIR: aliquota } = resgateEm(
    oferta,
    valor,
    dataBase,
    prazo.dataResgate,
    premissas,
    regras,
  );
  const fatorLiquido = valorLiquido / valor;

  // CDB de 100% do CDI no mesmo prazo, usado como referência do "CDI líquido".
  const fatorCdi = fatorBruto({ indexador: "pos", taxa: 100 }, { corridos, uteis }, premissas, regras);
  const fatorCdiLiquido =
    1 + calcularTributos(fatorCdi - 1, "CDB", corridos, regras).rendimentoLiquido;
  const diariaCdiLiquida = uteis > 0 ? fatorCdiLiquido ** (1 / uteis) - 1 : 0;
  const diariaOferta = uteis > 0 ? fatorLiquido ** (1 / uteis) - 1 : 0;

  // Gross-up: rendimento bruto que um CDB tributado precisaria para chegar ao mesmo líquido.
  const retencao =
    (1 - aliquotaIOF("CDB", corridos, regras)) * (1 - aliquotaIR("CDB", corridos, regras));
  const fatorEquivalente = 1 + (fatorLiquido - 1) / retencao;

  return {
    ...prazo,
    diasCorridos: corridos,
    diasUteis: uteis,
    valorInvestido: valor,
    valorBruto,
    rendimentoBruto: valorBruto - valor,
    iof,
    ir,
    custodia,
    aliquotaIR: aliquota,
    valorLiquido,
    rentabilidadeLiquidaAa: uteis > 0 ? (fatorLiquido ** (diasUteisPorAno / uteis) - 1) * 100 : 0,
    pctCdiBruto: percentualDoCdi(fatorLiquido, uteis, cdi, regras),
    pctCdiLiquido: diariaCdiLiquida > 0 ? (diariaOferta / diariaCdiLiquida) * 100 : 0,
    cdbEquivalentePctCdi: percentualDoCdi(fatorEquivalente, uteis, cdi, regras),
    cdbEquivalenteTaxaAa: uteis > 0 ? (fatorEquivalente ** (diasUteisPorAno / uteis) - 1) * 100 : 0,
  };
}

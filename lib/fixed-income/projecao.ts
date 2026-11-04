import { adicionarMeses } from "./calendario";
import type { CurvaAnual, Premissas } from "./types";

/**
 * Selic média ao longo do horizonte: interpola linearmente, mês a mês, entre a
 * taxa atual e as medianas de fim de ano do Focus. Depois da última âncora, a
 * taxa fica constante.
 */
export function mediaSelicNoHorizonte(
  selicAtual: number,
  fimDeAno: readonly CurvaAnual[],
  dataBase: string,
  horizonteMeses: number,
): number {
  if (horizonteMeses <= 0) return selicAtual;
  const inicio = mesAbsoluto(dataBase);
  const ancoras = [...fimDeAno]
    .sort((a, b) => a.ano - b.ano)
    .map(({ ano, valor }) => ({ mes: ano * 12 + 11, valor }))
    .filter(({ mes }) => mes > inicio);

  let soma = 0;
  for (let i = 1; i <= horizonteMeses; i++) {
    soma += interpolar(inicio + i, inicio, selicAtual, ancoras);
  }
  return soma / horizonteMeses;
}

function mesAbsoluto(iso: string): number {
  return Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
}

function interpolar(
  mes: number,
  inicio: number,
  valorInicial: number,
  ancoras: ReadonlyArray<{ mes: number; valor: number }>,
): number {
  let anterior = { mes: inicio, valor: valorInicial };
  for (const ancora of ancoras) {
    if (mes <= ancora.mes) {
      const proporcao = (mes - anterior.mes) / (ancora.mes - anterior.mes);
      return anterior.valor + proporcao * (ancora.valor - anterior.valor);
    }
    anterior = ancora;
  }
  return anterior.valor;
}

/** IPCA médio anual no horizonte, ponderado pelos meses que caem em cada ano. */
export function mediaIpcaNoHorizonte(
  ipcaAnual: readonly CurvaAnual[],
  referencia: number,
  dataBase: string,
  horizonteMeses: number,
): number {
  if (horizonteMeses <= 0 || ipcaAnual.length === 0) return referencia;
  const ordenado = [...ipcaAnual].sort((a, b) => a.ano - b.ano);
  let soma = 0;
  for (let i = 1; i <= horizonteMeses; i++) {
    const ano = Number(adicionarMeses(dataBase, i).slice(0, 4));
    const ponto = ordenado.find((item) => item.ano === ano) ?? ordenado[ordenado.length - 1];
    soma += ponto.valor;
  }
  return soma / horizonteMeses;
}

/** Devolve as premissas com as projeções recalculadas para o horizonte. */
export function aplicarProjecao(
  premissas: Premissas,
  dataBase: string,
  horizonteMeses: number,
): Premissas {
  if (!premissas.projecaoAutomatica) return premissas;
  const selicMedia = mediaSelicNoHorizonte(
    premissas.selicAtual,
    premissas.selicFimDeAno,
    dataBase,
    horizonteMeses,
  );
  const diferencaCdiSelic = premissas.cdiAtual - premissas.selicAtual;
  return {
    ...premissas,
    cdiProjetado: arredondar(selicMedia + diferencaCdiSelic),
    ipcaProjetado: arredondar(
      mediaIpcaNoHorizonte(premissas.ipcaAnual, premissas.ipca12Meses, dataBase, horizonteMeses),
    ),
  };
}

interface DadosRecebidos {
  cdiAtual: number | null;
  selicAtual: number | null;
  ipca12Meses: number | null;
  selicFimDeAno: CurvaAnual[];
  ipcaAnual: CurvaAnual[];
  dataFocus: string | null;
}

/** Aplica os dados do Banco Central, preservando o valor atual do que não veio. */
export function mesclarDadosMercado(
  premissas: Premissas,
  dados: DadosRecebidos,
  hoje: string,
): Premissas {
  return {
    ...premissas,
    cdiAtual: dados.cdiAtual ?? premissas.cdiAtual,
    selicAtual: dados.selicAtual ?? premissas.selicAtual,
    ipca12Meses: dados.ipca12Meses ?? premissas.ipca12Meses,
    selicFimDeAno: dados.selicFimDeAno.length > 0 ? dados.selicFimDeAno : premissas.selicFimDeAno,
    ipcaAnual: dados.ipcaAnual.length > 0 ? dados.ipcaAnual : premissas.ipcaAnual,
    dataFocus: dados.dataFocus ?? premissas.dataFocus,
    origem: "bcb",
    atualizadoEm: hoje,
  };
}

function arredondar(valor: number): number {
  return Math.round(valor * 100) / 100;
}

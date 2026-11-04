import { cacheLife } from "next/cache";
import type { CurvaAnual } from "@/lib/fixed-income/types";
import { extrairCurvaFocus, urlFocus, type LinhaFocus } from "./focus";

const SGS = "https://api.bcb.gov.br/dados/serie/bcdata.sgs";

const SERIES = { cdiAa: 4389, selicMeta: 432, ipca12Meses: 13522 } as const;

export interface DadosMercado {
  cdiAtual: number | null;
  selicAtual: number | null;
  ipca12Meses: number | null;
  selicFimDeAno: CurvaAnual[];
  ipcaAnual: CurvaAnual[];
  dataFocus: string | null;
  /** Fontes que não responderam. */
  falhas: string[];
}

async function buscarJson(url: string): Promise<unknown> {
  const resposta = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!resposta.ok) throw new Error(`BCB respondeu ${resposta.status}`);
  return resposta.json();
}

/** Cacheada: uma exceção não entra no cache, então uma falha é tentada de novo. */
async function ultimoValorSgs(serie: number): Promise<number> {
  "use cache";
  cacheLife("hours");
  const dados = (await buscarJson(`${SGS}.${serie}/dados/ultimos/1?formato=json`)) as {
    valor: string;
  }[];
  const valor = Number(dados[0]?.valor);
  if (!Number.isFinite(valor)) throw new Error(`Série ${serie} sem valor`);
  return valor;
}

async function curvaFocus(indicador: "Selic" | "IPCA", anoInicial: number) {
  "use cache";
  cacheLife("hours");
  const dados = (await buscarJson(urlFocus(indicador, anoInicial))) as { value: LinhaFocus[] };
  const resultado = extrairCurvaFocus(dados.value);
  if (resultado.curva.length === 0) throw new Error(`Focus sem dados de ${indicador}`);
  return resultado;
}

function resolvido<T>(resultado: PromiseSettledResult<T>): T | null {
  return resultado.status === "fulfilled" ? resultado.value : null;
}

export async function buscarDadosMercado(anoAtual: number): Promise<DadosMercado> {
  const [cdi, selic, ipca, focusSelic, focusIpca] = await Promise.allSettled([
    ultimoValorSgs(SERIES.cdiAa),
    ultimoValorSgs(SERIES.selicMeta),
    ultimoValorSgs(SERIES.ipca12Meses),
    curvaFocus("Selic", anoAtual),
    curvaFocus("IPCA", anoAtual),
  ]);
  const falhas = [
    cdi.status === "rejected" || selic.status === "rejected" || ipca.status === "rejected"
      ? "SGS"
      : null,
    focusSelic.status === "rejected" || focusIpca.status === "rejected" ? "Focus" : null,
  ].filter((falha): falha is string => falha !== null);

  return {
    cdiAtual: resolvido(cdi),
    selicAtual: resolvido(selic),
    ipca12Meses: resolvido(ipca),
    selicFimDeAno: resolvido(focusSelic)?.curva ?? [],
    ipcaAnual: resolvido(focusIpca)?.curva ?? [],
    dataFocus: resolvido(focusSelic)?.data ?? resolvido(focusIpca)?.data ?? null,
    falhas,
  };
}

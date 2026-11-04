import type { CurvaAnual } from "@/lib/fixed-income/types";

const FOCUS =
  "https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais";

export interface LinhaFocus {
  Data: string;
  DataReferencia: string;
  Mediana: number;
}

/**
 * A API Olinda recusa `+` como espaço e `%24` no lugar de `$`, justamente o que
 * URLSearchParams produz. Por isso a URL é montada à mão.
 */
export function urlFocus(indicador: "Selic" | "IPCA", anoInicial: number): string {
  const anos = [0, 1, 2, 3].map((i) => `DataReferencia eq '${anoInicial + i}'`).join(" or ");
  const filtro = `Indicador eq '${indicador}' and baseCalculo eq 0 and (${anos})`;
  return [
    `${FOCUS}?$filter=${encodeURIComponent(filtro)}`,
    `$orderby=${encodeURIComponent("Data desc")}`,
    "$top=40",
    "$select=Data,DataReferencia,Mediana",
    "$format=json",
  ].join("&");
}

/** Mantém, para cada ano, a mediana do boletim mais recente. */
export function extrairCurvaFocus(linhas: readonly LinhaFocus[]): {
  curva: CurvaAnual[];
  data: string | null;
} {
  const porAno = new Map<number, { data: string; valor: number }>();
  for (const { Data, DataReferencia, Mediana } of linhas) {
    const ano = Number(DataReferencia);
    const atual = porAno.get(ano);
    if (Number.isFinite(ano) && Number.isFinite(Mediana) && (!atual || Data > atual.data)) {
      porAno.set(ano, { data: Data, valor: Mediana });
    }
  }
  const curva = [...porAno.entries()]
    .map(([ano, { valor }]) => ({ ano, valor }))
    .sort((a, b) => a.ano - b.ano);
  const datas = [...porAno.values()].map(({ data }) => data).sort();
  return { curva, data: datas[datas.length - 1] ?? null };
}

/** Sem alias de importação: também roda direto no Node, pelo script de atualização. */
const MESES = "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(" ");
const TAXA_MAXIMA = 3;
const TAGS_DE_TAXA = new Set(["NetExpensesOverAssets", "ExpensesOverAssets"]);
const CONTAS_DE_PATRIMONIO = ["AssetsNet", "Assets", "AssetsFairValueDisclosure"];
const CONTAS_DE_TAXA = [
  "InvestmentCompanyExpenseRatioAfterIncentiveAllocation",
  "InvestmentCompanyExpenseRatioBeforeIncentiveAllocation",
  "ManagementAndServiceFeesBaseRate",
  "ManagementAndServiceFeesRate",
];

export interface TaxaSec {
  /** Em % ao ano. */
  taxa: number;
  data: string;
  adsh: string;
  /** Depois de descontos contratuais. */
  liquida: boolean;
}

export interface PatrimonioSec {
  patrimonio: number;
  data: string;
}

interface FatoSec {
  end: string;
  val: number;
  form?: string;
  accn?: string;
}

type FatosSec = Record<
  string,
  Record<string, { units?: Record<string, FatoSec[] | undefined> } | undefined> | undefined
>;

function tabela(texto: string, separador = "\t") {
  const [cabecalho, ...linhas] = texto.split(/\r?\n/);
  const nomes = cabecalho.split(separador);
  return { coluna: (nome: string) => nomes.indexOf(nome), linhas };
}

function isoDeAaaammdd(texto: string) {
  return `${texto.slice(0, 4)}-${texto.slice(4, 6)}-${texto.slice(6, 8)}`;
}

/** Datas do N-PORT vêm como 30-JUN-2026. */
function isoDeDataNport(texto: string): string {
  const [dia, mes, ano] = texto.split("-");
  const numero = MESES.indexOf(mes) + 1;
  return numero > 0 ? `${ano}-${String(numero).padStart(2, "0")}-${dia.padStart(2, "0")}` : "";
}

export function urlDoDocumentoSec(cik: number, adsh: string) {
  return `https://www.sec.gov/Archives/edgar/data/${cik}/${adsh.replaceAll("-", "")}/${adsh}-index.htm`;
}

/** Séries e classes de cada código. Uma série com vários códigos reúne o ETF e outras classes. */
export function lerFundosSec(data: ReadonlyArray<readonly [number, string, string, string]>) {
  const fundos = new Map<string, { cik: number; serie: string; classe: string }>();
  const classesPorSerie = new Map<string, number>();
  for (const [cik, serie, classe, ticker] of data) {
    fundos.set(ticker, { cik, serie, classe });
    classesPorSerie.set(serie, (classesPorSerie.get(serie) ?? 0) + 1);
  }
  return { fundos, classesPorSerie };
}

/**
 * Lê um trimestre dos dados de prospectos, somando ao que veio antes. Fica a entrega mais
 * recente de cada classe e, nela, a taxa com descontos contratuais, quando houver.
 */
export function lerTaxasDeProspectos(
  num: string,
  sub: string,
  taxas = new Map<string, TaxaSec>(),
): Map<string, TaxaSec> {
  const entregas = tabela(sub);
  const colunaAdsh = entregas.coluna("adsh");
  const colunaData = entregas.coluna("filed");
  const datas = new Map(
    entregas.linhas.map((linha) => {
      const campos = linha.split("\t");
      return [campos[colunaAdsh], campos[colunaData]] as const;
    }),
  );

  const numeros = tabela(num);
  const coluna = {
    adsh: numeros.coluna("adsh"),
    tag: numeros.coluna("tag"),
    serie: numeros.coluna("series"),
    dimensoes: numeros.coluna("otherdims"),
    valor: numeros.coluna("value"),
  };
  for (const linha of numeros.linhas) {
    if (!linha.includes("ExpensesOverAssets")) continue;
    const campos = linha.split("\t");
    const tag = campos[coluna.tag];
    if (!TAGS_DE_TAXA.has(tag)) continue;
    const taxa = Math.round(Number(campos[coluna.valor]) * 1e6) / 1e4;
    const adsh = campos[coluna.adsh];
    const dataBruta = datas.get(adsh);
    if (!dataBruta || !(taxa >= 0) || taxa > TAXA_MAXIMA) continue;
    const data = isoDeAaaammdd(dataBruta);
    const chave = campos[coluna.dimensoes].match(/Class=(C\d+)/)?.[1] ?? campos[coluna.serie];
    if (!chave) continue;
    const liquida = tag === "NetExpensesOverAssets";
    const atual = taxas.get(chave);
    const maisNova = !atual || data > atual.data;
    const mesmaEntrega = atual?.adsh === adsh;
    if (maisNova || (mesmaEntrega && liquida && !atual.liquida)) {
      taxas.set(chave, { taxa, data, adsh, liquida });
    }
  }
  return taxas;
}

export function chaveDoCik(cik: number) {
  return `CIK${cik}`;
}

/** Patrimônio mais recente por série. Fundos sem série, como o SPY, ficam pelo CIK. */
export function lerPatrimoniosNport({
  submissoes,
  fundos,
  registrantes,
}: {
  submissoes: string;
  fundos: string;
  registrantes: string;
}): Map<string, PatrimonioSec> {
  const envios = tabela(submissoes);
  const datas = new Map(
    envios.linhas.map((linha) => {
      const campos = linha.split("\t");
      return [
        campos[envios.coluna("ACCESSION_NUMBER")],
        isoDeDataNport(campos[envios.coluna("REPORT_DATE")] ?? ""),
      ] as const;
    }),
  );
  const cadastro = tabela(registrantes);
  const ciks = new Map(
    cadastro.linhas.map((linha) => {
      const campos = linha.split("\t");
      return [campos[cadastro.coluna("ACCESSION_NUMBER")], Number(campos[cadastro.coluna("CIK")])] as const;
    }),
  );

  const dados = tabela(fundos);
  const colunaAdsh = dados.coluna("ACCESSION_NUMBER");
  const colunaSerie = dados.coluna("SERIES_ID");
  const colunaPatrimonio = dados.coluna("NET_ASSETS");
  const patrimonios = new Map<string, PatrimonioSec>();
  for (const linha of dados.linhas) {
    const campos = linha.split("\t");
    const adsh = campos[colunaAdsh];
    const data = datas.get(adsh);
    const patrimonio = Number(campos[colunaPatrimonio]);
    if (!data || !(patrimonio > 0)) continue;
    const serie = campos[colunaSerie];
    const chave = serie?.startsWith("S") ? serie : chaveDoCik(ciks.get(adsh) ?? 0);
    const atual = patrimonios.get(chave);
    if (!atual || data >= atual.data) patrimonios.set(chave, { patrimonio, data });
  }
  return patrimonios;
}

function fatoMaisRecente(fatos: FatosSec, contas: readonly string[], unidade: string) {
  let achado: FatoSec | null = null;
  for (const conta of contas) {
    const lista = fatos["us-gaap"]?.[conta]?.units?.[unidade] ?? [];
    for (const fato of lista) {
      if (!fato.form?.startsWith("10-")) continue;
      // Na mesma data, vale a conta que vem antes na lista.
      if (!achado || fato.end > achado.end) achado = fato;
    }
  }
  return achado;
}

/** Fundos de metais e criptoativos entregam balanços, como empresas, e não prospectos de fundo. */
export function lerFatosDeTrust(fatos: FatosSec) {
  const taxa = fatoMaisRecente(fatos, CONTAS_DE_TAXA, "pure");
  const patrimonio = fatoMaisRecente(fatos, CONTAS_DE_PATRIMONIO, "USD");
  if (!taxa || !patrimonio || !(patrimonio.val > 0)) return null;
  const percentual = Math.round(taxa.val * 1e6) / 1e4;
  if (!(percentual > 0) || percentual > TAXA_MAXIMA) return null;
  return {
    taxa: percentual,
    dataTaxa: taxa.end,
    adsh: taxa.accn ?? "",
    patrimonio: patrimonio.val,
    dataPatrimonio: patrimonio.end,
  };
}

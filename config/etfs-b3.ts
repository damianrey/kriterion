import type { EtfCadastrado, IdCategoriaEtf } from "../lib/etfs/types";

/** Data da última conferência das taxas abaixo. Atualize junto com a tabela. */
export const TAXAS_CONFERIDAS_EM = "2026-11-01";

export const CATEGORIAS_ETF: ReadonlyArray<{ id: IdCategoriaEtf; rotulo: string }> = [
  { id: "ibovespa", rotulo: "Ibovespa" },
  { id: "small-caps", rotulo: "Small caps" },
  { id: "brasil-amplo", rotulo: "Brasil amplo" },
  { id: "setores-dividendos", rotulo: "Setores e dividendos" },
  { id: "sp500", rotulo: "S&P 500" },
  { id: "tecnologia-eua", rotulo: "Tecnologia nos EUA" },
  { id: "global", rotulo: "Ações globais" },
  { id: "ouro-dolar", rotulo: "Ouro e dólar" },
  { id: "cripto", rotulo: "Criptoativos" },
];

const AGREGADOR = (ticker: string) => `https://www.etfsbrasil.com.br/comparador/${ticker.toLowerCase()}`;

function agregador(t: string, cnpj: string, nome: string, categoria: IdCategoriaEtf, taxa: number): EtfCadastrado {
  return { t, cnpj, nome, categoria, taxa, fonteTaxa: "agregador", urlTaxa: AGREGADOR(t) };
}

function gestora(
  t: string,
  cnpj: string,
  nome: string,
  categoria: IdCategoriaEtf,
  taxa: number,
  urlTaxa: string,
): EtfCadastrado {
  return { t, cnpj, nome, categoria, taxa, fonteTaxa: "gestora", urlTaxa };
}

const INVESTO = (ticker: string) => `https://www.investoetf.com/etf/${ticker}/`;
const XP = (ticker: string) => `https://www.xpasset.com.br/fundos/${ticker}/`;
/** A página inicial traz a taxa total de todos os ETFs da gestora. */
const ITNOW = "https://www.itnow.com.br/";

/**
 * ETFs líquidos de renda variável. Fora ficam os de renda fixa, sem cotação no arquivo aberto
 * da B3. A taxa é a total: em fundos de fundos, soma a do fundo investido quando a gestora a
 * informa (WRLD11: 0,30 + 0,06; CHIP11: 0,30 + 0,35). Nos fundos da Trend que compram um ETF
 * americano, a XP mostra só os 0,30 do próprio fundo, então a taxa soma a do ETF comprado, na
 * base da SEC (NASD11: QQQ 0,18; UTEC11: VGT 0,09; ACWI11: ACWI 0,32; GOLD11: IAU 0,25).
 * BOVX11 cobra em cascata, 0% até R$ 1 bilhão e 0,10% acima disso: 0,03 é a média com o
 * patrimônio de R$ 1,35 bilhão.
 */
export const ETFS_B3: readonly EtfCadastrado[] = [
  gestora("BOVA11", "10406511000161", "iShares Ibovespa", "ibovespa", 0.1, "https://www.blackrock.com/br/products/251816/ishares-ibovespa-fundo-de-ndice-fund"),
  gestora("BOVV11", "21407758000119", "It Now Ibovespa", "ibovespa", 0.1, "https://assetfront.arquivosparceiros.cloud.itau.com.br/FND/ITAUIBOV62154_It_Now_Ibovespa_FI%20(1).pdf"),
  gestora("BOVX11", "40155573000109", "Trend Ibovespa", "ibovespa", 0.03, XP("bovx11")),
  gestora("BOVB11", "32203211000118", "Bradesco Ibovespa", "ibovespa", 0.2, "https://bradescoasset.com.br/en/funds/etfs-b-index/bovb11/"),
  gestora("BBOV11", "34606480000150", "BB ETF Ibovespa", "ibovespa", 0.02, "https://www.bb.com.br/bbetfibovespa"),
  agregador("IBOB11", "42427783000134", "BTG Pactual Ibovespa", "ibovespa", 0.03),
  gestora("SMAL11", "10406600000108", "iShares Small Cap", "small-caps", 0.5, "https://www.blackrock.com/br/products/251752/ishares-bmfbovespa-small-cap-fundo-de-ndice-fund"),
  gestora("SMAC11", "34803814000186", "It Now Small Caps", "small-caps", 0.5, ITNOW),
  gestora("PIBB11", "06323688000127", "It Now IBrX-50", "brasil-amplo", 0.059, ITNOW),
  gestora("BRAX11", "11455378000104", "iShares IBrX-100", "brasil-amplo", 0.2, "https://www.blackrock.com/br/products/251817/ishares-ibrxndice-brasil-ibrx100-fundo-de-ndice-fund"),
  gestora("DIVO11", "13416245000146", "It Now Dividendos", "setores-dividendos", 0.5, ITNOW),
  gestora("FIND11", "11961094000181", "It Now Financeiro", "setores-dividendos", 0.5, ITNOW),
  gestora("MATB11", "13416228000109", "It Now Materiais Básicos", "setores-dividendos", 0.5, ITNOW),
  gestora("UTLL11", "62494142000100", "Investo Utilidade Pública", "setores-dividendos", 0.5, INVESTO("utll11")),
  gestora("UTLI11", "67981992000156", "It Now Utilidade Pública", "setores-dividendos", 0.5, ITNOW),
  gestora("IVVB11", "19909560000191", "iShares S&P 500", "sp500", 0.23, "https://www.blackrock.com/br/products/251902/ishares-sp-500-fi-em-cotas-de-fundo-de-ndice-inv-no-exterior-fund"),
  gestora("SPXI11", "17036289000100", "It Now S&P 500", "sp500", 0.245, ITNOW),
  gestora("SPXR11", "58022660000153", "It Now S&P 500 em reais", "sp500", 0.25, ITNOW),
  gestora("SPXU11", "42101885000165", "Trend S&P 500 em dólar", "sp500", 0.16, XP("spxu11")),
  gestora("NASD11", "35578672000163", "Trend Nasdaq-100", "tecnologia-eua", 0.48, XP("nasd11")),
  gestora("TECK11", "38354844000103", "It Now NYSE FANG+", "tecnologia-eua", 0.25, ITNOW),
  gestora("UTEC11", "40952802000116", "Trend Tecnologia EUA", "tecnologia-eua", 0.39, XP("utec11")),
  gestora("CHIP11", "42280376000147", "Investo Semicondutores", "tecnologia-eua", 0.65, INVESTO("chip11")),
  gestora("WRLD11", "42280262000105", "Investo Global", "global", 0.36, INVESTO("wrld11")),
  gestora("ACWI11", "38542889000101", "Trend Ações Globais", "global", 0.62, XP("acwi11")),
  gestora("GOLD11", "37985763000149", "Trend Ouro", "ouro-dolar", 0.55, XP("gold11")),
  gestora("DOLA11", "55620015000144", "BB ETF Dólar", "ouro-dolar", 0.4, "https://www.bbasset.com.br/fundos-listados/dola11/"),
  gestora("HASH11", "38314708000190", "Hashdex Cripto", "cripto", 1.3, "https://hashdex.com/pt-BR/products/hash11"),
  agregador("BITH11", "41256573000168", "Hashdex Bitcoin", "cripto", 0.7),
  gestora("ETHE11", "41907631000176", "Hashdex Ethereum", "cripto", 0.7, "https://hashdex.com/pt-BR/products/ethe11"),
  gestora("QBTC11", "39979022000180", "QR Bitcoin", "cripto", 0.7, "https://qrasset.com.br/qbtc11/"),
];

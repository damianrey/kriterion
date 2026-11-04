import type { IdCategoriaEtf } from "../lib/etfs/types";

/** Data da última conferência das taxas digitadas abaixo, as de SPY e DIA. */
export const TAXAS_EUA_CONFERIDAS_EM = "2026-10-31";

export const CATEGORIAS_ETF_EUA: ReadonlyArray<{ id: IdCategoriaEtf; rotulo: string }> = [
  { id: "eua-sp500", rotulo: "S&P 500" },
  { id: "eua-amplo", rotulo: "Bolsa americana ampla" },
  { id: "eua-crescimento", rotulo: "Crescimento e Nasdaq" },
  { id: "eua-valor-dividendos", rotulo: "Valor e dividendos" },
  { id: "eua-menores", rotulo: "Empresas médias e pequenas" },
  { id: "eua-tecnologia", rotulo: "Tecnologia" },
  { id: "eua-setores", rotulo: "Outros setores" },
  { id: "eua-mundo", rotulo: "Mundo e fora dos EUA" },
  { id: "eua-desenvolvidos", rotulo: "Países desenvolvidos" },
  { id: "eua-emergentes", rotulo: "Países emergentes" },
  { id: "eua-tesouro", rotulo: "Tesouro americano" },
  { id: "eua-credito", rotulo: "Crédito privado" },
  { id: "eua-agregado", rotulo: "Renda fixa ampla" },
  { id: "eua-metais", rotulo: "Ouro e prata" },
  { id: "eua-cripto", rotulo: "Criptoativos" },
];

interface BaseEtfEua {
  t: string;
  nome: string;
  categoria: IdCategoriaEtf;
}

/**
 * Como cada ETF chega à SEC define de onde saem taxa e patrimônio.
 * "fundo": prospecto e N-PORT. "uit": N-PORT, com a taxa digitada do prospecto, sem dado
 * estruturado. "trust": balanços dos fundos de metais e criptoativos.
 */
export type EtfEuaCadastrado = BaseEtfEua &
  (
    | { tipo: "fundo" }
    | { tipo: "uit"; cik: number; taxa: number; urlTaxa: string; dataTaxa: string }
    | { tipo: "trust"; cik: number }
  );

function fundo(t: string, nome: string, categoria: IdCategoriaEtf): EtfEuaCadastrado {
  return { tipo: "fundo", t, nome, categoria };
}

function trust(t: string, nome: string, categoria: IdCategoriaEtf, cik: number): EtfEuaCadastrado {
  return { tipo: "trust", t, nome, categoria, cik };
}

/** ETFs grandes, sem alavancagem. A lista é escolhida à mão porque a SEC não marca o que é ETF. */
export const ETFS_EUA: readonly EtfEuaCadastrado[] = [
  fundo("VOO", "Vanguard S&P 500 ETF", "eua-sp500"),
  fundo("IVV", "iShares Core S&P 500 ETF", "eua-sp500"),
  fundo("SPYM", "State Street SPDR Portfolio S&P 500 ETF", "eua-sp500"),
  {
    tipo: "uit",
    t: "SPY",
    nome: "SPDR S&P 500 ETF Trust",
    categoria: "eua-sp500",
    cik: 884394,
    // Inclui desconto voluntário do administrador, previsto até 01/02/2027.
    taxa: 0.0945,
    urlTaxa: "https://www.sec.gov/Archives/edgar/data/884394/000119312526022316/d77353d485bpos.htm",
    dataTaxa: "2026-01-26",
  },
  fundo("VTI", "Vanguard Total Stock Market ETF", "eua-amplo"),
  fundo("ITOT", "iShares Core S&P Total U.S. Stock Market ETF", "eua-amplo"),
  fundo("SCHB", "Schwab U.S. Broad Market ETF", "eua-amplo"),
  {
    tipo: "uit",
    t: "DIA",
    nome: "SPDR Dow Jones Industrial Average ETF Trust",
    categoria: "eua-amplo",
    cik: 1041130,
    taxa: 0.16,
    urlTaxa: "https://www.sec.gov/Archives/edgar/data/1041130/000119312526067237/d35140d485bpos.htm",
    dataTaxa: "2026-02-24",
  },
  fundo("QQQ", "Invesco QQQ Trust", "eua-crescimento"),
  fundo("QQQM", "Invesco NASDAQ 100 ETF", "eua-crescimento"),
  fundo("VUG", "Vanguard Growth ETF", "eua-crescimento"),
  fundo("SCHG", "Schwab U.S. Large-Cap Growth ETF", "eua-crescimento"),
  fundo("VTV", "Vanguard Value ETF", "eua-valor-dividendos"),
  fundo("SCHD", "Schwab U.S. Dividend Equity ETF", "eua-valor-dividendos"),
  fundo("VYM", "Vanguard High Dividend Yield ETF", "eua-valor-dividendos"),
  fundo("IWM", "iShares Russell 2000 ETF", "eua-menores"),
  fundo("IJR", "iShares Core S&P Small-Cap ETF", "eua-menores"),
  fundo("VB", "Vanguard Small-Cap ETF", "eua-menores"),
  fundo("SCHA", "Schwab U.S. Small-Cap ETF", "eua-menores"),
  fundo("IJH", "iShares Core S&P Mid-Cap ETF", "eua-menores"),
  fundo("VO", "Vanguard Mid-Cap ETF", "eua-menores"),
  fundo("VGT", "Vanguard Information Technology ETF", "eua-tecnologia"),
  fundo("XLK", "Technology Select Sector SPDR Fund", "eua-tecnologia"),
  fundo("SMH", "VanEck Semiconductor ETF", "eua-tecnologia"),
  fundo("SOXX", "iShares Semiconductor ETF", "eua-tecnologia"),
  fundo("XLF", "Financial Select Sector SPDR Fund", "eua-setores"),
  fundo("XLE", "Energy Select Sector SPDR Fund", "eua-setores"),
  fundo("XLV", "Health Care Select Sector SPDR Fund", "eua-setores"),
  fundo("VNQ", "Vanguard Real Estate ETF", "eua-setores"),
  fundo("VT", "Vanguard Total World Stock ETF", "eua-mundo"),
  fundo("ACWI", "iShares MSCI ACWI ETF", "eua-mundo"),
  fundo("VXUS", "Vanguard Total International Stock ETF", "eua-mundo"),
  fundo("VEA", "Vanguard FTSE Developed Markets ETF", "eua-desenvolvidos"),
  fundo("IEFA", "iShares Core MSCI EAFE ETF", "eua-desenvolvidos"),
  fundo("VWO", "Vanguard FTSE Emerging Markets ETF", "eua-emergentes"),
  fundo("IEMG", "iShares Core MSCI Emerging Markets ETF", "eua-emergentes"),
  fundo("SGOV", "iShares 0-3 Month Treasury Bond ETF", "eua-tesouro"),
  fundo("BIL", "SPDR Bloomberg 1-3 Month T-Bill ETF", "eua-tesouro"),
  fundo("SHY", "iShares 1-3 Year Treasury Bond ETF", "eua-tesouro"),
  fundo("IEF", "iShares 7-10 Year Treasury Bond ETF", "eua-tesouro"),
  fundo("TLT", "iShares 20+ Year Treasury Bond ETF", "eua-tesouro"),
  fundo("TIP", "iShares TIPS Bond ETF", "eua-tesouro"),
  fundo("LQD", "iShares iBoxx Investment Grade Corporate Bond ETF", "eua-credito"),
  fundo("VCIT", "Vanguard Intermediate-Term Corporate Bond ETF", "eua-credito"),
  fundo("VCSH", "Vanguard Short-Term Corporate Bond ETF", "eua-credito"),
  fundo("HYG", "iShares iBoxx High Yield Corporate Bond ETF", "eua-credito"),
  fundo("BND", "Vanguard Total Bond Market ETF", "eua-agregado"),
  fundo("AGG", "iShares Core U.S. Aggregate Bond ETF", "eua-agregado"),
  fundo("BNDX", "Vanguard Total International Bond ETF", "eua-agregado"),
  trust("GLD", "SPDR Gold Trust", "eua-metais", 1222333),
  trust("IAU", "iShares Gold Trust", "eua-metais", 1278680),
  trust("SLV", "iShares Silver Trust", "eua-metais", 1330568),
  trust("IBIT", "iShares Bitcoin Trust ETF", "eua-cripto", 1980994),
  trust("FBTC", "Fidelity Wise Origin Bitcoin Fund", "eua-cripto", 1852317),
  trust("ETHA", "iShares Ethereum Trust ETF", "eua-cripto", 2000638),
];

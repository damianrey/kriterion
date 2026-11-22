// Gera data/etfs-eua.json só com dados públicos da SEC e do Banco Central. Sem token.
// Uso: npm run dados:etfs-eua. Baixa cerca de 900 MB. A SEC pede um contato: defina SEC_USER_AGENT="nome email".
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync } from "fflate";
import { ETFS_EUA_PADRAO } from "../config/etfs-padrao.ts";
import { ETFS_EUA, TAXAS_EUA_CONFERIDAS_EM } from "../config/etfs-eua.ts";
import { lerFalhasDeEntrega, problemaNaDataDosPrecos } from "../lib/acoes-eua/processar-sec.ts";
import { problemaNaBaseEtfs } from "../lib/etfs/processar-b3.ts";
import {
  chaveDoCik,
  lerFatosDeTrust,
  lerFundosSec,
  lerPatrimoniosNport,
  lerTaxasDeProspectos,
  urlDoDocumentoSec,
} from "../lib/etfs/processar-sec.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const SEC = "https://www.sec.gov";
const DADOS_SEC = "https://data.sec.gov";
const PAGINA_PROSPECTOS = `${SEC}/data-research/sec-markets-data/mutual-fund-prospectus-riskreturn-summary-data-sets`;
const PAGINA_NPORT = `${SEC}/data-research/sec-markets-data/form-n-port-data-sets`;
const PAGINA_PRECOS = `${SEC}/data-research/sec-markets-data/fails-deliver-data`;
const PTAX = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.1/dados/ultimos/1?formato=json";
// No GitHub Actions o contato é obrigatório: sem ele, a SEC pode bloquear as consultas.
if (process.env.CI && !process.env.SEC_USER_AGENT) {
  console.error('Defina o segredo SEC_USER_AGENT no GitHub, no formato "Nome contato@exemplo.com".');
  process.exit(1);
}
const CABECALHOS = { "User-Agent": process.env.SEC_USER_AGENT || "kriterion" };
/** Limite oficial de 10 por segundo, com folga. */
const INTERVALO_MS = 125;
/** Cada fundo renova o prospecto uma vez por ano: cinco trimestres cobrem todos, com folga. */
const TRIMESTRES_DE_PROSPECTOS = 5;
const ARQUIVOS_DE_PRECO = 3;

const hoje = new Date().toISOString().slice(0, 10);
const dormir = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

async function baixar(url) {
  for (let tentativa = 0; ; tentativa++) {
    await dormir(INTERVALO_MS);
    const resposta = await fetch(url, { headers: CABECALHOS, signal: AbortSignal.timeout(300_000) });
    if (resposta.ok) return resposta;
    if (resposta.status === 404 || tentativa === 2) throw new Error(`${resposta.status} em ${url}`);
    await dormir(5_000);
  }
}

const baixarJson = async (url) => (await baixar(url)).json();

/** Só extrai os arquivos pedidos: o N-PORT tem mais de 1 GB descompactado. */
async function baixarZip(url, nomes) {
  const zip = new Uint8Array(await (await baixar(url)).arrayBuffer());
  return unzipSync(zip, { filter: ({ name }) => !nomes || nomes.includes(name) });
}

const texto = (bytes) => Buffer.from(bytes).toString("latin1");

/** Os links aparecem do mais novo ao mais antigo. */
async function linksDaPagina(pagina, padrao, quantidade) {
  const html = await (await baixar(pagina)).text();
  const links = [...new Set(html.match(padrao) ?? [])];
  if (links.length === 0) throw new Error(`A página da SEC mudou: nada encontrado em ${pagina}.`);
  return links.slice(0, quantidade);
}

async function taxasDosProspectos() {
  const taxas = new Map();
  const links = await linksDaPagina(PAGINA_PROSPECTOS, /\/files\/[^"]*_rr1\.zip/g, TRIMESTRES_DE_PROSPECTOS);
  for (const link of links.reverse()) {
    console.log("Baixando", link.split("/").at(-1));
    const arquivos = await baixarZip(`${SEC}${link}`, ["num.tsv", "sub.tsv"]);
    lerTaxasDeProspectos(texto(arquivos["num.tsv"]), texto(arquivos["sub.tsv"]), taxas);
  }
  return taxas;
}

async function patrimoniosDoNport() {
  const [link] = await linksDaPagina(PAGINA_NPORT, /\/files\/[^"]*_nport\.zip/g, 1);
  console.log("Baixando", link.split("/").at(-1));
  const arquivos = await baixarZip(`${SEC}${link}`, [
    "SUBMISSION.tsv",
    "FUND_REPORTED_INFO.tsv",
    "REGISTRANT.tsv",
  ]);
  return lerPatrimoniosNport({
    submissoes: texto(arquivos["SUBMISSION.tsv"]),
    fundos: texto(arquivos["FUND_REPORTED_INFO.tsv"]),
    registrantes: texto(arquivos["REGISTRANT.tsv"]),
  });
}

async function precosMaisRecentes() {
  const precos = new Map();
  for (const link of await linksDaPagina(PAGINA_PRECOS, /\/files\/[^"]*cnsfails\d+[ab]\.zip/g, ARQUIVOS_DE_PRECO)) {
    for (const bytes of Object.values(await baixarZip(`${SEC}${link}`))) {
      lerFalhasDeEntrega(texto(bytes), precos);
    }
  }
  return precos;
}

const precos = await precosMaisRecentes();
const { data: fundosSec } = await baixarJson(`${SEC}/files/company_tickers_mf.json`);
const { fundos, classesPorSerie } = lerFundosSec(fundosSec);
const taxas = await taxasDosProspectos();
const patrimonios = await patrimoniosDoNport();

/** SPY e DIA têm a taxa digitada: um prospecto novo pede revisão de config/etfs-eua.ts. */
async function avisarSeHouverProspectoNovo({ t, cik, dataTaxa }) {
  const codigo = String(cik).padStart(10, "0");
  const { filings } = await baixarJson(`${DADOS_SEC}/submissions/CIK${codigo}.json`);
  const { form, filingDate } = filings.recent;
  const data = filingDate[form.indexOf("485BPOS")];
  if (data > dataTaxa) {
    console.log(`::warning::${t} tem prospecto de ${data}: revise a taxa em config/etfs-eua.ts.`);
  }
}

async function fundamentosDe(etf) {
  if (etf.tipo === "trust") {
    const codigo = String(etf.cik).padStart(10, "0");
    const { facts } = await baixarJson(`${DADOS_SEC}/api/xbrl/companyfacts/CIK${codigo}.json`);
    const fatos = lerFatosDeTrust(facts);
    return fatos && {
      taxa: fatos.taxa,
      urlTaxa: urlDoDocumentoSec(etf.cik, fatos.adsh),
      dataTaxa: fatos.dataTaxa,
      patrimonio: fatos.patrimonio,
      dataPatrimonio: fatos.dataPatrimonio,
    };
  }
  if (etf.tipo === "uit") {
    await avisarSeHouverProspectoNovo(etf);
    const patrimonio = patrimonios.get(chaveDoCik(etf.cik));
    return patrimonio && {
      taxa: etf.taxa,
      urlTaxa: etf.urlTaxa,
      dataTaxa: etf.dataTaxa,
      patrimonio: patrimonio.patrimonio,
      dataPatrimonio: patrimonio.data,
    };
  }
  const fundo = fundos.get(etf.t);
  const taxa = fundo && (taxas.get(fundo.classe) ?? taxas.get(fundo.serie));
  const patrimonio = fundo && patrimonios.get(fundo.serie);
  return taxa && patrimonio && {
    taxa: taxa.taxa,
    urlTaxa: urlDoDocumentoSec(fundo.cik, taxa.adsh),
    dataTaxa: taxa.data,
    patrimonio: patrimonio.patrimonio,
    dataPatrimonio: patrimonio.data,
    todasAsClasses: classesPorSerie.get(fundo.serie) > 1,
  };
}

const etfs = [];
const descartados = [];
for (const etf of ETFS_EUA) {
  const preco = precos.get(etf.t);
  const fundamentos = preco ? await fundamentosDe(etf) : null;
  if (!fundamentos) {
    descartados.push(etf.t);
    continue;
  }
  etfs.push({
    t: etf.t,
    nome: etf.nome,
    categoria: etf.categoria,
    fonteTaxa: "sec",
    preco: preco.preco,
    dataPreco: preco.data,
    volume: 0,
    ...fundamentos,
  });
}

const dataCotacao = etfs.reduce((maior, { dataPreco }) => (dataPreco > maior ? dataPreco : maior), "");
const destino = join(RAIZ, "data", "etfs-eua.json");
const anterior = existsSync(destino) ? JSON.parse(readFileSync(destino, "utf8")) : null;
const problema =
  problemaNaBaseEtfs(
    etfs.map(({ t }) => t),
    ETFS_EUA_PADRAO.map(({ ticker }) => ticker),
    anterior?.etfs.length ?? 0,
  ) ?? problemaNaDataDosPrecos(dataCotacao, new Date());
if (problema) throw new Error(`Base recusada, a anterior foi mantida: ${problema}.`);
if (anterior?.dataCotacao === dataCotacao && JSON.stringify(anterior.etfs) === JSON.stringify(etfs)) {
  console.log("Nada mudou desde a última atualização.");
  process.exit(0);
}

const [{ data: dataPtax, valor }] = await (await fetch(PTAX)).json();
const [dia, mes, ano] = dataPtax.split("/");
mkdirSync(dirname(destino), { recursive: true });
writeFileSync(
  destino,
  JSON.stringify({
    geradoEm: hoje,
    dataCotacao,
    taxasConferidasEm: TAXAS_EUA_CONFERIDAS_EM,
    dolar: { valor: Number(valor), data: `${ano}-${mes}-${dia}` },
    etfs,
  }),
);
console.log(`${etfs.length} ETFs em data/etfs-eua.json. Fora da base:`, descartados.join(" ") || "nenhum");

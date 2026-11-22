// Gera data/acoes-eua.json só com dados públicos da SEC e do Banco Central. Sem token.
// Uso: npm run dados:acoes-eua. A SEC pede um contato: defina SEC_USER_AGENT="nome email".
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync } from "fflate";
import { ACOES_EUA_PADRAO } from "../config/acoes-eua-padrao.ts";
import { rotuloDoSic } from "../config/setores-acoes-eua.ts";
import {
  calcularFundamentosSec,
  lerFalhasDeEntrega,
  mesclarFatos,
  problemaNaDataDosPrecos,
  saiDaBase,
  simboloNasFalhas,
  valorDeMercadoPlausivel,
} from "../lib/acoes-eua/processar-sec.ts";
import { problemaNaBase } from "../lib/acoes/processar-cvm.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const SEC = "https://www.sec.gov";
const DADOS_SEC = "https://data.sec.gov";
const PTAX = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.1/dados/ultimos/1?formato=json";
// No GitHub Actions o contato é obrigatório: sem ele, a SEC pode bloquear as consultas.
if (process.env.CI && !process.env.SEC_USER_AGENT) {
  console.error('Defina o segredo SEC_USER_AGENT no GitHub, no formato "Nome contato@exemplo.com".');
  process.exit(1);
}
const CABECALHOS = { "User-Agent": process.env.SEC_USER_AGENT || "kriterion" };
/** Limite oficial de 10 por segundo, com folga. */
const INTERVALO_MS = 125;
const ARQUIVOS_DE_PRECO = 2;
/** Preço bem mais velho que o restante da base não entra. */
const DEFASAGEM_PRECO_DIAS = 10;
const CANDIDATAS = 800;
const TAMANHO_DA_BASE = 500;
const TRIMESTRES_DE_FLOAT = 8;
/** Empresas reorganizadas sob novo registro: os anos fechados ficam no registro antigo. */
const ANTECESSORAS = new Map([[2115436, 34088]]); // ExxonMobil

const hoje = new Date().toISOString().slice(0, 10);
const dormir = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

async function baixar(url) {
  for (let tentativa = 0; ; tentativa++) {
    await dormir(INTERVALO_MS);
    const resposta = await fetch(url, { headers: CABECALHOS, signal: AbortSignal.timeout(60_000) });
    if (resposta.ok) return resposta;
    if (resposta.status === 404 || tentativa === 2) throw new Error(`${resposta.status} em ${url}`);
    await dormir(5_000);
  }
}

const baixarJson = async (url) => (await baixar(url)).json();

async function precosMaisRecentes() {
  const pagina = await (await baixar(`${SEC}/data-research/sec-markets-data/fails-deliver-data`)).text();
  const links = [...new Set(pagina.match(/\/files\/[^"]*cnsfails\d+[ab]\.zip/g) ?? [])];
  if (links.length === 0) throw new Error("A página de preços da SEC mudou: nenhum arquivo encontrado.");
  const precos = new Map();
  for (const link of links.slice(0, ARQUIVOS_DE_PRECO)) {
    const zip = new Uint8Array(await (await baixar(`${SEC}${link}`)).arrayBuffer());
    for (const bytes of Object.values(unzipSync(zip))) {
      lerFalhasDeEntrega(Buffer.from(bytes).toString("latin1"), precos);
    }
  }
  return precos;
}

/** Do mais antigo ao mais novo. O free float é informado no trimestre central do ano fiscal. */
function trimestresRecentes() {
  const atual = new Date();
  const trimestre = atual.getFullYear() * 4 + Math.floor(atual.getMonth() / 3);
  return Array.from({ length: TRIMESTRES_DE_FLOAT }, (_, i) => {
    const anterior = trimestre - TRIMESTRES_DE_FLOAT + i;
    return `CY${Math.floor(anterior / 4)}Q${(anterior % 4) + 1}I`;
  });
}

/** O free float é a forma mais barata de achar as maiores: vem de uma chamada só por trimestre. */
async function freeFloatPorEmpresa() {
  const floats = new Map();
  for (const periodo of trimestresRecentes()) {
    try {
      const { data } = await baixarJson(
        `${DADOS_SEC}/api/xbrl/frames/dei/EntityPublicFloat/USD/${periodo}.json`,
      );
      for (const { cik, val } of data) floats.set(cik, val);
    } catch (erro) {
      if (!erro.message.startsWith("404")) throw erro;
    }
  }
  if (floats.size === 0) throw new Error("Free float indisponível na SEC.");
  for (const [nova, antiga] of ANTECESSORAS) {
    if (floats.has(antiga)) floats.set(nova, floats.get(antiga));
  }
  return floats;
}

/** A SEC lista cada empresa com todos os códigos: ações comuns costumam vir antes de preferenciais. */
async function tickersPorEmpresa() {
  const { fields, data } = await baixarJson(`${SEC}/files/company_tickers_exchange.json`);
  const coluna = (nome) => fields.indexOf(nome);
  const empresas = new Map();
  for (const linha of data) {
    if (!["Nasdaq", "NYSE"].includes(linha[coluna("exchange")])) continue;
    const cik = linha[coluna("cik")];
    const empresa = empresas.get(cik) ?? { nome: linha[coluna("name")], tickers: [] };
    empresa.tickers.push(linha[coluna("ticker")]);
    empresas.set(cik, empresa);
  }
  return empresas;
}

function diasEntre(inicio, fim) {
  return Math.round((Date.parse(fim) - Date.parse(inicio)) / 86_400_000);
}

console.log("Baixando preços da SEC...");
const precos = await precosMaisRecentes();
const dataMaisRecente = [...precos.values()].reduce((maior, { data }) => (data > maior ? data : maior), "");
console.log("Baixando lista de empresas e free float...");
const [floats, empresas] = await Promise.all([freeFloatPorEmpresa(), tickersPorEmpresa()]);

const precoDe = (ticker) => {
  const achado = precos.get(simboloNasFalhas(ticker));
  return achado && diasEntre(achado.data, dataMaisRecente) <= DEFASAGEM_PRECO_DIAS ? achado : null;
};

const candidatas = [...empresas]
  .filter(([cik, { tickers }]) => floats.has(cik) && tickers.some(precoDe))
  .sort(([a], [b]) => floats.get(b) - floats.get(a))
  .slice(0, CANDIDATAS);

console.log(`Baixando balanços de ${candidatas.length} empresas...`);
const acoes = [];
const descartes = { foraDaBase: 0, semFundamentos: 0, valorDeMercado: 0 };
const descartadas = [];
for (const [cik, empresa] of candidatas) {
  const codigo = String(cik).padStart(10, "0");
  const { sic } = await baixarJson(`${DADOS_SEC}/submissions/CIK${codigo}.json`);
  if (saiDaBase(Number(sic))) {
    descartes.foraDaBase++;
    continue;
  }
  const fatosDe = async (id) =>
    (await baixarJson(`${DADOS_SEC}/api/xbrl/companyfacts/CIK${String(id).padStart(10, "0")}.json`)).facts;
  const facts = await fatosDe(cik);
  const antecessora = ANTECESSORAS.get(cik);
  const fundamentos = calcularFundamentosSec(
    antecessora ? mesclarFatos(await fatosDe(antecessora), facts) : facts,
    Number(sic),
    hoje,
  );
  if (!fundamentos) {
    descartes.semFundamentos++;
    descartadas.push(empresa.tickers[0]);
    continue;
  }
  const ticker = empresa.tickers.find((candidato) => {
    const achado = precoDe(candidato);
    return (
      achado && valorDeMercadoPlausivel(achado.preco * fundamentos.acoes, floats.get(cik))
    );
  });
  if (!ticker) {
    descartes.valorDeMercado++;
    descartadas.push(empresa.tickers[0]);
    continue;
  }
  const { preco, data } = precoDe(ticker);
  acoes.push({
    t: ticker,
    nome: empresa.nome,
    setor: rotuloDoSic(Number(sic)),
    preco,
    dataPreco: data,
    volume: 0,
    ...fundamentos,
  });
}

const maiores = acoes
  .sort((a, b) => b.preco * b.acoes - a.preco * a.acoes)
  .slice(0, TAMANHO_DA_BASE)
  .sort((a, b) => a.t.localeCompare(b.t));

const destino = join(RAIZ, "data", "acoes-eua.json");
const anterior = existsSync(destino) ? JSON.parse(readFileSync(destino, "utf8")) : null;
console.log("Maiores descartadas:", descartadas.slice(0, 30).join(" "));
const problema =
  problemaNaBase(
    maiores.map(({ t }) => t),
    anterior?.acoes.length ?? 0,
    ACOES_EUA_PADRAO.map(({ ticker }) => ticker),
  ) ?? problemaNaDataDosPrecos(dataMaisRecente, new Date());
if (problema) throw new Error(`Base recusada, a anterior foi mantida: ${problema}.`);

if (
  anterior?.dataCotacao === dataMaisRecente &&
  JSON.stringify(anterior.acoes) === JSON.stringify(maiores)
) {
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
    dataCotacao: dataMaisRecente,
    dolar: { valor: Number(valor), data: `${ano}-${mes}-${dia}` },
    acoes: maiores,
  }),
);
console.log(`${maiores.length} ações em data/acoes-eua.json. Descartadas:`, descartes);

// Gera data/tesouro.json com taxas e preços do Tesouro Direto e data/tesouro-historico.json com as
// taxas semanais dos últimos anos, do Tesouro Transparente (ODbL).
// Uso: npm run dados:tesouro
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ANOS_DE_HISTORICO,
  lerHistorico,
  lerTitulos,
  problemaNaBaseTesouro,
  titulosAVenda,
} from "../lib/tesouro/processar.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const CKAN = "https://www.tesourotransparente.gov.br/ckan/dataset";
const PRECOS = `${CKAN}/df56aa42-484a-4a59-8184-7676580c81e3/resource/796d2059-14e9-44e3-80c9-2d9e30b405c1/download/precotaxatesourodireto.csv`;
const VENDAS = `${CKAN}/f0468ecc-ae97-4287-89c2-6d8139fb4343/resource/e5f90e3a-8f8d-4895-9c56-4bb2f7877920/download/vendastesourodireto.csv`;

const TENTATIVAS = 4;

async function baixarUmaVez(url) {
  const resposta = await fetch(url, { signal: AbortSignal.timeout(180_000) });
  if (!resposta.ok) throw new Error(`${resposta.status} em ${url}`);
  // Os arquivos do Tesouro Transparente vêm em Latin-1.
  return Buffer.from(await resposta.arrayBuffer()).toString("latin1");
}

/** O site do Tesouro às vezes não aceita a conexão dos servidores do GitHub: tenta de novo com espera. */
async function baixar(url) {
  for (let tentativa = 1; ; tentativa++) {
    try {
      return await baixarUmaVez(url);
    } catch (erro) {
      if (tentativa === TENTATIVAS) throw erro;
      console.log(`Tentativa ${tentativa} falhou (${erro.cause?.code ?? erro.message}); aguardando...`);
      await new Promise((resolver) => setTimeout(resolver, tentativa * 15_000));
    }
  }
}

const [csvPrecos, csvVendas] = await Promise.all([baixar(PRECOS), baixar(VENDAS)]);
const { ultimaVenda, chaves } = titulosAVenda(csvVendas);
const { dataBase, titulos } = lerTitulos(csvPrecos, chaves);

const problema = problemaNaBaseTesouro(titulos);
if (problema) throw new Error(`Base recusada, a anterior foi mantida: ${problema}.`);

const hoje = new Date().toISOString().slice(0, 10);
mkdirSync(join(RAIZ, "data"), { recursive: true });

// O histórico tem arquivo próprio: o site só o busca ao abrir o gráfico.
const destinoHistorico = join(RAIZ, "data", "tesouro-historico.json");
const desde = `${Number(dataBase.slice(0, 4)) - ANOS_DE_HISTORICO}${dataBase.slice(4)}`;
const series = lerHistorico(csvPrecos, new Set(titulos.map(({ id }) => id)), desde);
const historicoAnterior = existsSync(destinoHistorico)
  ? JSON.parse(readFileSync(destinoHistorico, "utf8"))
  : null;
if (JSON.stringify(historicoAnterior?.series) !== JSON.stringify(series)) {
  writeFileSync(destinoHistorico, JSON.stringify({ geradoEm: hoje, series }));
  const semanas = Object.values(series).reduce((total, serie) => total + serie.length, 0);
  console.log(`${semanas} semanas de ${Object.keys(series).length} títulos em data/tesouro-historico.json.`);
}

const destino = join(RAIZ, "data", "tesouro.json");
const anterior = existsSync(destino) ? JSON.parse(readFileSync(destino, "utf8")) : null;
if (anterior?.dataBase === dataBase && JSON.stringify(anterior.titulos) === JSON.stringify(titulos)) {
  console.log("Nada mudou desde a última atualização.");
  process.exit(0);
}

writeFileSync(destino, JSON.stringify({ geradoEm: hoje, dataBase, ultimaVenda, titulos }));
console.log(`${titulos.length} títulos em data/tesouro.json, taxas de ${dataBase}.`);
for (const { nome, taxa, minimo } of titulos) console.log(`  ${nome}: ${taxa}% (mínimo R$ ${minimo})`);

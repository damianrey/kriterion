// Gera data/etfs.json com cotações da B3, patrimônio da CVM e a tabela de config/etfs-b3.ts. Sem token.
// Uso: npm run dados:etfs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync } from "fflate";
import { ETFS_PADRAO } from "../config/etfs-padrao.ts";
import { ETFS_B3, TAXAS_CONFERIDAS_EM } from "../config/etfs-b3.ts";
import { lerCotahist } from "../lib/acoes/processar-cvm.ts";
import { BDI_FUNDOS, lerPatrimonios, problemaNaBaseEtfs } from "../lib/etfs/processar-b3.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const COTAHIST = "https://bvmf.bmfbovespa.com.br/InstDados/SerHist";
const CVM = "https://dados.cvm.gov.br/dados/FI/CAD/DADOS/registro_fundo_classe.zip";
const PREGOES = 5;

const hoje = new Date();

async function baixarZip(url) {
  const resposta = await fetch(url, { signal: AbortSignal.timeout(180_000) });
  if (!resposta.ok) throw new Error(`${resposta.status} em ${url}`);
  return unzipSync(new Uint8Array(await resposta.arrayBuffer()));
}

const texto = (bytes) => Buffer.from(bytes).toString("latin1");

async function ultimosPregoes() {
  const pregoes = [];
  for (let dias = 0; dias < 15 && pregoes.length < PREGOES; dias++) {
    const data = new Date(hoje);
    data.setDate(data.getDate() - dias);
    const dia = String(data.getDate()).padStart(2, "0");
    const mes = String(data.getMonth() + 1).padStart(2, "0");
    try {
      const arquivos = await baixarZip(`${COTAHIST}/COTAHIST_D${dia}${mes}${data.getFullYear()}.ZIP`);
      const cotacoes = lerCotahist(texto(Object.values(arquivos)[0]), BDI_FUNDOS);
      if (cotacoes.size > 0) pregoes.push({ iso: `${data.getFullYear()}-${mes}-${dia}`, cotacoes });
    } catch {
      // Fim de semana ou feriado: não há arquivo para o dia.
    }
  }
  if (pregoes.length === 0) throw new Error("Nenhuma cotação encontrada na B3.");
  return pregoes;
}

console.log("Baixando cotações da B3 e cadastro da CVM...");
const [pregoes, cadastro] = await Promise.all([ultimosPregoes(), baixarZip(CVM)]);
const patrimonios = lerPatrimonios(texto(cadastro["registro_classe.csv"]));

const etfs = [];
const descartados = [];
for (const etf of ETFS_B3) {
  const cotacao = pregoes[0].cotacoes.get(etf.t);
  const patrimonio = patrimonios.get(etf.cnpj);
  if (!cotacao || !patrimonio) {
    descartados.push(etf.t);
    continue;
  }
  const volumes = pregoes.map(({ cotacoes }) => cotacoes.get(etf.t)?.volume ?? 0);
  etfs.push({
    ...etf,
    preco: cotacao.preco,
    volume: Math.round(volumes.reduce((a, b) => a + b, 0) / volumes.length),
    patrimonio: patrimonio.patrimonio,
    dataPatrimonio: patrimonio.data,
  });
}

const destino = join(RAIZ, "data", "etfs.json");
const anterior = existsSync(destino) ? JSON.parse(readFileSync(destino, "utf8")) : null;
const problema = problemaNaBaseEtfs(
  etfs.map(({ t }) => t),
  ETFS_PADRAO.map(({ ticker }) => ticker),
  anterior?.etfs.length ?? 0,
);
if (problema) throw new Error(`Base recusada, a anterior foi mantida: ${problema}.`);

if (
  anterior?.dataCotacao === pregoes[0].iso &&
  JSON.stringify(anterior.etfs) === JSON.stringify(etfs)
) {
  console.log("Nada mudou desde a última atualização.");
  process.exit(0);
}

mkdirSync(dirname(destino), { recursive: true });
writeFileSync(
  destino,
  JSON.stringify({
    geradoEm: hoje.toISOString().slice(0, 10),
    dataCotacao: pregoes[0].iso,
    taxasConferidasEm: TAXAS_CONFERIDAS_EM,
    etfs,
  }),
);
console.log(`${etfs.length} ETFs em data/etfs.json. Fora da base:`, descartados.join(" ") || "nenhum");

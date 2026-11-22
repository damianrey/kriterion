// Gera data/fiis.json com cotações da B3 e informes mensais da CVM. Sem token.
// Uso: npm run dados:fiis
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync } from "fflate";
import { FIIS_PADRAO } from "../config/fiis-padrao.ts";
import { lerCotahist } from "../lib/acoes/processar-cvm.ts";
import {
  BDI_FIIS,
  cnpjPorIsin,
  lerInformesFii,
  problemaNaBaseFiis,
  resumirMeses,
  tipoPelaCarteira,
} from "../lib/fiis/processar-cvm.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const COTAHIST = "https://bvmf.bmfbovespa.com.br/InstDados/SerHist";
const CVM = "https://dados.cvm.gov.br/dados/FII/DOC/INF_MENSAL/DADOS";
const PREGOES = 5;
/** Volume médio mínimo por pregão para entrar na base. */
const LIQUIDEZ_MINIMA = 500_000;
/** Com menos meses de informe, o rendimento de 12 meses fica pouco confiável. */
const MESES_MINIMOS = 6;
/** P/VP fora desta faixa costuma ser erro no informe, como cota informada antes de um desdobramento. */
const PVP_PLAUSIVEL = [0.3, 3];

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
      const cotacoes = lerCotahist(texto(Object.values(arquivos)[0]), BDI_FIIS);
      if (cotacoes.size > 0) pregoes.push({ iso: `${data.getFullYear()}-${mes}-${dia}`, cotacoes });
    } catch {
      // Fim de semana ou feriado: não há arquivo para o dia.
    }
  }
  if (pregoes.length === 0) throw new Error("Nenhuma cotação encontrada na B3.");
  return pregoes;
}

/** O ano atual e o anterior: 12 meses de informe atravessam a virada do ano. */
async function informesMensais() {
  const ano = hoje.getFullYear();
  const arquivos = [];
  for (const atual of [ano - 1, ano]) {
    try {
      const zip = await baixarZip(`${CVM}/inf_mensal_fii_${atual}.zip`);
      const arquivo = (parte) => texto(zip[`inf_mensal_fii_${parte}_${atual}.csv`]);
      arquivos.push({
        geral: arquivo("geral"),
        complemento: arquivo("complemento"),
        ativoPassivo: arquivo("ativo_passivo"),
      });
    } catch (erro) {
      // Em janeiro, o arquivo do ano novo ainda pode não existir.
      if (atual !== ano) throw erro;
    }
  }
  return lerInformesFii(arquivos);
}

console.log("Baixando cotações da B3 e informes da CVM...");
const [pregoes, informes] = await Promise.all([ultimosPregoes(), informesMensais()]);
const fundoDoIsin = cnpjPorIsin(informes.values());

const fiis = [];
const descartes = { semInforme: 0, poucosMeses: 0, dadosInconsistentes: 0 };
const inconsistentes = [];
const semInforme = [];
for (const [ticker, cotacao] of pregoes[0].cotacoes) {
  const volumes = pregoes.map(({ cotacoes }) => cotacoes.get(ticker)?.volume ?? 0);
  const volume = Math.round(volumes.reduce((a, b) => a + b, 0) / volumes.length);
  if (volume < LIQUIDEZ_MINIMA) continue;
  const informe = informes.get(fundoDoIsin(cotacao.isin));
  if (!informe) {
    descartes.semInforme++;
    semInforme.push(ticker);
    continue;
  }
  const resumo = resumirMeses(informe.meses);
  if (!resumo || resumo.mesesRendimento < MESES_MINIMOS) {
    descartes.poucosMeses++;
    continue;
  }
  const pvp = cotacao.preco / resumo.vpCota;
  if (pvp < PVP_PLAUSIVEL[0] || pvp > PVP_PLAUSIVEL[1] || resumo.rendimento12m <= 0) {
    descartes.dadosInconsistentes++;
    inconsistentes.push(ticker);
    continue;
  }
  fiis.push({
    t: ticker,
    cnpj: informe.cnpj,
    nome: informe.nome,
    tipo: tipoPelaCarteira(informe.composicao),
    segmento: informe.segmento,
    composicao: informe.composicao,
    preco: cotacao.preco,
    volume,
    ...resumo,
    publicoQualificado: informe.publicoQualificado,
  });
}
fiis.sort((a, b) => a.t.localeCompare(b.t));

const destino = join(RAIZ, "data", "fiis.json");
const anterior = existsSync(destino) ? JSON.parse(readFileSync(destino, "utf8")) : null;
const problema = problemaNaBaseFiis(
  fiis.map(({ t }) => t),
  FIIS_PADRAO.map(({ ticker }) => ticker),
  anterior?.fiis.length ?? 0,
);
if (problema) throw new Error(`Base recusada, a anterior foi mantida: ${problema}.`);

if (anterior?.dataCotacao === pregoes[0].iso && JSON.stringify(anterior.fiis) === JSON.stringify(fiis)) {
  console.log("Nada mudou desde a última atualização.");
  process.exit(0);
}

mkdirSync(dirname(destino), { recursive: true });
writeFileSync(
  destino,
  JSON.stringify({ geradoEm: hoje.toISOString().slice(0, 10), dataCotacao: pregoes[0].iso, fiis }),
);
console.log(`${fiis.length} FIIs em data/fiis.json. Descartados:`, descartes);
console.log("Sem informe ligado pelo ISIN:", semInforme.join(" ") || "nenhum");
console.log("Com dados inconsistentes:", inconsistentes.join(" ") || "nenhum");

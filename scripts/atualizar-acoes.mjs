// Gera data/acoes.json a partir dos dados públicos da CVM e da B3. Sem token.
// Uso: npm run dados:acoes
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync } from "fflate";
import { ACOES_PADRAO } from "../config/acoes-padrao.ts";
import { acoesEquivalentes, calcularFundamentos,ehSeguradora, lerCotahist, lerCsv, problemaNaBase } from "../lib/acoes/processar-cvm.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const CVM = "https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC";
const COTAHIST = "https://bvmf.bmfbovespa.com.br/InstDados/SerHist";
const PREGOES = 5;

const hoje = new Date();
const ano = hoje.getFullYear();

async function baixar(url) {
  const resposta = await fetch(url, { signal: AbortSignal.timeout(180_000) });
  if (!resposta.ok) throw new Error(`${resposta.status} em ${url}`);
  return new Uint8Array(await resposta.arrayBuffer());
}

/**
 * Descompacta e lê um arquivo por vez: descompactados, os ZIPs da CVM passam de 400 MB,
 * e ter todos em texto ao mesmo tempo estourava a memória do GitHub Actions.
 */
async function baixarZip(url, querArquivo, ler = (texto) => texto) {
  const zip = await baixar(url);
  const nomes = [];
  unzipSync(zip, {
    filter: ({ name }) => {
      if (querArquivo(name)) nomes.push(name);
      return false;
    },
  });
  const saida = {};
  for (const nome of nomes) {
    const bytes = unzipSync(zip, { filter: ({ name }) => name === nome })[nome];
    saida[nome] = ler(Buffer.from(bytes).toString("latin1"), nome);
  }
  return saida;
}

/** Do ano mais recente ao mais antigo. O arquivo do ano novo só aparece ao longo de janeiro. */
async function baixarAnos(montarUrl, anos, querArquivo, ler) {
  const encontrados = [];
  for (const candidato of anos) {
    try {
      encontrados.push(await baixarZip(montarUrl(candidato), querArquivo, ler));
    } catch (erro) {
      if (!erro.message.startsWith("404")) throw erro;
    }
  }
  if (encontrados.length === 0) throw new Error(`Nada encontrado em ${montarUrl(anos[0])}`);
  return encontrados;
}

const arquivoDe = (arquivos, nome) => Object.entries(arquivos).find(([chave]) => nome.test(chave))?.[1];

function agrupar(linhas, chave) {
  const grupos = new Map();
  for (const linha of linhas) {
    const lista = grupos.get(linha[chave]);
    if (lista) lista.push(linha);
    else grupos.set(linha[chave], [linha]);
  }
  return grupos;
}

const RX_DEMONSTRACAO = /_(DRE|BPA|BPP|DFC_MI|DFC_MD|DVA)_(con|ind)_\d{4}\.csv$/;
// Só as colunas que processar-cvm.ts lê.
const COLUNAS_DEMONSTRACAO = [
  "CNPJ_CIA",
  "DT_REFER",
  "VERSAO",
  "DT_INI_EXERC",
  "DT_FIM_EXERC",
  "ORDEM_EXERC",
  "ESCALA_MOEDA",
  "CD_CONTA",
  "DS_CONTA",
  "VL_CONTA",
];

/**
 * Fica só com as empresas que têm ação ON ou PN e com as colunas usadas: inteiros,
 * estes CSVs viram milhões de linhas e passam dos 2 GB de memória do Node.
 */
function leitorCvm(cnpjs) {
  const listada = (linha) => cnpjs.has(linha.CNPJ_CIA);
  return (texto, nome) =>
    RX_DEMONSTRACAO.test(nome)
      ? agrupar(lerCsv(texto, COLUNAS_DEMONSTRACAO, listada), "CNPJ_CIA")
      : lerCsv(texto, undefined, listada);
}

/** Chaveia as demonstrações lidas por tipo e versão: `DRE_con`, `BPA_ind`... */
function porDemonstracao(arquivos) {
  const saida = {};
  for (const [nome, grupos] of Object.entries(arquivos)) {
    const achado = RX_DEMONSTRACAO.exec(nome);
    if (achado) saida[`${achado[1]}_${achado[2]}`] = grupos;
  }
  return saida;
}

function demonstracoesDe(cnpj, dfps, itrs) {
  // Empresa a empresa: na temporada de balanços, parte já publicou o ano e parte não.
  const dfp = dfps.find((d) => d.DRE_con?.has(cnpj) || d.DRE_ind?.has(cnpj)) ?? {};
  // Consolidado quando existe; empresas sem controladas só publicam o individual.
  const sufixo = dfp.DRE_con?.has(cnpj) ? "con" : "ind";
  const de = (fonte, nome) => fonte[`${nome}_${sufixo}`]?.get(cnpj) ?? [];
  const deItrs = (nome) => itrs.flatMap((itr) => de(itr, nome));
  const juntar = (nome) => [...de(dfp, nome), ...deItrs(nome)];
  // Há empresas, como a TIM, com a versão consolidada zerada e valores só na individual.
  const preenchida = (linhas) =>
    linhas.some((l) => l.ORDEM_EXERC === "ÚLTIMO" && Number(l.VL_CONTA) !== 0);
  const outro = sufixo === "con" ? "ind" : "con";
  const fluxo = (s) => [
    ...(dfp[`DFC_MI_${s}`]?.get(cnpj) ?? []),
    ...(dfp[`DFC_MD_${s}`]?.get(cnpj) ?? []),
  ];
  const adicionado = (s) => dfp[`DVA_${s}`]?.get(cnpj) ?? [];
  return {
    dfpDre: de(dfp, "DRE"),
    itrDre: deItrs("DRE"),
    bpa: juntar("BPA"),
    bpp: juntar("BPP"),
    // Cada empresa publica o fluxo de caixa por um dos dois métodos.
    dfc: preenchida(fluxo(sufixo)) ? fluxo(sufixo) : fluxo(outro),
    dva: preenchida(adicionado(sufixo)) ? adicionado(sufixo) : adicionado(outro),
  };
}

async function ultimosPregoes() {
  const pregoes = [];
  for (let dias = 0; dias < 15 && pregoes.length < PREGOES; dias++) {
    const data = new Date(hoje);
    data.setDate(data.getDate() - dias);
    const dia = String(data.getDate()).padStart(2, "0");
    const mes = String(data.getMonth() + 1).padStart(2, "0");
    try {
      const arquivos = await baixarZip(
        `${COTAHIST}/COTAHIST_D${dia}${mes}${data.getFullYear()}.ZIP`,
        () => true,
      );
      const texto = Object.values(arquivos)[0];
      const cotacoes = lerCotahist(texto);
      if (cotacoes.size > 0) {
        pregoes.push({ iso: `${data.getFullYear()}-${mes}-${dia}`, cotacoes });
      }
    } catch {
      // Fim de semana ou feriado: não há arquivo para o dia.
    }
  }
  if (pregoes.length === 0) throw new Error("Nenhuma cotação encontrada na B3.");
  return pregoes;
}

console.log("Baixando CVM...");
const anosCorrentes = [ano, ano - 1];
const fcas = await baixarAnos(
  (candidato) => `${CVM}/FCA/DADOS/fca_cia_aberta_${candidato}.zip`,
  anosCorrentes,
  (nome) => /fca_cia_aberta_(geral|valor_mobiliario)_/.test(nome),
);

// Do mais antigo ao mais novo: o cadastro mais recente prevalece, e o ano novo ainda parcial só completa.
const fcasCronologicos = fcas.toReversed();
const geral = new Map(
  fcasCronologicos.flatMap((fca) => lerCsv(arquivoDe(fca, /geral/)).map((l) => [l.CNPJ_Companhia, l])),
);
const valoresMobiliarios = fcasCronologicos.flatMap((fca) => lerCsv(arquivoDe(fca, /valor_mobiliario/)));

// Só ações ON e PN: uma unit reúne várias ações, e o preço não seria comparável ao LPA.
const tickers = new Map();
for (const linha of valoresMobiliarios) {
  const ticker = linha.Codigo_Negociacao?.trim();
  if (ticker && /^A..es (Ordin|Prefer)/.test(linha.Valor_Mobiliario) && !linha.Data_Fim_Negociacao) {
    tickers.set(ticker, linha.CNPJ_Companhia);
  }
}
const lerCvm = leitorCvm(new Set(tickers.values()));

// O DFP do ano anterior só fica completo em abril; até lá, algumas empresas usam o de dois anos atrás.
// O do ano corrente traz quem fecha o exercício fora de dezembro, como São Martinho e Camil.
const dfps = (
  await baixarAnos(
    (candidato) => `${CVM}/DFP/DADOS/dfp_cia_aberta_${candidato}.zip`,
    [ano, ano - 1, ano - 2],
    (nome) => RX_DEMONSTRACAO.test(nome),
    lerCvm,
  )
).map(porDemonstracao);
const arquivosItr = await baixarAnos(
  (candidato) => `${CVM}/ITR/DADOS/itr_cia_aberta_${candidato}.zip`,
  anosCorrentes,
  (nome) => RX_DEMONSTRACAO.test(nome) || /composicao_capital/.test(nome),
  lerCvm,
);
const itrs = arquivosItr.map(porDemonstracao);

console.log("Baixando cotações da B3...");
const pregoes = await ultimosPregoes();
const ultimoPregao = pregoes[0];

const capitalPorCnpj = new Map();
for (const linha of arquivosItr.flatMap((arquivos) => arquivoDe(arquivos, /composicao_capital/) ?? [])) {
  const atual = capitalPorCnpj.get(linha.CNPJ_CIA);
  if (!atual || linha.DT_REFER > atual.DT_REFER) capitalPorCnpj.set(linha.CNPJ_CIA, linha);
}

const acoes = [];
const descartes = { semCotacao: 0, semFundamentos: 0 };
for (const [ticker, cnpj] of tickers) {
  const cotacao = ultimoPregao.cotacoes.get(ticker);
  if (!cotacao) {
    descartes.semCotacao++;
    continue;
  }
  const capital = capitalPorCnpj.get(cnpj);
  const quantidade = capital
    ? Number(capital.QT_ACAO_TOTAL_CAP_INTEGR) - Number(capital.QT_ACAO_TOTAL_TESOURO)
    : 0;
  const calculados = calcularFundamentos(demonstracoesDe(cnpj, dfps, itrs), quantidade, cotacao.preco);
  if (!calculados) {
    descartes.semFundamentos++;
    continue;
  }
  const classes = [...tickers]
    .filter(([, dono]) => dono === cnpj)
    .flatMap(([t]) => {
      const c = ultimoPregao.cotacoes.get(t);
      return c ? [{ ticker: t, preco: c.preco, volume: c.volume }] : [];
    });
  const fundamentos = {
    ...calculados,
    acoes: acoesEquivalentes(
      calculados.acoes,
      Number(capital.QT_ACAO_ORDIN_CAP_INTEGR) - Number(capital.QT_ACAO_ORDIN_TESOURO),
      Number(capital.QT_ACAO_PREF_CAP_INTEGR) - Number(capital.QT_ACAO_PREF_TESOURO),
      classes,
      cotacao.preco,
    ),
  };
  const volumes = pregoes.map(({ cotacoes }) => cotacoes.get(ticker)?.volume ?? 0);
  const empresa = geral.get(cnpj);
  const nome = (empresa?.Nome_Empresarial ?? ticker).trim();
  // "Emp. Adm. Part." é só a marca de holding na classificação da CVM.
  const setor = (empresa?.Setor_Atividade ?? "").replace(/^Emp\. Adm\. Part\. - /, "").trim();
  acoes.push({
    t: ticker,
    nome,
    setor,
    preco: cotacao.preco,
    volume: Math.round(volumes.reduce((a, b) => a + b, 0) / volumes.length),
    ...fundamentos,
    ...(ehSeguradora(setor, nome) ? { financeiro: true, dividaLiquida: null, ebit12m: null } : {}),
  });
}
acoes.sort((a, b) => a.t.localeCompare(b.t));

const destino = join(RAIZ, "data", "acoes.json");
const anterior = existsSync(destino) ? JSON.parse(readFileSync(destino, "utf8")) : null;
const problema = problemaNaBase(
  acoes.map(({ t }) => t),
  anterior?.acoes.length ?? 0,
  ACOES_PADRAO.map(({ ticker }) => ticker),
);
if (problema) throw new Error(`Base recusada, a anterior foi mantida: ${problema}.`);

// Em feriados não há novidade: regravar só mudaria a data e geraria um deploy à toa.
if (
  anterior?.dataCotacao === ultimoPregao.iso &&
  JSON.stringify(anterior.acoes) === JSON.stringify(acoes)
) {
  console.log("Nada mudou desde a última atualização.");
  process.exit(0);
}

mkdirSync(dirname(destino), { recursive: true });
writeFileSync(
  destino,
  JSON.stringify({
    geradoEm: hoje.toISOString().slice(0, 10),
    dataCotacao: ultimoPregao.iso,
    acoes,
  }),
);
console.log(`${acoes.length} ações em data/acoes.json. Descartadas:`, descartes);

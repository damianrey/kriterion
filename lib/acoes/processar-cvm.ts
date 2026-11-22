/**
 * Transforma os arquivos públicos da CVM e da B3 em fundamentos por ticker.
 * Sem alias de importação: também roda direto no Node, pelo script de atualização.
 */
import type { CotacaoB3, FundamentosAcao } from "./types";

export type Linha = Record<string, string>;

export interface Demonstracoes {
  dfpDre: Linha[];
  itrDre: Linha[];
  bpa: Linha[];
  bpp: Linha[];
  dfc: Linha[];
  dva: Linha[];
}

/**
 * Com `colunas`, fica só com elas e copia os textos longos: no V8, um pedaço de split()
 * com 13+ caracteres segura o CSV inteiro na memória, e os da CVM somam gigabytes.
 */
export function lerCsv(
  texto: string,
  colunas?: readonly string[],
  manter: (linha: Linha) => boolean = () => true,
): Linha[] {
  const linhas = texto.split(/\r?\n/);
  const cabecalho = linhas[0].split(";");
  const indices = cabecalho
    .map((coluna, j) => [coluna, j] as const)
    .filter(([coluna]) => !colunas || colunas.includes(coluna));
  const copias = new Map<string, string>();
  const copiar = (valor: string) => {
    if (!colunas || valor.length < 13) return valor;
    let copia = copias.get(valor);
    if (copia === undefined) {
      copia = JSON.parse(JSON.stringify(valor)) as string;
      copias.set(copia, copia);
    }
    return copia;
  };
  const saida: Linha[] = [];
  for (let i = 1; i < linhas.length; i++) {
    if (!linhas[i]) continue;
    const campos = linhas[i].split(";");
    const linha: Linha = {};
    for (const [coluna, j] of indices) linha[coluna] = campos[j] ?? "";
    if (!manter(linha)) continue;
    for (const [coluna] of indices) linha[coluna] = copiar(linha[coluna]);
    saida.push(linha);
  }
  return saida;
}

/** Layout de posições fixas do COTAHIST: por padrão, o lote padrão (BDI 02) do mercado à vista. */
export function lerCotahist(texto: string, bdi = "02"): Map<string, CotacaoB3> {
  const cotacoes = new Map<string, CotacaoB3>();
  for (const linha of texto.split(/\r?\n/)) {
    if (linha.slice(0, 2) !== "01" || linha.slice(10, 12) !== bdi || linha.slice(24, 27) !== "010") {
      continue;
    }
    cotacoes.set(linha.slice(12, 24).trim(), {
      preco: Number(linha.slice(108, 121)) / 100,
      volume: Number(linha.slice(170, 188)) / 100,
      isin: linha.slice(230, 242),
    });
  }
  return cotacoes;
}

function valor(linha: Linha): number {
  const fator = linha.ESCALA_MOEDA?.toUpperCase().startsWith("MIL") ? 1000 : 1;
  return Number(linha.VL_CONTA) * fator;
}

function versaoMaisRecente(linhas: Linha[]): Linha | undefined {
  return [...linhas]
    .sort((a, b) => (a.DT_REFER + a.VERSAO.padStart(3, "0")).localeCompare(b.DT_REFER + b.VERSAO.padStart(3, "0")))
    .at(-1);
}

/**
 * Busca contas pelo nome: o código muda por tipo de empresa. A conta 2.03 é o
 * patrimônio em empresas comuns, mas em bancos é outra coisa ("Provisões" no BB).
 */
function acharConta(linhas: Linha[], nivel: RegExp, nome: RegExp): string | undefined {
  return linhas.filter((l) => nivel.test(l.CD_CONTA) && nome.test(l.DS_CONTA)).map((l) => l.CD_CONTA).sort().at(-1);
}

const RX_LUCRO = /(lucro|preju[ií]zo).*per[ií]odo/i;
const RX_LUCRO_ALTERNATIVO = /(lucro|preju[ií]zo|resultado l[ií]quido)/i;
const RX_PATRIMONIO = /patrim[oô]nio l[ií]quido/i;

interface PeriodoAcumulado {
  anual?: Linha;
  atual?: Linha;
  anterior?: Linha;
}

/** Linhas do ano fechado e dos acumulados do ano corrente e do mesmo período anterior. */
function acumulados({ dfpDre, itrDre }: Demonstracoes, conta: string): PeriodoAcumulado {
  const anual = versaoMaisRecente(
    dfpDre.filter((l) => l.CD_CONTA === conta && l.ORDEM_EXERC === "ÚLTIMO"),
  );
  if (!anual) return {};
  const anoFechado = Number(anual.DT_FIM_EXERC.slice(0, 4));
  const atual = versaoMaisRecente(
    itrDre.filter(
      (l) =>
        l.CD_CONTA === conta &&
        l.ORDEM_EXERC === "ÚLTIMO" &&
        l.DT_INI_EXERC === `${anoFechado + 1}-01-01`,
    ),
  );
  const anterior =
    atual &&
    versaoMaisRecente(
      itrDre.filter(
        (l) =>
          l.CD_CONTA === conta &&
          l.ORDEM_EXERC === "PENÚLTIMO" &&
          l.DT_REFER === atual.DT_REFER &&
          l.DT_INI_EXERC === `${anoFechado}-01-01`,
      ),
    );
  return { anual, atual, anterior };
}

/** Últimos 12 meses: ano fechado + acumulado do ano − mesmo acumulado do ano anterior. */
function dozeMeses({ anual, atual, anterior }: PeriodoAcumulado): number | null {
  if (!anual) return null;
  if (atual && anterior) return valor(anual) + valor(atual) - valor(anterior);
  return valor(anual);
}

function ultimoSaldo(linhas: Linha[], conta: string): Linha | undefined {
  const ultimas = linhas.filter((l) => l.CD_CONTA === conta && l.ORDEM_EXERC === "ÚLTIMO");
  return versaoMaisRecente(ultimas);
}

function ehFinanceira(dre: Linha[]): boolean {
  const receita = dre.find((l) => l.CD_CONTA === "3.01");
  return /intermedia|seguro|pr[eê]mio/i.test(receita?.DS_CONTA ?? "");
}

/**
 * Algumas seguradoras publicam a DRE no modelo comum, e a receita não as denuncia. Nelas, o
 * caixa cobre reservas técnicas: parece caixa líquido, mas pertence aos segurados.
 * Corretoras como a Qualicorp estão no mesmo setor da CVM, mas têm dívida normal.
 */
export function ehSeguradora(setor: string, nome: string): boolean {
  return /^seguradoras/i.test(setor) && /segur/i.test(nome) && !/corret/i.test(nome);
}

/** Dívida com empréstimos menos caixa e aplicações. Null se o balanço não permitir calcular. */
function dividaLiquida(bpa: Linha[], bpp: Linha[]): number | null {
  const curto = ultimoSaldo(bpp, "2.01.04");
  const longo = ultimoSaldo(bpp, "2.02.01");
  const caixa = ultimoSaldo(bpa, "1.01.01");
  const aplicacoes = ultimoSaldo(bpa, "1.01.02");
  const ehEmprestimo = (l?: Linha) => !l || /empr[eé]stimo|financiamento/i.test(l.DS_CONTA);
  if (!caixa || !curto || !ehEmprestimo(curto) || !ehEmprestimo(longo)) return null;
  const divida = valor(curto) + (longo ? valor(longo) : 0);
  return divida - valor(caixa) - (aplicacoes ? valor(aplicacoes) : 0);
}

/** Dividendos e JCP pagos aos acionistas da empresa, no último ano fechado. */
function dividendosPagos(dfc: Linha[]): number {
  const linhas = dfc.filter(
    (l) =>
      l.ORDEM_EXERC === "ÚLTIMO" &&
      l.CD_CONTA.startsWith("6.03") &&
      /dividend|juros s.*capital|capital pr[oó]prio|jcp/i.test(l.DS_CONTA) &&
      !/n[aã]o controlador|instrumento/i.test(l.DS_CONTA) &&
      Number(l.VL_CONTA) < 0,
  );
  return -linhas.reduce((total, linha) => total + valor(linha), 0);
}

/** Plano B de B3 e Axia, sem linha de dividendos no fluxo de caixa: valores declarados na DVA. */
function dividendosDeclarados(dva: Linha[]): number {
  const linhas = dva.filter(
    (l) =>
      l.ORDEM_EXERC === "ÚLTIMO" &&
      /^7\./.test(l.CD_CONTA) &&
      /^(dividendos?|juros sobre o capital pr[oó]prio|jcp)/i.test(l.DS_CONTA) &&
      !/n[aã]o controlador/i.test(l.DS_CONTA),
  );
  return linhas.reduce((total, linha) => total + Math.abs(valor(linha)), 0);
}

/**
 * LPA do ano. Cada empresa preenche um nível: a classe (3.99.01.01), o básico
 * (3.99.01) ou só o total (3.99, caso do BB). Lucro diluído fica de fora.
 */
function lucroPorAcao(dfpDre: Linha[]): number | null {
  const linhas = dfpDre.filter(
    (l) =>
      /^3\.99/.test(l.CD_CONTA) &&
      !l.CD_CONTA.startsWith("3.99.02") &&
      l.ORDEM_EXERC === "ÚLTIMO" &&
      Number(l.VL_CONTA) !== 0,
  );
  const linha = linhas.sort((a, b) => b.CD_CONTA.length - a.CD_CONTA.length)[0];
  return linha ? Math.abs(Number(linha.VL_CONTA)) : null;
}

const VALOR_PATRIMONIAL_PLAUSIVEL = { min: 0.02, max: 50 };

/**
 * A CVM informa a quantidade de ações em unidades ou em milhares, sem dizer qual.
 * Escolhe a escala que mais aproxima lucro ÷ ações do LPA publicado. Sem LPA,
 * como no Santander, usa a escala com valor de mercado plausível frente ao patrimônio.
 */
export function resolverAcoes(
  quantidade: number,
  lucroAnual: number,
  lpa: number | null,
  preco: number,
  patrimonio: number,
): number | null {
  if (quantidade <= 0) return null;
  const candidatos = [quantidade, quantidade * 1000];
  if (lpa) {
    const erro = (acoes: number) => Math.abs(Math.log(Math.abs(lucroAnual / acoes) / lpa));
    const melhor = candidatos.sort((a, b) => erro(a) - erro(b))[0];
    // LPA de classes diferentes pode divergir um pouco, mas não por uma ordem de grandeza.
    return erro(melhor) < Math.log(5) ? melhor : null;
  }
  if (patrimonio <= 0) return null;
  const plausiveis = candidatos.filter((acoes) => {
    const razao = (acoes * preco) / patrimonio;
    return razao >= VALOR_PATRIMONIAL_PLAUSIVEL.min && razao <= VALOR_PATRIMONIAL_PLAUSIVEL.max;
  });
  return plausiveis.length === 1 ? plausiveis[0] : null;
}

export interface CotacaoDeClasse {
  ticker: string;
  preco: number;
  volume: number;
}

/**
 * `acoesTotais` reúne todas as classes, mas o preço é de uma só: com ON e PN cotadas
 * diferente, preço × total erra o valor de mercado. Devolve a quantidade de ações que,
 * ao preço desta classe, dá o valor de mercado somado das classes (cada qual a seu preço).
 * Sem as duas classes cotadas, mantém o total.
 */
export function acoesEquivalentes(
  acoesTotais: number,
  ordinarias: number,
  preferenciais: number,
  cotacoes: readonly CotacaoDeClasse[],
  precoDaClasse: number,
): number {
  if (ordinarias <= 0 || preferenciais <= 0) return acoesTotais;
  const maisLiquida = (rx: RegExp) =>
    cotacoes.filter((c) => rx.test(c.ticker)).sort((a, b) => b.volume - a.volume)[0];
  const on = maisLiquida(/3$/);
  const pn = maisLiquida(/[4-8]$/);
  if (!on || !pn) return acoesTotais;
  const porAcao = acoesTotais / (ordinarias + preferenciais);
  return (porAcao * (ordinarias * on.preco + preferenciais * pn.preco)) / precoDaClasse;
}

const MINIMO_DE_ACOES = 150;
const MAIOR_QUEDA_ACEITA = 0.3;

/** Motivo para não publicar uma base nova: é melhor manter a anterior que publicar uma quebrada. */
export function problemaNaBase(
  tickers: string[],
  quantidadeAnterior: number,
  obrigatorios: string[],
): string | null {
  const faltando = obrigatorios.filter((ticker) => !tickers.includes(ticker));
  if (faltando.length > 0) return `sem ${faltando.join(", ")}`;
  if (tickers.length < MINIMO_DE_ACOES) return `só ${tickers.length} ações`;
  if (tickers.length < quantidadeAnterior * (1 - MAIOR_QUEDA_ACEITA)) {
    return `caiu de ${quantidadeAnterior} para ${tickers.length} ações`;
  }
  return null;
}

/**
 * O lucro do controlador pede o patrimônio do controlador: tirar a participação dos
 * não controladores (2.03.xx) do patrimônio consolidado, senão o ROE sai baixo e o P/VP alto.
 */
function patrimonioParaOLucro(bpp: Linha[], total: number, lucroDoControlador: boolean): number {
  if (!lucroDoControlador) return total;
  const conta = acharConta(bpp, /^2\.03\.\d\d$/, /n[aã]o controlador/i);
  const minoritarios = conta ? ultimoSaldo(bpp, conta) : undefined;
  const controlador = minoritarios ? total - valor(minoritarios) : total;
  return controlador > 0 ? controlador : total;
}

export type ResultadoFundamentos = Omit<FundamentosAcao, "t" | "nome" | "setor" | "preco" | "volume">;

/** Fundamentos de uma empresa. Null se faltar lucro, patrimônio ou contagem de ações. */
export function calcularFundamentos(
  demonstracoes: Demonstracoes,
  quantidadeAcoes: number,
  preco: number,
): ResultadoFundamentos | null {
  const { dfpDre, itrDre, bpa, bpp, dfc, dva } = demonstracoes;
  const nivel3 = /^3\.\d\d$/;
  const contaLucro =
    acharConta(dfpDre, nivel3, RX_LUCRO) ?? acharConta(dfpDre, nivel3, RX_LUCRO_ALTERNATIVO);
  const contaPatrimonio = acharConta(bpp, /^2\.\d\d$/, RX_PATRIMONIO);
  if (!contaLucro || !contaPatrimonio) return null;

  const contaControlador = acharConta(
    dfpDre,
    new RegExp(`^${contaLucro.replace(".", "\\.")}\\.0\\d$`),
    // A conta vizinha é "Sócios Não Controladores": parecida no nome, outro dono do lucro.
    /^(?!.*n[aã]o control).*controlador/i,
  );
  const periodoLucro = acumulados(demonstracoes, contaControlador ?? contaLucro);
  const lucro = dozeMeses(periodoLucro);
  const patrimonio = ultimoSaldo(bpp, contaPatrimonio);
  if (lucro === null || !patrimonio || !periodoLucro.anual) return null;
  const pl = patrimonioParaOLucro(bpp, valor(patrimonio), contaControlador !== undefined);

  const acoes = resolverAcoes(
    quantidadeAcoes,
    valor(periodoLucro.anual),
    lucroPorAcao(dfpDre),
    preco,
    pl,
  );
  if (!acoes) return null;
  // Última barreira: um número ausente é melhor que um valor de mercado absurdo.
  if (pl > 0) {
    const razao = (acoes * preco) / pl;
    if (razao < VALOR_PATRIMONIAL_PLAUSIVEL.min || razao > VALOR_PATRIMONIAL_PLAUSIVEL.max) return null;
  }

  const financeiro = ehFinanceira(dfpDre.length ? dfpDre : itrDre);
  const receita = dozeMeses(acumulados(demonstracoes, "3.01"));
  const ebit = financeiro ? null : dozeMeses(acumulados(demonstracoes, "3.05"));

  return {
    acoes,
    lucro12m: lucro,
    receita12m: receita,
    ebit12m: ebit,
    patrimonio: pl,
    dividaLiquida: financeiro ? null : dividaLiquida(bpa, bpp),
    dividendosAno: dividendosPagos(dfc) || dividendosDeclarados(dva),
    financeiro,
    dataBalanco: patrimonio.DT_REFER,
  };
}

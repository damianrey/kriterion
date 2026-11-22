/** Fato de um balanço na API companyfacts da SEC. `start` só existe em valores de um período. */
export interface Fato {
  start?: string;
  end: string;
  val: number;
  form: string;
  filed: string;
}

/** Fatos por conta contábil (tag XBRL) e unidade, como vêm da SEC. */
export type Contas = Record<string, { units?: Record<string, Fato[]> } | undefined>;

export interface FatosEmpresa {
  "us-gaap"?: Contas;
  dei?: Contas;
}

export interface FundamentosSec {
  acoes: number;
  lucro12m: number;
  receita12m: number | null;
  ebit12m: number | null;
  patrimonio: number;
  dividaLiquida: number | null;
  dividendosAno: number;
  financeiro: boolean;
  dataBalanco: string;
}

interface Soma12m {
  valor: number;
  fim: string;
}

interface Saldo {
  valor: number;
  fim: string;
}

const DIA = 86_400_000;
/** Bancos e seguradoras: dívida e EBIT não têm o sentido usual. */
const SIC_FINANCEIRO = [6000, 6399] as const;
/** Fundos, veículos de aquisição e REITs: lucro e patrimônio não se comparam aos de empresas. */
const SIC_FORA_DA_BASE = new Set([6722, 6726, 6770, 6798]);
const BALANCO_ANTIGO_DIAS = 400;
/** Empresas informam dívida e aplicações em notas anuais: vale o saldo de até 7 meses antes. */
const FOLGA_SALDO_DIAS = 210;
const MARGEM_ACOES_ANTIGAS = 0.6;
/** Até um trimestre de diferença entre contas, por empresas que atrasam alguma nota. */
const PERIODO_DEFASADO_DIAS = 100;
/** Valor de mercado aceito frente ao free float declarado no último relatório anual. */
const VALOR_MERCADO_SOBRE_FLOAT = { min: 0.3, max: 8 };

const LUCRO = ["NetIncomeLoss", "ProfitLoss"];
const RECEITA = [
  "RevenueFromContractWithCustomerExcludingAssessedTax",
  "Revenues",
  "RevenueFromContractWithCustomerIncludingAssessedTax",
  "SalesRevenueNet",
  "RevenuesNetOfInterestExpense",
];
const EBIT = ["OperatingIncomeLoss"];
const LUCRO_ANTES_IR = [
  "IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest",
  "IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments",
];
const DESPESA_JUROS = [
  "InterestExpense",
  "InterestExpenseNonoperating",
  "InterestExpenseDebt",
  "InterestIncomeExpenseNonoperatingNet",
];
const PATRIMONIO = [
  "StockholdersEquity",
  "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest",
];
const CAIXA = [
  "CashAndCashEquivalentsAtCarryingValue",
  "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents",
  "Cash",
];
const APLICACOES = [
  "ShortTermInvestments",
  "MarketableSecuritiesCurrent",
  "AvailableForSaleSecuritiesDebtSecuritiesCurrent",
];
/** Soma tudo: longo prazo, parte circulante e empréstimos de curto prazo. */
const DIVIDA_COMBINADA = ["DebtLongtermAndShorttermCombinedAmount"];
/** Já soma a parte circulante da dívida de longo prazo, mas não os empréstimos de curto prazo. */
const DIVIDA_TOTAL = ["LongTermDebt", "LongTermDebtAndCapitalLeaseObligations"];
const DIVIDA_NAO_CIRCULANTE = [
  "LongTermDebtNoncurrent",
  "LongTermDebtAndCapitalLeaseObligationsNoncurrent",
  "LongTermNotesPayable",
  "SeniorNotesNoncurrent",
  "ConvertibleNotesPayableNoncurrent",
  "ConvertibleLongTermNotesPayable",
  "LongTermLineOfCredit",
];
const DIVIDA_CIRCULANTE = [
  "LongTermDebtCurrent",
  "LongTermDebtAndCapitalLeaseObligationsCurrent",
  "ConvertibleNotesPayableCurrent",
  "NotesPayableCurrent",
];
const DIVIDA_CURTA = ["ShortTermBorrowings", "CommercialPaper"];
/** Todo o circulante: já inclui a parte circulante do longo prazo e os empréstimos de curto prazo. */
const DIVIDA_CIRCULANTE_TOTAL = ["DebtCurrent"];
const DIVIDENDOS = [
  "PaymentsOfDividendsCommonStock",
  "PaymentsOfDividends",
  "PaymentsOfOrdinaryDividends",
  "DividendsCommonStockCash",
  "DividendsCash",
  "Dividends",
];
const DIVIDENDO_POR_ACAO = [
  "CommonStockDividendsPerShareCashPaid",
  "CommonStockDividendsPerShareDeclared",
];
const DIVIDENDO_TOTAL = ["DividendsCommonStock", ...DIVIDENDOS];
const MEDIA_ACOES = [
  "WeightedAverageNumberOfDilutedSharesOutstanding",
  "WeightedAverageNumberOfSharesOutstandingBasic",
];

/** O último ano fechado termina até ~9 meses antes do balanço; além de 13, o dividendo não é mais atual. */
const DIVIDENDO_VELHO_DIAS = 400;

function dias(inicio: string, fim: string): number {
  return Math.round((Date.parse(fim) - Date.parse(inicio)) / DIA);
}

/** Só relatórios americanos completos, com o valor da publicação mais recente de cada período. */
function fatosDe(contas: Contas | undefined, tag: string, unidade: string): Fato[] {
  const lista = contas?.[tag]?.units?.[unidade] ?? [];
  const porPeriodo = new Map<string, Fato>();
  for (const fato of lista) {
    if (!/^10-[KQ]/.test(fato.form)) continue;
    const chave = `${fato.start ?? ""}|${fato.end}`;
    const atual = porPeriodo.get(chave);
    if (!atual || fato.filed > atual.filed) porPeriodo.set(chave, fato);
  }
  return [...porPeriodo.values()];
}

function periodosDe(fatos: readonly Fato[]) {
  return fatos.filter((f): f is Fato & { start: string } => f.start !== undefined);
}

function ultimoAno(fatos: readonly Fato[]) {
  const anuais = periodosDe(fatos).filter(({ start, end }) => {
    const duracao = dias(start, end);
    return duracao >= 350 && duracao <= 380;
  });
  return anuais.length > 0 ? anuais.reduce((a, b) => (b.end > a.end ? b : a)) : null;
}

/** Doze meses: último ano fechado + acumulado do ano atual − mesmo acumulado do ano anterior. */
export function somar12Meses(fatos: readonly Fato[]): Soma12m | null {
  const ano = ultimoAno(fatos);
  if (!ano) return null;
  const periodos = periodosDe(fatos);

  const acumulados = periodos.filter(({ start, end }) => {
    const distancia = dias(ano.end, start);
    return end > ano.end && distancia >= 0 && distancia <= 10 && dias(start, end) < 340;
  });
  if (acumulados.length === 0) return { valor: ano.val, fim: ano.end };
  const atual = acumulados.reduce((a, b) => (b.end > a.end ? b : a));
  const duracao = dias(atual.start, atual.end);
  const anterior = periodos.find(
    ({ start, end }) =>
      Math.abs(dias(end, atual.end) - 365) <= 10 && Math.abs(dias(start, end) - duracao) <= 10,
  );
  if (!anterior) return { valor: ano.val, fim: ano.end };
  return { valor: ano.val + atual.val - anterior.val, fim: atual.end };
}

/** Empresas trocam o nome da conta com o tempo: vale o mais recente, e na ordem da lista ao empatar. */
function melhor12Meses(contas: Contas | undefined, tags: readonly string[], unidade = "USD") {
  let melhor: Soma12m | null = null;
  for (const tag of tags) {
    const soma = somar12Meses(fatosDe(contas, tag, unidade));
    if (soma && (!melhor || soma.fim > melhor.fim)) melhor = soma;
  }
  return melhor;
}

function ultimoSaldo(contas: Contas | undefined, tags: readonly string[], unidade = "USD") {
  let melhor: Saldo | null = null;
  for (const tag of tags) {
    for (const { start, end, val } of fatosDe(contas, tag, unidade)) {
      if (start === undefined && (!melhor || end > melhor.fim)) melhor = { valor: val, fim: end };
    }
  }
  return melhor;
}

/** Soma de doze meses que cobre o mesmo período do lucro. */
function doPeriodo(soma: Soma12m | null, fimDoLucro: string): number | null {
  return soma && dias(soma.fim, fimDoLucro) <= PERIODO_DEFASADO_DIAS ? soma.valor : null;
}

/** Saldo que ainda vale para a data do balanço. */
function saldoNaData(contas: Contas | undefined, tags: readonly string[], data: string) {
  const saldo = ultimoSaldo(contas, tags);
  return saldo && dias(saldo.fim, data) <= FOLGA_SALDO_DIAS ? saldo.valor : null;
}

function somaDeSaldos(...valores: Array<number | null>): number | null {
  const presentes = valores.filter((valor) => valor !== null);
  return presentes.length > 0 ? presentes.reduce((a, b) => a + b, 0) : null;
}

/**
 * Null quando nenhuma conta de dívida existe: pode ser falta de dívida ou nome desconhecido.
 * Cada conta já inclui parte das outras (`DebtCurrent` traz a parcela circulante do longo prazo),
 * então só entra o que o total escolhido não cobre.
 */
export function dividaBruta(contas: Contas | undefined, data: string): number | null {
  const combinada = saldoNaData(contas, DIVIDA_COMBINADA, data);
  if (combinada !== null) return combinada;
  const curta = somaDeSaldos(...DIVIDA_CURTA.map((tag) => saldoNaData(contas, [tag], data)));
  const total = saldoNaData(contas, DIVIDA_TOTAL, data);
  if (total !== null) return total + (curta ?? 0);
  const circulante =
    saldoNaData(contas, DIVIDA_CIRCULANTE_TOTAL, data) ??
    somaDeSaldos(saldoNaData(contas, DIVIDA_CIRCULANTE, data), curta);
  return somaDeSaldos(saldoNaData(contas, DIVIDA_NAO_CIRCULANTE, data), circulante);
}

function liquidezImediata(contas: Contas | undefined, data: string): number {
  return (saldoNaData(contas, CAIXA, data) ?? 0) + (saldoNaData(contas, APLICACOES, data) ?? 0);
}

function ebit12Meses(contas: Contas | undefined, fimDoLucro: string): number | null {
  const operacional = melhor12Meses(contas, EBIT);
  const antesIr = melhor12Meses(contas, LUCRO_ANTES_IR);
  if (operacional && (!antesIr || operacional.fim >= antesIr.fim)) {
    return doPeriodo(operacional, fimDoLucro);
  }
  if (!antesIr || doPeriodo(antesIr, fimDoLucro) === null) return null;
  // Petroleiras e outras não publicam lucro operacional: soma os juros de volta ao lucro antes do IR.
  const juros = melhor12Meses(contas, DESPESA_JUROS);
  // Sem os juros, o valor fica um pouco abaixo do real, o que pesa contra a empresa, nunca a favor.
  return antesIr.valor + (juros?.fim === antesIr.fim ? Math.abs(juros.valor) : 0);
}

/** Total pago ÷ dividendo por ação no mesmo período: vale mesmo se a SEC não expõe a quantidade. */
function acoesPeloDividendo(contas: Contas | undefined, data: string): number | null {
  const porAcao = DIVIDENDO_POR_ACAO.flatMap((tag) => fatosDe(contas, tag, "USD/shares"));
  const totais = DIVIDENDO_TOTAL.flatMap((tag) => fatosDe(contas, tag, "USD"));
  let melhor: { fim: string; valor: number } | null = null;
  for (const { start, end, val } of porAcao) {
    // Só o trimestre: há empresas que repetem o valor trimestral no acumulado do ano.
    if (val <= 0 || !start || dias(start, end) > 100 || (melhor && end <= melhor.fim)) continue;
    const total = totais.find((fato) => fato.start === start && fato.end === end);
    if (total) melhor = { fim: end, valor: Math.abs(total.val) / val };
  }
  return melhor && Math.abs(dias(melhor.fim, data)) <= FOLGA_SALDO_DIAS ? melhor.valor : null;
}

/**
 * Empresas com várias classes de ações costumam informar a quantidade por classe, e a SEC só
 * expõe o total antigo ou nada. Nesses casos vale a média ponderada do último trimestre ou,
 * sem ela, a quantidade implícita nos dividendos.
 */
export function quantidadeDeAcoes(fatos: FatosEmpresa, data: string): number | null {
  const contas = fatos["us-gaap"];
  const capa = ultimoSaldo(fatos.dei, ["EntityCommonStockSharesOutstanding"], "shares");
  const recente = capa && Math.abs(dias(capa.fim, data)) <= FOLGA_SALDO_DIAS ? capa.valor : null;
  const medias = MEDIA_ACOES.flatMap((tag) => fatosDe(contas, tag, "shares")).filter(
    ({ end }) => Math.abs(dias(end, data)) <= FOLGA_SALDO_DIAS,
  );
  const media = medias.length
    ? medias.reduce((a, b) => (b.end > a.end ? b : a)).val
    : acoesPeloDividendo(contas, data);
  if (recente === null) return media;
  return media !== null && recente < media * MARGEM_ACOES_ANTIGAS ? media : recente;
}

/** Ano fechado: em doze meses corridos, a data de pagamento pode contar cinco dividendos. */
function dividendosDoAno(contas: Contas | undefined, acoes: number, dataBalanco: string): number {
  // Quem suspendeu os dividendos deixa de publicar a conta, e o último ano pago ficaria valendo para sempre.
  const anuais = (tags: readonly string[], unidade: string) =>
    tags.flatMap((tag) => {
      const ano = ultimoAno(fatosDe(contas, tag, unidade));
      return ano && dias(ano.end, dataBalanco) <= DIVIDENDO_VELHO_DIAS ? [ano] : [];
    });
  const maisRecente = (fatos: Fato[]) =>
    fatos.reduce<Fato | null>((a, b) => (!a || b.end > a.end ? b : a), null);
  const pagos = maisRecente(anuais(DIVIDENDOS, "USD"));
  const porAcao = maisRecente(anuais(DIVIDENDO_POR_ACAO, "USD/shares"));
  if (pagos && (!porAcao || pagos.end >= porAcao.end)) return Math.abs(pagos.val);
  return porAcao ? porAcao.val * acoes : 0;
}

/** Junta os fatos de uma empresa reorganizada aos da antecessora, que traz os anos fechados. */
export function mesclarFatos(antiga: FatosEmpresa, nova: FatosEmpresa): FatosEmpresa {
  const mesclar = (a: Contas = {}, b: Contas = {}): Contas => {
    const saida: Contas = { ...a };
    for (const [tag, conta] of Object.entries(b)) {
      const units: Record<string, Fato[]> = { ...saida[tag]?.units };
      for (const [unidade, fatos] of Object.entries(conta?.units ?? {})) {
        units[unidade] = [...(units[unidade] ?? []), ...fatos];
      }
      saida[tag] = { units };
    }
    return saida;
  };
  return {
    "us-gaap": mesclar(antiga["us-gaap"], nova["us-gaap"]),
    dei: mesclar(antiga.dei, nova.dei),
  };
}

export function saiDaBase(sic: number): boolean {
  return SIC_FORA_DA_BASE.has(sic);
}

/** Null quando falta dado essencial ou o balanço é antigo demais para comparar. */
export function calcularFundamentosSec(
  fatos: FatosEmpresa,
  sic: number,
  dataGeracao: string,
): FundamentosSec | null {
  const contas = fatos["us-gaap"];
  const lucro = melhor12Meses(contas, LUCRO);
  const patrimonio = ultimoSaldo(contas, PATRIMONIO);
  if (!lucro || !patrimonio) return null;
  const dataBalanco = patrimonio.fim > lucro.fim ? patrimonio.fim : lucro.fim;
  if (dias(dataBalanco, dataGeracao) > BALANCO_ANTIGO_DIAS) return null;
  // Conta aposentada deixa um saldo antigo: compará-lo ao lucro atual mistura períodos.
  if (dias(patrimonio.fim, dataBalanco) > FOLGA_SALDO_DIAS) return null;

  const acoes = quantidadeDeAcoes(fatos, dataBalanco);
  if (!acoes || acoes <= 0) return null;

  const financeiro = sic >= SIC_FINANCEIRO[0] && sic <= SIC_FINANCEIRO[1];
  const ebit12m = financeiro ? null : ebit12Meses(contas, lucro.fim);
  const bruta = financeiro ? null : dividaBruta(contas, dataBalanco);
  // Sem caixa identificado, a dívida líquida fica maior que a real: pesa contra a empresa.
  const liquida = bruta !== null ? bruta - liquidezImediata(contas, dataBalanco) : null;
  const receita = financeiro ? null : doPeriodo(melhor12Meses(contas, RECEITA), lucro.fim);
  return {
    acoes,
    lucro12m: lucro.valor,
    // Conta parcial de receita gera margem acima de 100%, e em bancos a margem não se compara.
    receita12m: receita !== null && receita >= Math.abs(lucro.valor) ? receita : null,
    ebit12m,
    patrimonio: patrimonio.valor,
    // Sem EBIT, a dívida não dá nota: só vale quando há caixa líquido.
    dividaLiquida: liquida !== null && (ebit12m !== null || liquida <= 0) ? liquida : null,
    dividendosAno: dividendosDoAno(contas, acoes, dataBalanco),
    financeiro,
    dataBalanco,
  };
}

/** Pega erro de escala e preço de antes de uma cisão, frente ao último valor declarado. */
export function valorDeMercadoPlausivel(valorMercado: number, freeFloat: number | null): boolean {
  if (!freeFloat || freeFloat <= 0) return true;
  const razao = valorMercado / freeFloat;
  return razao >= VALOR_MERCADO_SOBRE_FLOAT.min && razao <= VALOR_MERCADO_SOBRE_FLOAT.max;
}

export interface PrecoSec {
  preco: number;
  data: string;
}

/**
 * Lê um arquivo de "fails-to-deliver" da SEC: SETTLEMENT DATE|CUSIP|SYMBOL|QUANTITY|DESCRIPTION|PRICE.
 * Fica com o preço mais recente de cada símbolo.
 */
export function lerFalhasDeEntrega(texto: string, precos = new Map<string, PrecoSec>()) {
  for (const linha of texto.split(/\r?\n/).slice(1)) {
    const [data, , simbolo, , , precoTexto] = linha.split("|");
    const preco = Number(precoTexto);
    if (!simbolo || !/^\d{8}$/.test(data ?? "") || !(preco > 0)) continue;
    const iso = `${data.slice(0, 4)}-${data.slice(4, 6)}-${data.slice(6, 8)}`;
    const atual = precos.get(simbolo);
    if (!atual || iso > atual.data) precos.set(simbolo, { preco, data: iso });
  }
  return precos;
}

/** A SEC escreve BRKB onde a bolsa escreve BRK-B. */
export function simboloNasFalhas(ticker: string): string {
  return ticker.replace(/[-.]/g, "");
}

const PRECO_VELHO_DIAS = 45;

/**
 * A defasagem entre preços é medida contra o arquivo mais novo da SEC. Se a própria SEC parar
 * de publicar, tudo parece em dia: compara a data mais recente com hoje.
 */
export function problemaNaDataDosPrecos(dataMaisRecente: string, hoje: Date): string | null {
  const idade = Math.round((hoje.getTime() - Date.parse(dataMaisRecente)) / DIA);
  if (!dataMaisRecente || Number.isNaN(idade)) return "sem data de preços";
  return idade > PRECO_VELHO_DIAS ? `preços de ${dataMaisRecente}, ${idade} dias atrás` : null;
}

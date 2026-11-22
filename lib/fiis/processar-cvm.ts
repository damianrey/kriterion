/** Sem alias de importação: também roda direto no Node, pelo script de atualização. */
import type { TipoFii } from "./types";

/** No COTAHIST, cotas de FIIs ficam neste código. */
export const BDI_FIIS = "12";
/** Parte mínima da carteira para o fundo ser de um tipo só. Abaixo disso, é híbrido. */
const PARTE_DO_TIPO = 0.6;
const MESES_NO_ANO = 12;
const MINIMO_NA_BASE = 40;

type Linha = Record<string, string>;

export interface MesFii {
  data: string;
  vpCota: number;
  patrimonio: number;
  /** Fração do mês, como a CVM publica: 0,008 é 0,8%. */
  dividendYield: number;
  taxaAdm: number;
  amortizacao: number;
  cotistas: number;
}

export interface InformeFii {
  cnpj: string;
  nome: string;
  isin: string;
  segmento: string;
  publicoQualificado: boolean;
  composicao: { imoveis: number; papel: number; fundos: number };
  meses: MesFii[];
}

function lerCsv(texto: string): Linha[] {
  const [cabecalho, ...linhas] = texto.split(/\r?\n/);
  const colunas = cabecalho.split(";");
  return linhas
    .filter(Boolean)
    .map((linha) => {
      const campos = linha.split(";");
      return Object.fromEntries(colunas.map((coluna, i) => [coluna, campos[i] ?? ""]));
    });
}

const numero = (texto: string | undefined) => Number(texto) || 0;

/** Um informe pode ser reenviado: vale a versão mais alta de cada mês. */
function versoesFinais(linhas: Linha[]): Map<string, Linha> {
  const finais = new Map<string, Linha>();
  for (const linha of linhas) {
    const chave = `${linha.CNPJ_Fundo_Classe}|${linha.Data_Referencia}`;
    const atual = finais.get(chave);
    if (!atual || numero(linha.Versao) >= numero(atual.Versao)) finais.set(chave, linha);
  }
  return finais;
}

/** Parte da carteira em imóveis, recebíveis e cotas de FIIs. Caixa e renda fixa ficam de fora. */
export function composicaoDaCarteira(linha: Linha) {
  const imoveis =
    numero(linha.Direitos_Bens_Imoveis) +
    numero(linha.Acoes_Sociedades_Atividades_FII) +
    numero(linha.Cotas_Sociedades_Atividades_FII);
  // O leiaute antigo separava CRI e LCI; o atual junta com CRA e LCA.
  const papel =
    Math.max(numero(linha.CRI), numero(linha.CRI_CRA)) +
    Math.max(numero(linha.LCI), numero(linha.LCI_LCA)) +
    numero(linha.Letras_Hipotecarias) +
    numero(linha.LIG);
  const fundos = numero(linha.FII);
  const total = imoveis + papel + fundos;
  if (total <= 0) return { imoveis: 0, papel: 0, fundos: 0 };
  return { imoveis: imoveis / total, papel: papel / total, fundos: fundos / total };
}

export function tipoPelaCarteira({ imoveis, papel, fundos }: InformeFii["composicao"]): TipoFii {
  if (imoveis >= PARTE_DO_TIPO) return "tijolo";
  if (papel >= PARTE_DO_TIPO) return "papel";
  if (fundos >= PARTE_DO_TIPO) return "fundo-de-fundos";
  return "hibrido";
}

/** Junta os três arquivos do informe mensal, de um ou mais anos, por fundo. */
export function lerInformesFii(
  arquivos: ReadonlyArray<{ geral: string; complemento: string; ativoPassivo: string }>,
): Map<string, InformeFii> {
  const gerais = versoesFinais(arquivos.flatMap(({ geral }) => lerCsv(geral)));
  const complementos = versoesFinais(arquivos.flatMap(({ complemento }) => lerCsv(complemento)));
  const carteiras = versoesFinais(arquivos.flatMap(({ ativoPassivo }) => lerCsv(ativoPassivo)));

  const informes = new Map<string, InformeFii>();
  const ordenados = [...gerais.values()].sort((a, b) =>
    a.Data_Referencia.localeCompare(b.Data_Referencia),
  );
  for (const geral of ordenados) {
    const cnpj = geral.CNPJ_Fundo_Classe;
    const anterior = informes.get(cnpj);
    const carteira = carteiras.get(`${cnpj}|${geral.Data_Referencia}`);
    informes.set(cnpj, {
      cnpj,
      nome: geral.Nome_Fundo_Classe,
      // Informes recentes às vezes vêm sem ISIN: vale o último preenchido.
      isin: geral.Codigo_ISIN.length === 12 ? geral.Codigo_ISIN : (anterior?.isin ?? ""),
      segmento: geral.Segmento_Atuacao,
      publicoQualificado: /QUALIFICADO|PROFISSIONA/i.test(geral.Publico_Alvo),
      composicao: carteira ? composicaoDaCarteira(carteira) : (anterior?.composicao ?? { imoveis: 0, papel: 0, fundos: 0 }),
      meses: anterior?.meses ?? [],
    });
  }
  for (const linha of [...complementos.values()].sort((a, b) =>
    a.Data_Referencia.localeCompare(b.Data_Referencia),
  )) {
    informes.get(linha.CNPJ_Fundo_Classe)?.meses.push({
      data: linha.Data_Referencia,
      vpCota: numero(linha.Valor_Patrimonial_Cotas),
      patrimonio: numero(linha.Patrimonio_Liquido),
      dividendYield: numero(linha.Percentual_Dividend_Yield_Mes),
      taxaAdm: numero(linha.Percentual_Despesas_Taxa_Administracao),
      amortizacao: numero(linha.Percentual_Amortizacao_Cotas_Mes),
      cotistas: numero(linha.Total_Numero_Cotistas),
    });
  }
  return informes;
}

/**
 * Indicadores dos últimos 12 meses de informe. O rendimento por cota sai do dividend yield do
 * mês vezes o valor patrimonial da cota, que é como a CVM define esse percentual.
 */
export function resumirMeses(meses: readonly MesFii[]) {
  const recentes = meses.slice(-MESES_NO_ANO).filter(({ vpCota }) => vpCota > 0);
  if (recentes.length === 0) return null;
  const ultimo = recentes.at(-1)!;
  const rendimentos = recentes.map(({ dividendYield, vpCota }) => Math.max(0, dividendYield) * vpCota);
  const soma = rendimentos.reduce((a, b) => a + b, 0);
  const media = soma / rendimentos.length;
  const desvio = Math.sqrt(
    rendimentos.reduce((total, valor) => total + (valor - media) ** 2, 0) / rendimentos.length,
  );
  const taxaMedia = recentes.reduce((total, { taxaAdm }) => total + taxaAdm, 0) / recentes.length;
  return {
    vpCota: ultimo.vpCota,
    patrimonio: ultimo.patrimonio,
    cotistas: ultimo.cotistas,
    dataInforme: ultimo.data,
    rendimento12m: (soma * MESES_NO_ANO) / recentes.length,
    mesesRendimento: recentes.length,
    variacaoRendimento: media > 0 ? desvio / media : 1,
    taxaAdm: taxaMedia * MESES_NO_ANO * 100,
    amortizou: recentes.some(({ amortizacao }) => amortizacao > 0),
  };
}

/**
 * Liga o código da B3 ao fundo pelo ISIN. Quando o número de emissão difere, aceita a mesma raiz
 * (BRXXXXCTF), desde que só um fundo a tenha.
 */
export function cnpjPorIsin(informes: Iterable<InformeFii>) {
  const exatos = new Map<string, string>();
  const raizes = new Map<string, string | null>();
  for (const { cnpj, isin } of informes) {
    if (isin.length !== 12) continue;
    exatos.set(isin, cnpj);
    const raiz = isin.slice(0, 9);
    raizes.set(raiz, raizes.has(raiz) && raizes.get(raiz) !== cnpj ? null : cnpj);
  }
  return (isin: string) => exatos.get(isin) ?? raizes.get(isin.slice(0, 9)) ?? null;
}

const MAIOR_QUEDA_ACEITA = 0.3;

/** Motivo para não publicar uma base nova: é melhor manter a anterior que publicar uma quebrada. */
export function problemaNaBaseFiis(
  tickers: readonly string[],
  obrigatorios: readonly string[],
  quantidadeAnterior = 0,
) {
  const ausente = obrigatorios.find((ticker) => !tickers.includes(ticker));
  if (ausente) return `sem ${ausente}`;
  if (tickers.length < MINIMO_NA_BASE) return `só ${tickers.length} FIIs`;
  if (tickers.length < quantidadeAnterior * (1 - MAIOR_QUEDA_ACEITA)) {
    return `caiu de ${quantidadeAnterior} para ${tickers.length} FIIs`;
  }
  return null;
}

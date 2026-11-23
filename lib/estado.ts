import { PREMISSAS_PADRAO } from "@/config/premissas-padrao";
import { ACOES_EUA_PADRAO } from "@/config/acoes-eua-padrao";
import { ACOES_PADRAO } from "@/config/acoes-padrao";
import { ETFS_EUA_PADRAO, ETFS_PADRAO } from "@/config/etfs-padrao";
import { FIIS_PADRAO } from "@/config/fiis-padrao";
import { INVESTIDOR_PADRAO } from "@/config/ofertas-exemplo";
import { SIMULADOR_PADRAO } from "@/config/simulador-acoes";
import type { ConfiguracaoSimulador, ModoDivisao } from "@/lib/acoes/simulador";
import type { AcaoSelecionada, IdIndicadorAcao } from "@/lib/acoes/types";
import type { Pesos, Perfil } from "@/lib/engine/types";
import type { IdIndicadorEtf } from "@/lib/etfs/types";
import type { IdIndicadorFii } from "@/lib/fiis/types";
import type {
  CurvaAnual,
  FluxoTesouro,
  IdIndicador,
  Indexador,
  Investidor,
  Oferta,
  Premissas,
  PrazoOferta,
  Rating,
  Reinvestimento,
  TipoLiquidez,
  TipoOferta,
} from "@/lib/fixed-income/types";

export const MAX_OFERTAS = 5;
export const MIN_OFERTAS = 2;

export type Aba = "renda-fixa" | "acoes" | "acoes-eua" | "fiis" | "etfs";
export type MercadoDeEtfs = "br" | "eua";

export interface EstadoComparador {
  aba: Aba;
  acoes: AcaoSelecionada[];
  acoesEua: AcaoSelecionada[];
  mercadoEtfs: MercadoDeEtfs;
  etfs: AcaoSelecionada[];
  etfsEua: AcaoSelecionada[];
  /** Preços digitados pelo usuário: a fonte aberta dos EUA chega com semanas de atraso. */
  precosEua: Record<string, number>;
  investidor: Investidor;
  premissas: Premissas;
  ofertas: Oferta[];
  pesosManuais: Pesos<IdIndicador> | null;
  pesosManuaisAcoes: Pesos<IdIndicadorAcao> | null;
  pesosManuaisAcoesEua: Pesos<IdIndicadorAcao> | null;
  simuladorAcoes: ConfiguracaoSimulador;
  simuladorAcoesEua: ConfiguracaoSimulador;
  pesosManuaisEtfs: Pesos<IdIndicadorEtf> | null;
  simuladorEtfs: ConfiguracaoSimulador;
  pesosManuaisEtfsEua: Pesos<IdIndicadorEtf> | null;
  simuladorEtfsEua: ConfiguracaoSimulador;
  fiis: AcaoSelecionada[];
  pesosManuaisFiis: Pesos<IdIndicadorFii> | null;
  simuladorFiis: ConfiguracaoSimulador;
}

const ABAS: readonly Aba[] = ["renda-fixa", "acoes", "acoes-eua", "fiis", "etfs"];
const INDICADORES_FIIS: readonly IdIndicadorFii[] = [
  "rendimento", "preco", "estabilidade", "custo", "liquidez", "patrimonio",
];
const MERCADOS_ETFS: readonly MercadoDeEtfs[] = ["br", "eua"];
const INDICADORES_ETFS: readonly IdIndicadorEtf[] = ["custo", "liquidez", "patrimonio"];
const MODOS_DIVISAO: readonly ModoDivisao[] = ["iguais", "nota", "manual"];
const TIPOS: readonly TipoOferta[] = ["CDB", "LCI", "LCA", "Tesouro"];
const INDEXADORES: readonly Indexador[] = ["pos", "pre", "ipca", "selic"];
const FLUXOS: readonly FluxoTesouro[] = ["unico", "semestral", "renda", "educa"];
const REINVESTIMENTOS: readonly Reinvestimento[] = ["taxa", "selic", "parado"];
const LIQUIDEZES: readonly TipoLiquidez[] = ["diaria", "carencia", "vencimento"];
const PERFIS: readonly Perfil[] = ["conservador", "moderado", "arrojado"];
const RATINGS: readonly Rating[] = [
  "AAA", "AA", "A", "BBB", "BB", "B", "CCC", "CC", "C", "nao_informado",
];
const INDICADORES: readonly IdIndicador[] = [
  "rentabilidade", "seguranca", "liquidez", "aderencia", "acessibilidade",
];
const INDICADORES_ACOES: readonly IdIndicadorAcao[] = [
  "rentabilidade", "preco", "endividamento", "dividendos", "liquidez",
];

type Bruto = Record<string, unknown>;

function ehObjeto(valor: unknown): valor is Bruto {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function numero(valor: unknown, padrao: number, min = -Infinity, max = Infinity): number {
  return typeof valor === "number" && Number.isFinite(valor)
    ? Math.min(max, Math.max(min, valor))
    : padrao;
}

function opcao<T extends string>(valor: unknown, opcoes: readonly T[], padrao: T): T {
  return opcoes.includes(valor as T) ? (valor as T) : padrao;
}

function ehDataISO(valor: unknown): valor is string {
  return typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor);
}

function sanitizarPrazo(bruto: unknown): PrazoOferta {
  if (ehObjeto(bruto) && bruto.tipo === "data" && ehDataISO(bruto.data)) {
    return { tipo: "data", data: bruto.data };
  }
  const meses = ehObjeto(bruto) ? numero(bruto.meses, 12, 1, 600) : 12;
  return { tipo: "meses", meses: Math.round(meses) };
}

/** Valida dados vindos de fora (URL, arquivo, armazenamento). Null se não forem uma oferta. */
export function sanitizarOferta(bruto: unknown, indice: number): Oferta | null {
  if (!ehObjeto(bruto)) return null;
  if (typeof bruto.nome !== "string" || typeof bruto.instituicao !== "string") return null;
  const tipo = opcao(bruto.tipo, TIPOS, "CDB");
  const indexador = opcao(bruto.indexador, INDEXADORES, "pos");
  return {
    id: typeof bruto.id === "string" && bruto.id ? bruto.id.slice(0, 64) : novoId(),
    cor: Math.round(numero(bruto.cor, indice, 0, MAX_OFERTAS - 1)),
    nome: bruto.nome.slice(0, 80),
    instituicao: bruto.instituicao.slice(0, 80),
    tipo,
    // Selic só no Tesouro, e o Tesouro não tem título em % do CDI.
    indexador: indexadorDoTipo(tipo, indexador),
    taxa: numero(bruto.taxa, 100, 0, 1000),
    prazo: sanitizarPrazo(bruto.prazo),
    liquidez: opcao(bruto.liquidez, LIQUIDEZES, "vencimento"),
    carenciaMeses: Math.round(numero(bruto.carenciaMeses, 0, 0, 600)),
    aplicacaoMinima: numero(bruto.aplicacaoMinima, 0, 0),
    rating: opcao(bruto.rating, RATINGS, "nao_informado"),
    // Só aparece quando o título paga antes do vencimento: links antigos continuam iguais.
    ...(tipo === "Tesouro" && opcao(bruto.fluxo, FLUXOS, "unico") !== "unico"
      ? { fluxo: opcao(bruto.fluxo, FLUXOS, "unico") }
      : {}),
  };
}

/** Ajusta o indexador ao tipo: Selic só existe no Tesouro, e % do CDI só nos bancos. */
export function indexadorDoTipo(tipo: TipoOferta, indexador: Indexador): Indexador {
  if (tipo === "Tesouro") return indexador === "pos" ? "selic" : indexador;
  return indexador === "selic" ? "pos" : indexador;
}

export function novoId(): string {
  return `o-${Math.random().toString(36).slice(2, 10)}`;
}

/** Garante ids e cores únicos: a cor identifica a oferta em todos os gráficos. */
function sanitizarOfertas(lista: unknown): Oferta[] {
  if (!Array.isArray(lista)) return [];
  const ofertas = lista
    .slice(0, MAX_OFERTAS)
    .map(sanitizarOferta)
    .filter((oferta): oferta is Oferta => oferta !== null);
  const idsVistos = new Set<string>();
  const coresVistas = new Set<number>();
  for (const oferta of ofertas) {
    if (idsVistos.has(oferta.id)) oferta.id = novoId();
    idsVistos.add(oferta.id);
    if (coresVistas.has(oferta.cor)) oferta.cor = proximaCor(ofertas.filter((o) => o !== oferta));
    coresVistas.add(oferta.cor);
  }
  return ofertas;
}

export function proximaCor(ofertas: readonly Pick<Oferta, "cor">[]): number {
  const usadas = new Set(ofertas.map(({ cor }) => cor));
  for (let cor = 0; cor < MAX_OFERTAS; cor++) {
    if (!usadas.has(cor)) return cor;
  }
  return 0;
}

function sanitizarInvestidor(bruto: unknown): Investidor {
  const dados = ehObjeto(bruto) ? bruto : {};
  return {
    valor: numero(dados.valor, INVESTIDOR_PADRAO.valor, 1),
    horizonteMeses: Math.round(numero(dados.horizonteMeses, INVESTIDOR_PADRAO.horizonteMeses, 1, 360)),
    precisaLiquidez: dados.precisaLiquidez === true,
    perfil: opcao(dados.perfil, PERFIS, "moderado"),
    somarExposicao: dados.somarExposicao !== false,
    aporteMensal: numero(dados.aporteMensal, 0, 0),
  };
}

function sanitizarCurva(bruto: unknown, padrao: CurvaAnual[]): CurvaAnual[] {
  if (!Array.isArray(bruto)) return padrao;
  const curva = bruto.filter(ehObjeto).map(({ ano, valor }) => ({
    ano: numero(ano, 0),
    valor: numero(valor, 0, -50, 100),
  }));
  return curva.length > 0 ? curva : padrao;
}

function sanitizarPremissas(bruto: unknown): Premissas {
  const p = PREMISSAS_PADRAO;
  const dados = ehObjeto(bruto) ? bruto : {};
  return {
    cdiAtual: numero(dados.cdiAtual, p.cdiAtual, 0, 100),
    selicAtual: numero(dados.selicAtual, p.selicAtual, 0, 100),
    cdiProjetado: numero(dados.cdiProjetado, p.cdiProjetado, 0, 100),
    ipcaProjetado: numero(dados.ipcaProjetado, p.ipcaProjetado, -10, 100),
    ipca12Meses: numero(dados.ipca12Meses, p.ipca12Meses, -10, 100),
    projecaoAutomatica: dados.projecaoAutomatica !== false,
    reinvestimento: opcao(dados.reinvestimento, REINVESTIMENTOS, p.reinvestimento),
    selicFimDeAno: sanitizarCurva(dados.selicFimDeAno, p.selicFimDeAno),
    ipcaAnual: sanitizarCurva(dados.ipcaAnual, p.ipcaAnual),
    origem: dados.origem === "bcb" ? "bcb" : "padrao",
    atualizadoEm: ehDataISO(dados.atualizadoEm) ? dados.atualizadoEm : p.atualizadoEm,
    dataFocus: ehDataISO(dados.dataFocus) ? dados.dataFocus : p.dataFocus,
  };
}

function sanitizarPesos<Id extends string>(bruto: unknown, ids: readonly Id[]): Pesos<Id> | null {
  if (!ehObjeto(bruto)) return null;
  return Object.fromEntries(ids.map((id) => [id, numero(bruto[id], 0, 0, 100)])) as Pesos<Id>;
}

const RX_TICKER_BR = /^[A-Z0-9]{4,6}$/;
const RX_TICKER_EUA = /^[A-Z][A-Z0-9-]{0,6}$/;

function sanitizarAcoes(
  bruto: unknown,
  padrao: AcaoSelecionada[],
  formato: RegExp,
): AcaoSelecionada[] {
  if (!Array.isArray(bruto)) return padrao;
  const selecao: AcaoSelecionada[] = [];
  for (const item of bruto.slice(0, MAX_OFERTAS)) {
    if (!ehObjeto(item) || typeof item.ticker !== "string") continue;
    const ticker = item.ticker.toUpperCase();
    if (!formato.test(ticker) || selecao.some((a) => a.ticker === ticker)) continue;
    const cor = Math.round(numero(item.cor, selecao.length, 0, MAX_OFERTAS - 1));
    selecao.push({
      ticker,
      cor: selecao.some((a) => a.cor === cor) ? proximaCor(selecao) : cor,
    });
  }
  return selecao;
}

function sanitizarPrecos(bruto: unknown, selecao: readonly AcaoSelecionada[]) {
  if (!ehObjeto(bruto)) return {};
  return Object.fromEntries(
    selecao.flatMap(({ ticker }) => {
      const preco = numero(bruto[ticker], 0, 0, 10_000_000);
      return preco > 0 ? [[ticker, preco]] : [];
    }),
  );
}

function sanitizarSimulador(
  bruto: unknown,
  selecao: readonly AcaoSelecionada[],
): ConfiguracaoSimulador {
  const p = SIMULADOR_PADRAO;
  const dados = ehObjeto(bruto) ? bruto : {};
  const variacoes = ehObjeto(dados.variacoes) ? dados.variacoes : {};
  const percentuais = ehObjeto(dados.percentuais) ? dados.percentuais : {};
  return {
    modo: opcao(dados.modo, MODOS_DIVISAO, p.modo),
    percentuais: Object.fromEntries(
      selecao.flatMap(({ ticker }) =>
        typeof percentuais[ticker] === "number"
          ? [[ticker, numero(percentuais[ticker], 0, 0, 100)]]
          : [],
      ),
    ),
    variacoes: {
      pessimista: numero(variacoes.pessimista, p.variacoes.pessimista, -100, 1_000),
      base: numero(variacoes.base, p.variacoes.base, -100, 1_000),
      otimista: numero(variacoes.otimista, p.variacoes.otimista, -100, 1_000),
    },
    variacaoDolar: numero(dados.variacaoDolar, p.variacaoDolar, -90, 500),
  };
}

export function sanitizarEstado(bruto: unknown): EstadoComparador | null {
  if (!ehObjeto(bruto)) return null;
  const acoes = sanitizarAcoes(bruto.acoes, ACOES_PADRAO, RX_TICKER_BR);
  const acoesEua = sanitizarAcoes(bruto.acoesEua, ACOES_EUA_PADRAO, RX_TICKER_EUA);
  const etfs = sanitizarAcoes(bruto.etfs, ETFS_PADRAO, RX_TICKER_BR);
  const etfsEua = sanitizarAcoes(bruto.etfsEua, ETFS_EUA_PADRAO, RX_TICKER_EUA);
  const fiis = sanitizarAcoes(bruto.fiis, FIIS_PADRAO, RX_TICKER_BR);
  return {
    aba: opcao(bruto.aba, ABAS, "renda-fixa"),
    acoes,
    acoesEua,
    mercadoEtfs: opcao(bruto.mercadoEtfs, MERCADOS_ETFS, "br"),
    etfs,
    etfsEua,
    precosEua: sanitizarPrecos(bruto.precosEua, acoesEua),
    investidor: sanitizarInvestidor(bruto.investidor),
    premissas: sanitizarPremissas(bruto.premissas),
    ofertas: sanitizarOfertas(bruto.ofertas),
    pesosManuais: sanitizarPesos(bruto.pesosManuais, INDICADORES),
    pesosManuaisAcoes: sanitizarPesos(bruto.pesosManuaisAcoes, INDICADORES_ACOES),
    pesosManuaisAcoesEua: sanitizarPesos(bruto.pesosManuaisAcoesEua, INDICADORES_ACOES),
    simuladorAcoes: sanitizarSimulador(bruto.simuladorAcoes, acoes),
    simuladorAcoesEua: sanitizarSimulador(bruto.simuladorAcoesEua, acoesEua),
    pesosManuaisEtfs: sanitizarPesos(bruto.pesosManuaisEtfs, INDICADORES_ETFS),
    simuladorEtfs: sanitizarSimulador(bruto.simuladorEtfs, etfs),
    pesosManuaisEtfsEua: sanitizarPesos(bruto.pesosManuaisEtfsEua, INDICADORES_ETFS),
    simuladorEtfsEua: sanitizarSimulador(bruto.simuladorEtfsEua, etfsEua),
    fiis,
    pesosManuaisFiis: sanitizarPesos(bruto.pesosManuaisFiis, INDICADORES_FIIS),
    simuladorFiis: sanitizarSimulador(bruto.simuladorFiis, fiis),
  };
}

export function codificarEstado(estado: EstadoComparador): string {
  const bytes = new TextEncoder().encode(JSON.stringify(estado));
  let binario = "";
  for (const byte of bytes) binario += String.fromCharCode(byte);
  return btoa(binario).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodificarEstado(texto: string): EstadoComparador | null {
  try {
    const binario = atob(texto.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(binario, (letra) => letra.charCodeAt(0));
    return sanitizarEstado(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
}

export function exportarOfertas(ofertas: readonly Oferta[]): string {
  return JSON.stringify({ versao: 1, ofertas }, null, 2);
}

/** Aceita `{ ofertas: [...] }` ou uma lista direta. Lança erro com mensagem amigável. */
export function importarOfertas(texto: string): Oferta[] {
  let dados: unknown;
  try {
    dados = JSON.parse(texto);
  } catch {
    throw new Error("O arquivo não é um JSON válido.");
  }
  const lista = Array.isArray(dados) ? dados : ehObjeto(dados) ? dados.ofertas : null;
  const ofertas = sanitizarOfertas(lista);
  if (ofertas.length === 0) throw new Error("Nenhuma oferta válida encontrada no arquivo.");
  return ofertas;
}

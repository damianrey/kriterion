import type { Classificacao } from "@/lib/engine/types";

/** Classes que podem entrar na carteira. Renda fixa fica de fora: a nota não muda sozinha. */
export type ClasseCarteira = "acoes" | "acoes-eua" | "fiis" | "etfs" | "etfs-eua";

export const CLASSES_CARTEIRA: readonly ClasseCarteira[] = ["acoes", "acoes-eua", "fiis", "etfs", "etfs-eua"];

export const ROTULO_CLASSE: Record<ClasseCarteira, string> = {
  acoes: "Ações",
  "acoes-eua": "Ações dos EUA",
  fiis: "FIIs",
  etfs: "ETFs",
  "etfs-eua": "ETFs dos EUA",
};

export interface ItemCarteira {
  classe: ClasseCarteira;
  ticker: string;
}

/** O que importa acompanhar de um ativo entre uma visita e outra. */
export interface RetratoAtivo {
  nota: number;
  classificacao: Classificacao;
  redFlags: string[];
  /** Dividend yield em %, onde existe. */
  dy: number | null;
  /** Data ISO do retrato. */
  data: string;
}

export interface Carteira {
  itens: ItemCarteira[];
  /** Último retrato visto, por chaveDoItem. */
  retrato: Record<string, RetratoAtivo>;
}

export const CARTEIRA_VAZIA: Carteira = { itens: [], retrato: {} };

/** Limite de ativos, para a conta da carteira continuar rápida no celular. */
export const MAX_ITENS_CARTEIRA = 40;

const RX_TICKER: Record<ClasseCarteira, RegExp> = {
  acoes: /^[A-Z0-9]{4,6}$/,
  fiis: /^[A-Z0-9]{4,6}$/,
  etfs: /^[A-Z0-9]{4,6}$/,
  "acoes-eua": /^[A-Z][A-Z0-9-]{0,6}$/,
  "etfs-eua": /^[A-Z][A-Z0-9-]{0,6}$/,
};

const CLASSIFICACOES: readonly Classificacao[] = ["destaque", "neutro", "atencao"];
const RX_DATA = /^\d{4}-\d{2}-\d{2}$/;

export const chaveDoItem = ({ classe, ticker }: ItemCarteira) => `${classe}:${ticker}`;

const ehObjeto = (valor: unknown): valor is Record<string, unknown> =>
  typeof valor === "object" && valor !== null && !Array.isArray(valor);

function sanitizarItem(bruto: unknown): ItemCarteira | null {
  if (!ehObjeto(bruto)) return null;
  const { classe, ticker } = bruto;
  if (typeof classe !== "string" || !CLASSES_CARTEIRA.includes(classe as ClasseCarteira)) return null;
  if (typeof ticker !== "string" || !RX_TICKER[classe as ClasseCarteira].test(ticker)) return null;
  return { classe: classe as ClasseCarteira, ticker };
}

function sanitizarRetrato(bruto: unknown): RetratoAtivo | null {
  if (!ehObjeto(bruto)) return null;
  const { nota, classificacao, redFlags, dy, data } = bruto;
  if (typeof nota !== "number" || !Number.isFinite(nota)) return null;
  if (!CLASSIFICACOES.includes(classificacao as Classificacao)) return null;
  if (!Array.isArray(redFlags) || !redFlags.every((id) => typeof id === "string")) return null;
  if (dy !== null && (typeof dy !== "number" || !Number.isFinite(dy))) return null;
  if (typeof data !== "string" || !RX_DATA.test(data)) return null;
  return { nota, classificacao: classificacao as Classificacao, redFlags: redFlags as string[], dy, data };
}

/** Lê a carteira guardada no aparelho; o que não for reconhecido é descartado. */
export function sanitizarCarteira(bruto: unknown): Carteira {
  if (!ehObjeto(bruto)) return CARTEIRA_VAZIA;
  const vistos = new Set<string>();
  const itens = (Array.isArray(bruto.itens) ? bruto.itens : [])
    .map(sanitizarItem)
    .filter((item): item is ItemCarteira => {
      if (!item || vistos.has(chaveDoItem(item))) return false;
      vistos.add(chaveDoItem(item));
      return true;
    })
    .slice(0, MAX_ITENS_CARTEIRA);
  const retrato: Record<string, RetratoAtivo> = {};
  if (ehObjeto(bruto.retrato)) {
    for (const item of itens) {
      const salvo = sanitizarRetrato(bruto.retrato[chaveDoItem(item)]);
      if (salvo) retrato[chaveDoItem(item)] = salvo;
    }
  }
  return { itens, retrato };
}

export function estaNaCarteira(carteira: Carteira, item: ItemCarteira): boolean {
  return carteira.itens.some((atual) => chaveDoItem(atual) === chaveDoItem(item));
}

/** Põe ou tira o ativo da carteira. Ao tirar, o retrato dele também sai. */
export function alternarItem(carteira: Carteira, item: ItemCarteira): Carteira {
  const chave = chaveDoItem(item);
  if (estaNaCarteira(carteira, item)) {
    const retrato = Object.fromEntries(Object.entries(carteira.retrato).filter(([outra]) => outra !== chave));
    return { itens: carteira.itens.filter((atual) => chaveDoItem(atual) !== chave), retrato };
  }
  if (carteira.itens.length >= MAX_ITENS_CARTEIRA) return carteira;
  return { ...carteira, itens: [...carteira.itens, item] };
}

export function retratar(
  pontuacao: { nota: number; classificacao: Classificacao; redFlags: readonly { id: string }[] },
  dy: number | null,
  data: string,
): RetratoAtivo {
  return {
    nota: pontuacao.nota,
    classificacao: pontuacao.classificacao,
    redFlags: pontuacao.redFlags.map(({ id }) => id).sort(),
    dy: dy === null ? null : Math.round(dy * 100) / 100,
    data,
  };
}

export type TipoMudanca =
  | "sumiu-da-base"
  | "rebaixado"
  | "nova-red-flag"
  | "dy-caiu"
  | "nota-caiu"
  | "promovido"
  | "red-flag-resolvida"
  | "nota-subiu";

export interface MudancaAtivo extends ItemCarteira {
  tipo: TipoMudanca;
  severidade: "critico" | "aviso" | "info";
  mensagem: string;
}

/** Variação de nota que vale avisar, mesmo sem mudar de faixa. */
export const VARIACAO_NOTA_RELEVANTE = 10;
/** Queda relativa do dividend yield que vale avisar. */
export const QUEDA_DY_RELEVANTE = 0.2;

const ORDEM_SEVERIDADE = { critico: 0, aviso: 1, info: 2 } as const;
const NIVEL: Record<Classificacao, number> = { atencao: 0, neutro: 1, destaque: 2 };
const NOME_FAIXA: Record<Classificacao, string> = { destaque: "Destaque", neutro: "Neutro", atencao: "Atenção" };

/**
 * O que mudou desde o último retrato visto. Ativo sem retrato anterior não gera aviso: é a
 * primeira vez que aparece. Retrato atual null significa que o ativo saiu da base.
 */
export function compararRetratos(
  itens: readonly ItemCarteira[],
  antes: Readonly<Record<string, RetratoAtivo>>,
  depois: Readonly<Record<string, RetratoAtivo | null>>,
): MudancaAtivo[] {
  const mudancas: MudancaAtivo[] = [];
  for (const item of itens) {
    const chave = chaveDoItem(item);
    const anterior = antes[chave];
    if (!anterior || !(chave in depois)) continue;
    const atual = depois[chave];
    const avisar = (tipo: TipoMudanca, severidade: MudancaAtivo["severidade"], mensagem: string) =>
      mudancas.push({ ...item, tipo, severidade, mensagem });
    if (atual === null) {
      avisar("sumiu-da-base", "aviso", "Saiu da base de dados: pode ter deixado de ser negociado ou ficado sem dados recentes.");
      continue;
    }
    const novas = atual.redFlags.filter((id) => !anterior.redFlags.includes(id));
    const resolvidas = anterior.redFlags.filter((id) => !atual.redFlags.includes(id));
    if (novas.length > 0) avisar("nova-red-flag", "critico", novas.length === 1 ? "Ganhou um alerta importante." : `Ganhou ${novas.length} alertas importantes.`);
    if (resolvidas.length > 0) avisar("red-flag-resolvida", "info", resolvidas.length === 1 ? "Um alerta importante deixou de valer." : `${resolvidas.length} alertas importantes deixaram de valer.`);
    const diferenca = atual.nota - anterior.nota;
    const faixa = `de ${NOME_FAIXA[anterior.classificacao]} para ${NOME_FAIXA[atual.classificacao]} (nota ${anterior.nota} → ${atual.nota})`;
    if (NIVEL[atual.classificacao] < NIVEL[anterior.classificacao]) avisar("rebaixado", "aviso", `Caiu ${faixa}.`);
    else if (NIVEL[atual.classificacao] > NIVEL[anterior.classificacao]) avisar("promovido", "info", `Subiu ${faixa}.`);
    else if (diferenca <= -VARIACAO_NOTA_RELEVANTE) avisar("nota-caiu", "aviso", `Nota caiu de ${anterior.nota} para ${atual.nota}.`);
    else if (diferenca >= VARIACAO_NOTA_RELEVANTE) avisar("nota-subiu", "info", `Nota subiu de ${anterior.nota} para ${atual.nota}.`);
    if (anterior.dy !== null && atual.dy !== null && anterior.dy > 0 && atual.dy < anterior.dy * (1 - QUEDA_DY_RELEVANTE)) {
      const fmt = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
      avisar("dy-caiu", "aviso", `Dividend yield caiu de ${fmt(anterior.dy)}% para ${fmt(atual.dy)}%.`);
    }
  }
  return mudancas.sort((a, b) => ORDEM_SEVERIDADE[a.severidade] - ORDEM_SEVERIDADE[b.severidade]);
}

/**
 * Retrato a guardar depois de mostrar as mudanças: o atual de cada ativo ainda na base, e o
 * anterior dos que não foram calculados (base que não carregou).
 */
export function novoRetrato(
  itens: readonly ItemCarteira[],
  antes: Readonly<Record<string, RetratoAtivo>>,
  depois: Readonly<Record<string, RetratoAtivo | null>>,
): Record<string, RetratoAtivo> {
  const retrato: Record<string, RetratoAtivo> = {};
  for (const item of itens) {
    const chave = chaveDoItem(item);
    const atual = chave in depois ? depois[chave] : antes[chave];
    if (atual) retrato[chave] = atual;
  }
  return retrato;
}

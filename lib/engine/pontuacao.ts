import type {
  Classificacao,
  ConfiguracaoClasse,
  Indicador,
  Perfil,
  Pesos,
  RegraNormalizacao,
  ResultadoPontuacao,
} from "./types";

function limitar(valor: number, min = 0, max = 100): number {
  return Math.min(max, Math.max(min, valor));
}

/** Converte um valor bruto para a escala 0–100 conforme a regra do indicador. */
export function normalizar(valor: number, regra: RegraNormalizacao): number {
  switch (regra.tipo) {
    case "direta":
      return limitar(valor);
    case "linear": {
      if (regra.max === regra.min) return valor >= regra.max ? 100 : 0;
      return limitar(((valor - regra.min) / (regra.max - regra.min)) * 100);
    }
    case "pontos": {
      const { pontos } = regra;
      if (valor <= pontos[0][0]) return limitar(pontos[0][1]);
      for (let i = 1; i < pontos.length; i++) {
        const [x1, y1] = pontos[i];
        if (valor <= x1) {
          const [x0, y0] = pontos[i - 1];
          return limitar(y0 + ((valor - x0) / (x1 - x0)) * (y1 - y0));
        }
      }
      return limitar(pontos[pontos.length - 1][1]);
    }
  }
}

/** Reescala os pesos para que somem 1. Soma zero vira pesos iguais. */
export function normalizarPesos<Id extends string>(pesos: Pesos<Id>): Pesos<Id> {
  const ids = Object.keys(pesos) as Id[];
  const soma = ids.reduce((total, id) => total + Math.max(0, pesos[id]), 0);
  return Object.fromEntries(
    ids.map((id) => [id, soma > 0 ? Math.max(0, pesos[id]) / soma : 1 / ids.length]),
  ) as Pesos<Id>;
}

/**
 * Fixa o peso de um indicador (em %) e redistribui o restante entre os demais,
 * mantendo a proporção entre eles.
 */
function fixarPeso<Id extends string>(pesos: Pesos<Id>, indicador: Id, peso: number): Pesos<Id> {
  const base = normalizarPesos(pesos);
  const alvo = limitar(peso) / 100;
  const restoAtual = 1 - base[indicador];
  const ids = Object.keys(base) as Id[];
  return Object.fromEntries(
    ids.map((id) => [
      id,
      id === indicador ? alvo : restoAtual > 0 ? (base[id] / restoAtual) * (1 - alvo) : 0,
    ]),
  ) as Pesos<Id>;
}

export interface OpcoesPesos<Id extends string> {
  perfil: Perfil;
  /** Condições ativas, por exemplo `["precisaLiquidez"]`. */
  condicoes?: readonly string[];
  /** Pesos escolhidos à mão; quando presentes, substituem perfil e ajustes. */
  manuais?: Partial<Pesos<Id>> | null;
}

/** Devolve os pesos efetivos (fração de 0 a 1, somando 1). */
export function resolverPesos<Ctx, Id extends string>(
  config: ConfiguracaoClasse<Ctx, Id>,
  { perfil, condicoes = [], manuais }: OpcoesPesos<Id>,
): Pesos<Id> {
  if (manuais) {
    const completos = Object.fromEntries(
      config.indicadores.map(({ id }) => [id, manuais[id] ?? 0]),
    ) as Pesos<Id>;
    return normalizarPesos(completos);
  }
  let pesos = normalizarPesos(config.pesosPorPerfil[perfil]);
  for (const ajuste of config.ajustesDePeso) {
    if (condicoes.includes(ajuste.condicao)) {
      pesos = fixarPeso(pesos, ajuste.indicador, ajuste.peso);
    }
  }
  return pesos;
}

export function classificar<Ctx, Id extends string>(
  nota: number,
  config: ConfiguracaoClasse<Ctx, Id>,
): Classificacao {
  const faixa = config.faixas.find(({ notaMinima }) => nota >= notaMinima);
  return (faixa ?? config.faixas[config.faixas.length - 1]).classificacao;
}

export interface EntradaPontuacao<Ctx, Id extends string> {
  config: ConfiguracaoClasse<Ctx, Id>;
  indicadores: ReadonlyArray<Indicador<Id>>;
  pesos: Pesos<Id>;
  contexto: Ctx;
}

/** Combina indicadores, pesos e red flags em uma nota de 0 a 100. */
export function pontuar<Ctx, Id extends string>({
  config,
  indicadores,
  pesos,
  contexto,
}: EntradaPontuacao<Ctx, Id>): ResultadoPontuacao<Id> {
  const contribuicoes = config.indicadores.map((definicao) => {
    const indicador = indicadores.find(({ id }) => id === definicao.id);
    if (!indicador) throw new Error(`Indicador ausente: ${definicao.id}`);
    const notaNormalizada = normalizar(
      indicador.valor,
      indicador.normalizacao ?? definicao.normalizacao,
    );
    const peso = pesos[definicao.id];
    return {
      id: definicao.id,
      rotulo: definicao.rotulo,
      valor: indicador.valor,
      valorTexto: indicador.valorTexto,
      notaNormalizada,
      peso,
      pontos: notaNormalizada * peso,
    };
  });

  const redFlags = config.redFlags
    .filter((regra) => regra.ativa(contexto))
    .map((regra) => ({ id: regra.id, mensagem: regra.mensagem(contexto) }));

  const notaSemLimite = contribuicoes.reduce((total, { pontos }) => total + pontos, 0);
  const notaArredondada = Math.round(notaSemLimite);
  const nota =
    redFlags.length > 0
      ? Math.min(notaArredondada, config.notaMaximaComRedFlag)
      : notaArredondada;

  return {
    nota,
    notaSemLimite,
    classificacao: classificar(nota, config),
    limitadaPorRedFlag: nota < notaArredondada,
    redFlags,
    contribuicoes,
  };
}

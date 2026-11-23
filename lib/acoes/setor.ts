import type { GrupoSetor } from "../../config/setores-acoes";
import { mediana } from "../estatistica";
import { calcularMetricas } from "./comparacao";
import type { FundamentosAcao, MetricasAcao } from "./types";

export type CampoMediana = "pl" | "pvp" | "roe" | "margemLiquida" | "dividendYield" | "dividaLiquidaEbit";

export interface MedianasSetor {
  /** Setor da CVM ou da SEC; com poucas empresas, o grupo de setores. */
  rotulo: string;
  empresas: number;
  valores: Record<CampoMediana, number | null>;
}

/** Com menos empresas que isso, a mediana do setor oscila demais: usa o grupo de setores. */
export const MINIMO_EMPRESAS_SETOR = 5;

/**
 * Valores fora destas faixas são quase sempre lucro ou patrimônio passageiro e distorceriam a
 * referência; ficam fora da mediana, não da comparação.
 */
const LIMITES: Record<CampoMediana, readonly [number, number]> = {
  pl: [0, 100],
  pvp: [0, 30],
  roe: [-100, 100],
  margemLiquida: [-100, 100],
  dividendYield: [0, 30],
  dividaLiquidaEbit: [0, 30],
};

const CAMPOS = Object.keys(LIMITES) as CampoMediana[];

function valorDoCampo(campo: CampoMediana, m: MetricasAcao, acao: FundamentosAcao): number | null {
  // Empresa com caixa líquido entra com dívida zero, como na tabela.
  if (campo === "dividaLiquidaEbit") {
    return acao.dividaLiquida === null ? null : m.caixaLiquido ? 0 : m.dividaLiquidaEbit;
  }
  return m[campo];
}

function calcularMedianas(rotulo: string, itens: readonly { acao: FundamentosAcao; m: MetricasAcao }[]): MedianasSetor {
  const valores = Object.fromEntries(
    CAMPOS.map((campo) => {
      const [minimo, maximo] = LIMITES[campo];
      const validos = itens
        .map(({ acao, m }) => valorDoCampo(campo, m, acao))
        .filter((valor): valor is number => valor !== null && valor >= minimo && valor <= maximo);
      return [campo, validos.length >= MINIMO_EMPRESAS_SETOR ? mediana(validos) : null];
    }),
  ) as Record<CampoMediana, number | null>;
  return { rotulo, empresas: itens.length, valores };
}

/**
 * Medianas dos múltiplos por setor, para comparar a ação com as parecidas. Cada empresa conta uma
 * vez (a classe de ação mais negociada), e só entram as com o volume mínimo por pregão.
 * Setores com menos de 5 empresas usam o grupo de setores da régua.
 */
export function medianasPorSetor(
  base: readonly FundamentosAcao[],
  grupoDoSetor: (setor: string) => GrupoSetor,
  volumeMinimo = 0,
): (setor: string) => MedianasSetor {
  const porEmpresa = new Map<string, FundamentosAcao>();
  for (const acao of base) {
    if (acao.volume < volumeMinimo) continue;
    const atual = porEmpresa.get(acao.nome);
    if (!atual || acao.volume > atual.volume) porEmpresa.set(acao.nome, acao);
  }
  const porSetor = new Map<string, { acao: FundamentosAcao; m: MetricasAcao }[]>();
  const porGrupo = new Map<string, { acao: FundamentosAcao; m: MetricasAcao }[]>();
  for (const acao of porEmpresa.values()) {
    const item = { acao, m: calcularMetricas(acao) };
    const grupo = grupoDoSetor(acao.setor).id;
    porSetor.set(acao.setor, [...(porSetor.get(acao.setor) ?? []), item]);
    porGrupo.set(grupo, [...(porGrupo.get(grupo) ?? []), item]);
  }
  const cache = new Map<string, MedianasSetor>();
  return (setor) => {
    const salvo = cache.get(setor);
    if (salvo) return salvo;
    const doSetor = porSetor.get(setor) ?? [];
    const grupo = grupoDoSetor(setor);
    const resultado =
      doSetor.length >= MINIMO_EMPRESAS_SETOR
        ? calcularMedianas(setor, doSetor)
        : grupo.id === "geral"
          ? calcularMedianas("mercado", [...porGrupo.values()].flat())
          : calcularMedianas(grupo.rotulo, porGrupo.get(grupo.id) ?? []);
    cache.set(setor, resultado);
    return resultado;
  };
}

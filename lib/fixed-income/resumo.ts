import { formatarMeses, formatarNumero, formatarPercentual } from "@/lib/format";
import type { Oferta, ResultadoOferta, TipoOferta } from "./types";

const ARTIGO: Record<TipoOferta, string> = { CDB: "O", LCI: "A", LCA: "A", Tesouro: "O" };

function denominacao({ tipo, instituicao, nome }: Oferta): string {
  // O nome do título já diz tudo: "Tesouro Selic 2031".
  if (tipo === "Tesouro") return nome;
  // "da XP" ou "do Nubank" dependem de gênero, que o nome não revela: "LCA XP" serve a todos.
  return /^banco\b/i.test(instituicao) ? `${tipo} do ${instituicao}` : `${tipo} ${instituicao}`;
}

function restricaoDeResgate(oferta: Oferta): string | null {
  if (oferta.liquidez === "diaria") return null;
  if (oferta.liquidez === "carencia") {
    return `só permite resgate após ${formatarMeses(oferta.carenciaMeses)}`;
  }
  return "só permite resgate no vencimento";
}

function fraseRentabilidade({ oferta, simulacao }: ResultadoOferta): string {
  const equivalente = `${formatarNumero(simulacao.cdbEquivalentePctCdi, 0)}% do CDI`;
  const inicio = `${ARTIGO[oferta.tipo]} ${denominacao(oferta)}`;
  const principal =
    oferta.tipo === "CDB"
      ? `${inicio} tem a maior rentabilidade líquida, equivalente a ${equivalente} antes dos impostos`
      : `${inicio} rende o equivalente a um CDB de ${equivalente} e é a melhor opção líquida`;
  const restricao =
    restricaoDeResgate(oferta) ??
    (oferta.tipo === "Tesouro" &&
    oferta.indexador !== "selic" &&
    simulacao.situacao === "resgate_antecipado"
      ? "o valor no seu horizonte depende do preço de mercado na venda"
      : null);
  return restricao ? `${principal}, mas ${restricao}.` : `${principal}.`;
}

/** Resumo em texto gerado por regras, sem linguagem de recomendação. */
export function gerarResumo(
  resultados: readonly ResultadoOferta[],
  ranking: readonly string[],
): string[] {
  if (resultados.length === 0) return [];
  const porId = (id: string) => resultados.find(({ oferta }) => oferta.id === id)!;
  const frases: string[] = [];

  const resgataveis = resultados.filter(({ simulacao }) => simulacao.situacao !== "bloqueado");
  const candidatas = resgataveis.length > 0 ? resgataveis : [...resultados];
  const melhorLiquida = candidatas.reduce((melhor, atual) =>
    atual.simulacao.pctCdiLiquido > melhor.simulacao.pctCdiLiquido ? atual : melhor,
  );
  frases.push(fraseRentabilidade(melhorLiquida));

  const lider = porId(ranking[0]);
  if (lider.oferta.id !== melhorLiquida.oferta.id) {
    frases.push(
      `Na nota geral, ${lider.oferta.nome} lidera com ${lider.pontuacao.nota} pontos, pelo equilíbrio entre rentabilidade, segurança e liquidez.`,
    );
  }

  const melhorDiaria = resultados
    .filter(({ oferta }) => oferta.liquidez === "diaria")
    .sort((a, b) => b.simulacao.pctCdiLiquido - a.simulacao.pctCdiLiquido)[0];
  if (melhorDiaria && melhorDiaria.oferta.id !== melhorLiquida.oferta.id) {
    frases.push(
      `Com resgate diário, a melhor alternativa é ${melhorDiaria.oferta.nome}, com ${formatarPercentual(melhorDiaria.simulacao.pctCdiLiquido, 1)} do CDI líquido.`,
    );
  }

  const comRedFlag = resultados.filter(({ pontuacao }) => pontuacao.redFlags.length > 0);
  if (comRedFlag.length > 0) {
    const nomes = comRedFlag.map(({ oferta }) => oferta.nome).join(", ");
    frases.push(
      comRedFlag.length === 1
        ? `${nomes} tem nota limitada por um alerta importante.`
        : `${nomes} têm nota limitada por alertas importantes.`,
    );
  }
  return frases;
}

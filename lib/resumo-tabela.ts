export interface LinhaComparavel<R> {
  valor?: (resultado: R) => number | null;
  melhor?: "maior" | "menor";
}

/**
 * Resume a tabela em uma frase: quantas linhas cada opção lidera. Não usa pesos: quem quer saber
 * o que mais importa olha a nota. Linhas empatadas não contam para ninguém.
 */
export function resumirTabela<R>(
  linhas: readonly LinhaComparavel<R>[],
  resultados: readonly R[],
  nome: (resultado: R) => string,
  diferencaMinima = 0,
): string | null {
  const contagem = new Map(resultados.map((resultado) => [nome(resultado), 0]));
  let total = 0;
  for (const { valor, melhor } of linhas) {
    if (!valor || !melhor) continue;
    const presentes = resultados.flatMap((resultado) => {
      const numero = valor(resultado);
      return numero === null ? [] : [{ resultado, numero }];
    });
    if (presentes.length < 2) continue;
    const numeros = presentes.map(({ numero }) => numero);
    const maior = Math.max(...numeros);
    const menor = Math.min(...numeros);
    if (maior - menor <= diferencaMinima) continue;
    total++;
    const alvo = melhor === "maior" ? maior : menor;
    for (const { resultado, numero } of presentes) {
      if (numero !== alvo) continue;
      const chave = nome(resultado);
      contagem.set(chave, (contagem.get(chave) ?? 0) + 1);
    }
  }
  if (total === 0) return null;
  const partes = [...contagem]
    .filter(([, quantidade]) => quantidade > 0)
    .sort(([, a], [, b]) => b - a)
    .map(([chave, quantidade]) => `${chave} em ${quantidade}`);
  const plural = total === 1 ? "linha comparada" : "linhas comparadas";
  return `Melhor valor, nas ${total} ${plural}: ${partes.join(", ")}.`.replace("nas 1 ", "na 1 ");
}

/**
 * Esconde as linhas em que todas as opções mostram o mesmo texto: o que é igual não ajuda a
 * escolher. Linhas marcadas como fixas, como a nota, ficam sempre.
 */
export function soDiferencas<R, L extends { texto: (resultado: R) => string }>(
  linhas: readonly L[],
  resultados: readonly R[],
  fixa: (linha: L) => boolean = () => false,
): L[] {
  return linhas.filter(
    (linha) => fixa(linha) || new Set(resultados.map((resultado) => linha.texto(resultado))).size > 1,
  );
}

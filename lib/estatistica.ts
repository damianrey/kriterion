// Sem o alias "@/": este arquivo também é importado pelos scripts de atualização, fora do Next.

/** Mediana dos valores finitos; null sem nenhum. */
export function mediana(valores: readonly number[]): number | null {
  const ordenados = valores.filter(Number.isFinite).sort((a, b) => a - b);
  if (ordenados.length === 0) return null;
  const meio = Math.floor(ordenados.length / 2);
  return ordenados.length % 2 ? ordenados[meio] : (ordenados[meio - 1] + ordenados[meio]) / 2;
}

/**
 * Fração (0 a 1) dos pontos da série abaixo do valor; empates contam pela metade, para que o valor
 * igual a uma série constante fique em 0,5. Null com a série vazia.
 */
export function percentil(valor: number, serie: readonly number[]): number | null {
  const validos = serie.filter(Number.isFinite);
  if (validos.length === 0) return null;
  let abaixo = 0;
  let iguais = 0;
  for (const ponto of validos) {
    if (ponto < valor) abaixo++;
    else if (ponto === valor) iguais++;
  }
  return (abaixo + iguais / 2) / validos.length;
}

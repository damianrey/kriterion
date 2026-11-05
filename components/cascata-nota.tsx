import type { Contribuicao } from "@/lib/engine/types";
import { formatarNumero } from "@/lib/format";

const MARCAS = [0, 25, 50, 75, 100];
/** Cada barra começa um pouco depois da anterior: a soma aparece em menos de 0,6 s. */
const ATRASO_POR_BARRA_MS = 40;

/** Cresce da esquerda, depois das barras anteriores. "both" mantém a barra vazia até a vez dela. */
const crescer = (ordem: number) => ({
  transformOrigin: "left",
  animation: `barra-cresce 320ms var(--ease-ios) ${ordem * ATRASO_POR_BARRA_MS}ms both`,
});

/** Linhas de grade discretas, para ler a posição de cada barra na escala de 0 a 100. */
function Grade() {
  return (
    <>
      {MARCAS.slice(1, -1).map((marca) => (
        <span
          key={marca}
          aria-hidden
          className="absolute inset-y-0 w-px bg-border"
          style={{ left: `${marca}%` }}
        />
      ))}
    </>
  );
}

/**
 * Cascata da nota: cada indicador começa onde o anterior terminou, e a parte clara mostra o que
 * faltou para o máximo que o peso permite. A última barra é a soma.
 */
export function CascataNota({
  contribuicoes,
  notaSemLimite,
  limite,
  cor,
}: {
  contribuicoes: readonly Contribuicao[];
  notaSemLimite: number;
  /** Teto aplicado por alerta importante, quando houve. */
  limite: number | null;
  cor?: number;
}) {
  const corBarra = cor === undefined ? "var(--foreground)" : `var(--serie-${cor + 1})`;
  const linhas = contribuicoes.map((item, i) => ({
    ...item,
    inicio: contribuicoes.slice(0, i).reduce((soma, { pontos }) => soma + pontos, 0),
    maximo: item.peso * 100,
  }));

  return (
    <figure className="grid gap-2">
      <figcaption className="text-xs text-muted-foreground">
        Pontos por indicador. Cada barra começa onde a anterior terminou, e a parte clara é o que
        faltou para o máximo do peso.
      </figcaption>
      <ol className="numeros-tabulares grid gap-1 text-xs">
        {linhas.map(({ id, rotulo, inicio, pontos, maximo }, ordem) => (
          <li
            key={id}
            className="grid grid-cols-[minmax(0,7.5rem)_1fr_4.5rem] items-center gap-2 rounded-sm hover:bg-muted/50 sm:grid-cols-[minmax(0,10rem)_1fr_5rem]"
          >
            <span className="truncate" title={rotulo}>
              {rotulo}
            </span>
            <span aria-hidden className="relative h-4">
              <Grade />
              <span
                className="absolute inset-y-0 rounded-sm"
                style={{
                  left: `${inicio}%`,
                  width: `${maximo}%`,
                  backgroundColor: `color-mix(in srgb, ${corBarra} 22%, transparent)`,
                }}
              />
              <span
                className="absolute inset-y-0 rounded-sm"
                style={{
                  left: `${inicio}%`,
                  width: `${pontos}%`,
                  backgroundColor: corBarra,
                  ...crescer(ordem),
                }}
              />
            </span>
            <span className="text-right text-muted-foreground">
              <span className="font-medium text-foreground">{formatarNumero(pontos, 1)}</span> de{" "}
              {formatarNumero(maximo, 0)}
            </span>
          </li>
        ))}
        <li className="mt-1 grid grid-cols-[minmax(0,7.5rem)_1fr_4.5rem] items-center gap-2 border-t pt-2 font-medium sm:grid-cols-[minmax(0,10rem)_1fr_5rem]">
          <span>Soma</span>
          <span aria-hidden className="relative h-4">
            <Grade />
            <span
              className="absolute inset-y-0 left-0 rounded-sm"
              style={{
                width: `${notaSemLimite}%`,
                backgroundColor: corBarra,
                ...crescer(linhas.length),
              }}
            />
            {limite !== null ? (
              <span
                className="absolute -inset-y-1 w-0.5 bg-[var(--negativo)]"
                style={{ left: `${limite}%` }}
              />
            ) : null}
          </span>
          <span className="text-right">
            {formatarNumero(notaSemLimite, 1)}
            <span className="font-normal text-muted-foreground"> de 100</span>
          </span>
        </li>
        <li
          aria-hidden
          className="grid grid-cols-[minmax(0,7.5rem)_1fr_4.5rem] gap-2 text-[10px] text-muted-foreground sm:grid-cols-[minmax(0,10rem)_1fr_5rem]"
        >
          <span />
          <span className="relative h-3">
            {MARCAS.map((marca) => (
              <span
                key={marca}
                className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full"
                style={{ left: `${marca}%` }}
              >
                {marca}
              </span>
            ))}
          </span>
          <span />
        </li>
      </ol>
      {limite !== null ? (
        <p className="text-xs text-muted-foreground">
          A linha vermelha marca o teto de {limite} pontos aplicado pelo alerta importante.
        </p>
      ) : null}
    </figure>
  );
}

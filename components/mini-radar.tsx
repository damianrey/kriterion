import type { Contribuicao } from "@/lib/engine/types";

type Eixo = Pick<Contribuicao<string>, "id" | "rotulo" | "notaNormalizada" | "peso">;

const RAIO = 32;
const RAIO_LETRA = 42;

function ponto(indice: number, total: number, raio: number) {
  const angulo = -Math.PI / 2 + (indice * 2 * Math.PI) / total;
  return { x: raio * Math.cos(angulo), y: raio * Math.sin(angulo) };
}

function pontos(notas: readonly number[]) {
  return notas
    .map((nota, i) => {
      const { x, y } = ponto(i, notas.length, RAIO * (nota / 100));
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");
}

/** A letra de cada eixo é a inicial do indicador. A legenda fica abaixo dos cards. */
export function letraDoIndicador(rotulo: string): string {
  return rotulo.charAt(0).toUpperCase();
}

/** Texto para leitores de tela e para a dica do radar. */
export function descreverRadar(contribuicoes: readonly Eixo[]): string {
  return contribuicoes
    .map(({ rotulo, notaNormalizada, peso }) =>
      peso > 0 ? `${rotulo}: ${Math.round(notaNormalizada)} de 100` : `${rotulo}: não entra na nota`,
    )
    .join(", ");
}

const nomeCurto = (rotulo: string) => rotulo.replace(/ \(.*\)$/, "");

/** Com menos de três eixos o radar vira uma linha: uma barra por indicador mostra o mesmo. */
function BarrasDoPerfil({
  contribuicoes,
  corSerie,
  descricao,
  ticker,
  grande,
}: {
  contribuicoes: readonly Eixo[];
  corSerie: string;
  descricao: string;
  ticker: string;
  grande: boolean;
}) {
  const inicioBarra = grande ? 0 : 16;
  const larguraBarra = grande ? 184 : 80;
  const alturaLinha = grande ? 30 : 40;
  const topo = grande ? 0 : 50 - (contribuicoes.length * alturaLinha) / 2;
  return (
    <svg
      viewBox={grande ? `0 0 184 ${contribuicoes.length * alturaLinha}` : "0 0 100 100"}
      role="img"
      aria-label={`Perfil de ${ticker}. ${descricao}`}
      className={grande ? "mx-auto w-full max-w-sm" : "size-24 shrink-0"}
    >
      <title>{descricao}</title>
      {contribuicoes.map(({ id, rotulo, notaNormalizada }, i) => {
        const centro = topo + alturaLinha * (i + 0.5);
        const barraY = grande ? centro + 3 : centro - 5;
        return (
          <g key={id}>
            <text
              x={0}
              y={grande ? centro - 5 : centro}
              dominantBaseline="central"
              fontSize={grande ? 6.5 : 11.5}
              fill="var(--eixo)"
            >
              {grande
                ? `${nomeCurto(rotulo)} ${Math.round(notaNormalizada)}`
                : letraDoIndicador(rotulo)}
            </text>
            <rect
              x={inicioBarra}
              y={barraY}
              width={larguraBarra}
              height={10}
              rx={3}
              fill="var(--grade)"
              fillOpacity={0.35}
            />
            <rect
              x={inicioBarra}
              y={barraY}
              width={(larguraBarra * notaNormalizada) / 100}
              height={10}
              rx={3}
              fill={corSerie}
            />
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Uma forma por ação: sobrepostas num só radar, cinco formas ficam difíceis de separar. O card
 * mostra a versão pequena, e o detalhe da nota, a mesma forma com o nome e a nota de cada eixo.
 */
export function MiniRadar({
  ticker,
  cor,
  contribuicoes,
  grande = false,
}: {
  ticker: string;
  cor: number;
  contribuicoes: readonly Eixo[];
  grande?: boolean;
}) {
  const notas = contribuicoes.map(({ notaNormalizada }) => notaNormalizada);
  const corSerie = `var(--serie-${cor + 1})`;
  const descricao = descreverRadar(contribuicoes);
  if (contribuicoes.length < 3) {
    return (
      <BarrasDoPerfil
        contribuicoes={contribuicoes}
        corSerie={corSerie}
        descricao={descricao}
        ticker={ticker}
        grande={grande}
      />
    );
  }
  return (
    <svg
      viewBox={grande ? "-92 -54 184 108" : "-50 -50 100 100"}
      role="img"
      aria-label={`Perfil de ${ticker}. ${descricao}`}
      className={grande ? "mx-auto w-full max-w-sm" : "size-24 shrink-0"}
    >
      <title>{descricao}</title>
      {[0.5, 1].map((escala) => (
        <polygon
          key={escala}
          points={pontos(notas.map(() => escala * 100))}
          fill="none"
          stroke="var(--grade)"
        />
      ))}
      <polygon
        points={pontos(notas)}
        fill={corSerie}
        fillOpacity={0.25}
        stroke={corSerie}
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
      {contribuicoes.map(({ id, rotulo, notaNormalizada, peso }, i) => {
        const { x, y } = ponto(i, contribuicoes.length, RAIO_LETRA);
        const ancora = !grande || Math.abs(x) < 1 ? "middle" : x > 0 ? "start" : "end";
        return (
          <text
            key={id}
            x={x}
            y={y}
            textAnchor={ancora}
            dominantBaseline="central"
            fontSize={grande ? 6.5 : 11.5}
            fill="var(--eixo)"
            opacity={peso > 0 ? 1 : 0.6}
          >
            {grande
              ? `${nomeCurto(rotulo)} ${peso > 0 ? Math.round(notaNormalizada) : "n/a"}`
              : letraDoIndicador(rotulo)}
          </text>
        );
      })}
    </svg>
  );
}

/**
 * Regras dos gestos de toque, sem depender do DOM: os componentes medem o dedo e perguntam aqui
 * o que fazer. Os números seguem o comportamento dos apps do iPhone (Mail, Lembretes).
 */

export interface Ponto {
  x: number;
  y: number;
  /** Instante em ms. */
  t: number;
}

/** Movimento a partir do qual o gesto escolhe um eixo. Abaixo disso, ainda pode ser toque. */
export const LIMIAR_EIXO_PX = 8;
/** Segurar parado por este tempo levanta o item (menu ou arraste). */
export const TEMPO_SEGURAR_MS = 450;
/** Deslize que deixa o botão de ação à mostra. */
export const DESLIZE_REVELA_PX = 72;
/** Fração da largura que, solta, executa a ação sem precisar tocar no botão. */
export const FRACAO_EXECUTA = 0.55;
/** Velocidade de um deslize rápido (fling), em px/ms. */
export const VELOCIDADE_FLING = 0.5;

export type Gesto = "nenhum" | "rolagem" | "deslize" | "arraste";

/**
 * O que o dedo está fazendo. Com o item levantado (segurou parado), qualquer movimento vira
 * arraste. Senão, o eixo dominante decide entre deslize lateral e rolagem da página.
 */
export function decidirGesto(inicio: Ponto, atual: Ponto, levantado: boolean): Gesto {
  const dx = atual.x - inicio.x;
  const dy = atual.y - inicio.y;
  if (Math.hypot(dx, dy) < LIMIAR_EIXO_PX) return "nenhum";
  if (levantado) return "arraste";
  return Math.abs(dx) > Math.abs(dy) * 1.5 ? "deslize" : "rolagem";
}

export type ResultadoDeslize = "volta" | "revela" | "executa";

/**
 * Ao soltar um deslize: volta ao lugar, deixa a ação à mostra ou executa. `dx` é o deslocamento
 * com sinal; a direção não importa aqui, só a distância e a velocidade no mesmo sentido.
 */
export function resultadoDoDeslize(dx: number, largura: number, velocidade: number): ResultadoDeslize {
  const distancia = Math.abs(dx);
  const rapido = Math.sign(velocidade) === Math.sign(dx) && Math.abs(velocidade) > VELOCIDADE_FLING;
  if (distancia >= largura * FRACAO_EXECUTA || (rapido && distancia >= DESLIZE_REVELA_PX / 2)) return "executa";
  if (distancia >= DESLIZE_REVELA_PX) return "revela";
  return "volta";
}

/** Velocidade horizontal entre dois pontos, em px/ms. */
export function velocidadeX(anterior: Ponto, atual: Ponto): number {
  const dt = atual.t - anterior.t;
  return dt > 0 ? (atual.x - anterior.x) / dt : 0;
}

/**
 * Resistência além do limite, como a borda elástica do iOS: o item continua acompanhando o dedo,
 * mas cada vez menos.
 */
export function comResistencia(dx: number, limite: number): number {
  const distancia = Math.abs(dx);
  if (distancia <= limite) return dx;
  return Math.sign(dx) * (limite + (distancia - limite) * 0.35);
}

/** Lista com o item da posição `de` levado para `para`. Posições fora da lista não mudam nada. */
export function moverItem<T>(lista: readonly T[], de: number, para: number): T[] {
  if (de === para || de < 0 || de >= lista.length || para < 0 || para >= lista.length) return [...lista];
  const copia = [...lista];
  const [item] = copia.splice(de, 1);
  copia.splice(para, 0, item);
  return copia;
}

/**
 * Posição de destino de um item arrastado, pelo centro dele, dadas as caixas verticais dos itens
 * (em ordem, com o arrastado na posição original).
 */
export function posicaoDeDestino(
  caixas: readonly { topo: number; altura: number }[],
  de: number,
  deslocamentoY: number,
): number {
  if (de < 0 || de >= caixas.length) return de;
  const centro = caixas[de].topo + caixas[de].altura / 2 + deslocamentoY;
  let destino = de;
  for (let i = 0; i < caixas.length; i++) {
    const meio = caixas[i].topo + caixas[i].altura / 2;
    if (i < de && centro < meio) return i;
    if (i > de && centro > meio) destino = i;
  }
  return destino;
}

/** Puxar para atualizar: o quanto o indicador anda (com resistência) e se já armou. */
export const PUXAO_ARMA_PX = 70;

export function estadoDoPuxao(dy: number): { deslocamento: number; armado: boolean; progresso: number } {
  if (dy <= 0) return { deslocamento: 0, armado: false, progresso: 0 };
  const deslocamento = comResistencia(dy * 0.5, PUXAO_ARMA_PX);
  return {
    deslocamento,
    armado: deslocamento >= PUXAO_ARMA_PX,
    progresso: Math.min(1, deslocamento / PUXAO_ARMA_PX),
  };
}

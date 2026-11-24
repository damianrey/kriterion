/** Padrões curtos, parecidos com os toques do sistema: só um leve retorno, não um alarme. */
const PADROES: Record<"leve" | "confirmar" | "armar", number | number[]> = { leve: 8, confirmar: 14, armar: [6, 40, 6] };

/**
 * Vibra o aparelho, onde houver suporte (Android). No iPhone, o Safari não expõe vibração: o
 * retorno fica só no visual. Respeita quem pediu menos movimento.
 */
export function vibrar(tipo: keyof typeof PADROES): void {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  try {
    navigator.vibrate(PADROES[tipo]);
  } catch {
    // Alguns navegadores bloqueiam a vibração sem um toque recente: não é erro.
  }
}

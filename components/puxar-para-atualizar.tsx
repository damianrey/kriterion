"use client";

import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { estadoDoPuxao, LIMIAR_EIXO_PX } from "@/lib/gestos";
import { cn } from "@/lib/utils";
import { vibrar } from "@/lib/vibrar";
import { ID_PAINEL_PARAMETROS } from "./barra-navegacao";

/** Tempo mínimo girando: sem ele, uma atualização rápida parece não ter acontecido. */
const GIRO_MINIMO_MS = 600;

/**
 * Puxar a página para baixo, no topo, atualiza os dados, como nos apps de banco. Só em telas de
 * toque: no app instalado não há botão de recarregar do navegador.
 */
export function PuxarParaAtualizar({ onAtualizar }: { onAtualizar: () => Promise<unknown> }) {
  const indicador = useRef<HTMLDivElement>(null);
  const [atualizando, setAtualizando] = useState(false);
  const atualizar = useRef(onAtualizar);
  useEffect(() => {
    atualizar.current = onAtualizar;
  });

  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    let inicio: { x: number; y: number } | null = null;
    let puxando = false;
    let armado = false;
    let ocupado = false;

    const desenhar = (deslocamento: number, progresso: number, animar: boolean) => {
      const el = indicador.current;
      if (!el) return;
      el.style.transition = animar ? "transform 300ms var(--ease-ios), opacity 300ms" : "none";
      el.style.transform = `translate(-50%, ${deslocamento - 48}px) rotate(${progresso * 270}deg)`;
      el.style.opacity = String(Math.min(1, progresso * 1.5));
    };

    const aoTocar = (evento: TouchEvent) => {
      const alvo = evento.target as Element | null;
      if (ocupado || window.scrollY > 0 || evento.touches.length !== 1) return;
      // Janelas, folhas e o painel de ajustes têm a própria rolagem.
      if (alvo?.closest(`[role="dialog"], [data-sem-puxar], #${ID_PAINEL_PARAMETROS}`)) return;
      inicio = { x: evento.touches[0].clientX, y: evento.touches[0].clientY };
      puxando = false;
      armado = false;
    };

    const aoMover = (evento: TouchEvent) => {
      if (!inicio) return;
      const dx = evento.touches[0].clientX - inicio.x;
      const dy = evento.touches[0].clientY - inicio.y;
      if (!puxando) {
        if (Math.hypot(dx, dy) < LIMIAR_EIXO_PX) return;
        // Só um puxão para baixo, na vertical, com a página no topo.
        if (dy <= 0 || Math.abs(dx) > Math.abs(dy) || window.scrollY > 0) {
          inicio = null;
          return;
        }
        puxando = true;
      }
      if (evento.cancelable) evento.preventDefault();
      const estado = estadoDoPuxao(dy);
      if (estado.armado !== armado) {
        armado = estado.armado;
        if (armado) vibrar("leve");
      }
      desenhar(estado.deslocamento, estado.progresso, false);
    };

    const aoSoltar = async () => {
      if (!inicio || !puxando) {
        inicio = null;
        return;
      }
      inicio = null;
      puxando = false;
      if (!armado) {
        desenhar(0, 0, true);
        return;
      }
      ocupado = true;
      setAtualizando(true);
      desenhar(56, 1, true);
      const minimo = new Promise((resolver) => setTimeout(resolver, GIRO_MINIMO_MS));
      try {
        await Promise.all([atualizar.current(), minimo]);
      } finally {
        ocupado = false;
        setAtualizando(false);
        desenhar(0, 0, true);
      }
    };

    window.addEventListener("touchstart", aoTocar, { passive: true });
    window.addEventListener("touchmove", aoMover, { passive: false });
    window.addEventListener("touchend", aoSoltar);
    window.addEventListener("touchcancel", aoSoltar);
    return () => {
      window.removeEventListener("touchstart", aoTocar);
      window.removeEventListener("touchmove", aoMover);
      window.removeEventListener("touchend", aoSoltar);
      window.removeEventListener("touchcancel", aoSoltar);
    };
  }, []);

  return (
    <div
      ref={indicador}
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed top-[calc(env(safe-area-inset-top)+0.5rem)] left-1/2 z-50 flex size-10 items-center justify-center rounded-full bg-card opacity-0 shadow-md ring-1 ring-foreground/10"
      style={{ transform: "translate(-50%, -48px)" }}
    >
      <RefreshCw className={cn("size-4", atualizando && "animate-spin")} aria-hidden />
      <span className="sr-only">{atualizando ? "Atualizando os dados…" : ""}</span>
    </div>
  );
}

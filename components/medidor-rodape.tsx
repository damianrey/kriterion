"use client";

import { useEffect } from "react";
import { ID_RODAPE } from "@/lib/rodape";

/**
 * Publica a altura real do rodapé em --altura-aviso. A barra de abas fica logo acima dele, e
 * a altura muda com a largura da tela, o tamanho da fonte e o link de apoio. O valor do CSS
 * vale até a primeira medição.
 */
export function MedidorRodape() {
  useEffect(() => {
    const rodape = document.getElementById(ID_RODAPE);
    if (!rodape) return;
    const raiz = document.documentElement;
    const medir = () => raiz.style.setProperty("--altura-aviso", `${rodape.offsetHeight}px`);
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(rodape);
    return () => {
      observador.disconnect();
      raiz.style.removeProperty("--altura-aviso");
    };
  }, []);
  return null;
}

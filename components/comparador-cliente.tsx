"use client";

import dynamic from "next/dynamic";

/**
 * Sem SSR: o estado vem da URL e do armazenamento local, e a simulação depende
 * da data de hoje no navegador. Nada disso existe no servidor.
 */
export const ComparadorCliente = dynamic(
  () => import("./comparador").then(({ Comparador }) => Comparador),
  {
    ssr: false,
    loading: () => (
      <div className="mx-auto max-w-7xl p-4 text-sm text-muted-foreground sm:p-6">
        Carregando o comparador…
      </div>
    ),
  },
);

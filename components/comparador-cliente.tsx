"use client";

import dynamic from "next/dynamic";
import { CarregandoAcessivel, Esqueleto } from "./esqueleto";

/**
 * Sem SSR: o estado vem da URL e do armazenamento local, e a simulação depende
 * da data de hoje no navegador. Nada disso existe no servidor.
 */
export const ComparadorCliente = dynamic(
  () => import("./comparador").then(({ Comparador }) => Comparador),
  {
    ssr: false,
    // Esqueleto no formato da página: cabeçalho, abas e dois blocos de conteúdo.
    loading: () => (
      <div className="mx-auto grid max-w-7xl gap-4 p-4 sm:p-6">
        <CarregandoAcessivel texto="Carregando o comparador…" />
        <div className="grid gap-2">
          <Esqueleto className="h-6 w-32" />
          <Esqueleto className="h-4 w-full max-w-lg" />
        </div>
        <Esqueleto className="h-9 w-72 max-lg:hidden" />
        <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
          <Esqueleto className="h-64 rounded-xl max-lg:hidden" />
          <div className="grid gap-4">
            <Esqueleto className="h-40 rounded-xl" />
            <Esqueleto className="h-56 rounded-xl" />
          </div>
        </div>
      </div>
    ),
  },
);

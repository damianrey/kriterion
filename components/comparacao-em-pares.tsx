"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Pin } from "lucide-react";
import { destaquesDoPar } from "@/lib/resumo-tabela";
import { cn } from "@/lib/utils";
import { Ajuda } from "./campos";
import { MarcaSerie } from "./lista-ofertas";
import { CriterioMelhor } from "./resumo-tabela";

export interface LinhaPar<R> {
  rotulo: string;
  grupo: string;
  ajuda: string;
  texto: (resultado: R) => string;
  /** Valor comparado; ausente ou null não entra no destaque. */
  valor?: (resultado: R) => number | null;
  melhor?: "maior" | "menor";
}

const DESTAQUE = {
  melhor: {
    color: "var(--positivo)",
    backgroundColor: "color-mix(in srgb, var(--positivo) 10%, transparent)",
  },
  pior: {
    color: "var(--negativo)",
    backgroundColor: "color-mix(in srgb, var(--negativo) 10%, transparent)",
  },
};

/**
 * Versão da tabela para o celular em pé: duas opções por vez, com os valores completos. A
 * primeira é a referência, fixa; tocar em outra opção a coloca ao lado, e tocar de novo na que
 * está ao lado a torna a referência. Começa pelas duas melhores da nota, quando há ranking.
 */
export function ComparacaoEmPares<R>({
  linhas,
  resultados,
  id,
  nome,
  cor,
  nota,
  destaque,
  diferencaMinima = 0,
}: {
  linhas: readonly LinhaPar<R>[];
  resultados: readonly R[];
  id: (resultado: R) => string;
  nome: (resultado: R) => string;
  cor: (resultado: R) => number;
  /** Ordena a escolha inicial. Sem ela, valem as duas primeiras da lista. */
  nota?: (resultado: R) => number;
  /** "pior" também marca em vermelho a pior das duas; "nenhum" desliga as cores. */
  destaque: "melhor" | "melhor-e-pior" | "nenhum";
  diferencaMinima?: number;
}) {
  const [escolha, setEscolha] = useState<{ referencia: string | null; comparada: string | null }>({
    referencia: null,
    comparada: null,
  });
  if (resultados.length < 2) return null;

  const ordenados = nota ? [...resultados].sort((a, b) => nota(b) - nota(a)) : [...resultados];
  const porId = new Map(resultados.map((resultado) => [id(resultado), resultado]));
  // Opções removidas da comparação voltam ao padrão sem quebrar a escolha.
  const referencia = (escolha.referencia && porId.get(escolha.referencia)) || ordenados[0];
  const comparada =
    (escolha.comparada && escolha.comparada !== id(referencia) && porId.get(escolha.comparada)) ||
    ordenados.find((resultado) => id(resultado) !== id(referencia))!;
  const par = [referencia, comparada] as const;

  const tocar = (resultado: R) => {
    const tocado = id(resultado);
    if (tocado === id(referencia)) return;
    setEscolha(
      tocado === id(comparada)
        ? { referencia: tocado, comparada: id(referencia) }
        : { referencia: id(referencia), comparada: tocado },
    );
  };

  return (
    <div className="grid gap-2">
      {resultados.length > 2 ? (
        <div className="grid gap-1.5" data-pdf-ocultar>
          <div role="group" aria-label="Opções comparadas" className="flex flex-wrap gap-1.5">
            {ordenados.map((resultado) => {
              const ehReferencia = resultado === referencia;
              const selecionado = ehReferencia || resultado === comparada;
              return (
                <button
                  key={id(resultado)}
                  type="button"
                  aria-pressed={selecionado}
                  onClick={() => tocar(resultado)}
                  className={cn(
                    "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-xs outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                    selecionado
                      ? "border-foreground/60 bg-muted font-medium text-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  <MarcaSerie cor={cor(resultado)} />
                  {nome(resultado)}
                  {ehReferencia ? <Pin className="size-3" aria-label="Referência" /> : null}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">
            Toque numa opção para compará-la com a referência; toque de novo para torná-la a
            referência.
          </p>
        </div>
      ) : null}

      {/* Cabeçalho preso ao topo: os nomes seguem visíveis ao rolar as linhas. */}
      <div className="sticky top-0 z-10 grid grid-cols-2 gap-2 border-b bg-card py-2">
        {par.map((resultado, indice) => (
          <div key={id(resultado)} className="flex min-w-0 items-start gap-1.5">
            <span className="pt-1">
              <MarcaSerie cor={cor(resultado)} />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{nome(resultado)}</span>
              {resultados.length > 2 ? (
                <span className="block text-[11px] text-muted-foreground">
                  {indice === 0 ? "Referência" : "Comparada"}
                </span>
              ) : null}
            </span>
          </div>
        ))}
      </div>

      <div className="numeros-tabulares grid">
        {linhas.map((linha, indice) => {
          const destaques =
            destaque === "nenhum"
              ? ([null, null] as const)
              : destaquesDoPar(linha, referencia, comparada, diferencaMinima);
          return (
            <div key={linha.rotulo} className="grid">
              {linhas[indice - 1]?.grupo !== linha.grupo ? (
                <p className="pt-3 pb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                  {linha.grupo}
                </p>
              ) : null}
              <div className="grid gap-1 border-b py-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium">
                  <span className="flex items-center gap-1">
                    {linha.rotulo}
                    <Ajuda titulo={linha.rotulo}>{linha.ajuda}</Ajuda>
                  </span>
                  <CriterioMelhor melhor={linha.melhor} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {par.map((resultado, posicao) => {
                    const marca = destaques[posicao];
                    const visivel = marca === "pior" && destaque !== "melhor-e-pior" ? null : marca;
                    return (
                      <div
                        key={id(resultado)}
                        className="flex items-start gap-1 rounded-md px-2 py-1.5 text-sm"
                        style={visivel ? DESTAQUE[visivel] : undefined}
                      >
                        {visivel === "melhor" ? (
                          <ArrowUp className="mt-0.5 size-3.5 shrink-0" aria-label="Melhor" />
                        ) : null}
                        {visivel === "pior" ? (
                          <ArrowDown className="mt-0.5 size-3.5 shrink-0" aria-label="Pior" />
                        ) : null}
                        <span className="min-w-0 break-words">{linha.texto(resultado)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

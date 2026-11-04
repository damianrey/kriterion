"use client";

import { useRef, useState } from "react";
import { Building2, ChartNoAxesCombined, Layers, PiggyBank, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Aba } from "@/lib/estado";
import { cn } from "@/lib/utils";

export const ID_PAINEL_PARAMETROS = "painel-parametros";
/** Arraste mínimo, em pixels, para a alça mudar a altura do painel. */
const ARRASTE_MINIMO = 24;

/** Ações do Brasil e dos EUA dividem um botão: o mercado se escolhe dentro da aba. */
const ITENS = [
  { aba: "renda-fixa", rotulo: "Renda fixa", Icone: PiggyBank, inclui: [] },
  { aba: "acoes", rotulo: "Ações", Icone: ChartNoAxesCombined, inclui: ["acoes-eua"] },
  { aba: "fiis", rotulo: "FIIs", Icone: Building2, inclui: [] },
  { aba: "etfs", rotulo: "ETFs", Icone: Layers, inclui: [] },
] as const satisfies ReadonlyArray<{
  aba: Aba;
  rotulo: string;
  Icone: typeof Layers;
  inclui: readonly Aba[];
}>;

/** O mesmo painel lateral do desktop vira uma folha sobre a tela no celular. */
export function classesPainelLateral(aberto: boolean): string {
  return cn(
    "grid gap-4 outline-none lg:sticky lg:top-4 lg:max-h-[calc(100dvh-5rem)] lg:overflow-y-auto lg:p-px",
    aberto
      ? "max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-30 max-lg:max-h-[62dvh] max-lg:overflow-y-auto max-lg:rounded-t-2xl max-lg:border-t max-lg:bg-background max-lg:p-4 max-lg:pt-0 max-lg:pb-[calc(var(--altura-barra)+1rem)] max-lg:transition-[max-height] max-lg:duration-200 max-lg:motion-reduce:transition-none max-lg:has-data-[altura=cheia]:max-h-[88dvh]"
      : "max-lg:hidden",
  );
}

/** Abre em altura média, com os ajustes principais. A alça leva à altura cheia e de volta. */
export function CabecalhoPainel({ onFechar }: { onFechar: () => void }) {
  const [cheia, setCheia] = useState(false);
  const inicioArraste = useRef<number | null>(null);

  const terminarArraste = (y: number) => {
    const inicio = inicioArraste.current;
    inicioArraste.current = null;
    if (inicio === null) return;
    const distancia = y - inicio;
    if (Math.abs(distancia) < ARRASTE_MINIMO) setCheia(!cheia);
    else if (distancia < 0) setCheia(true);
    else if (cheia) setCheia(false);
    else onFechar();
  };

  return (
    <div
      data-altura={cheia ? "cheia" : "media"}
      className="sticky top-0 z-10 -mx-4 grid bg-background px-4 pb-1 lg:hidden"
    >
      <button
        type="button"
        aria-expanded={cheia}
        aria-label={cheia ? "Reduzir parâmetros" : "Expandir parâmetros"}
        className="grid h-7 w-full touch-none place-items-center rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        onPointerDown={(evento) => {
          inicioArraste.current = evento.clientY;
          evento.currentTarget.setPointerCapture(evento.pointerId);
        }}
        onPointerUp={(evento) => terminarArraste(evento.clientY)}
        onPointerCancel={() => {
          inicioArraste.current = null;
        }}
        onKeyDown={(evento) => {
          if (evento.key === "Enter" || evento.key === " ") {
            evento.preventDefault();
            setCheia(!cheia);
          }
        }}
      >
        <span aria-hidden className="h-1.5 w-10 rounded-full bg-foreground/25" />
      </button>
      <div className="flex items-center justify-between">
        <h2 className="text-base font-medium">Parâmetros</h2>
        <Button
          variant="ghost"
          size="icon-sm"
          className="alvo-toque"
          aria-label="Fechar parâmetros"
          onClick={onFechar}
        >
          <X />
        </Button>
      </div>
    </div>
  );
}

function Item({
  rotulo,
  ativo,
  children,
  ...botao
}: {
  rotulo: string;
  ativo: boolean;
} & React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn(
        "flex h-full flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] leading-none text-muted-foreground transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        ativo && "bg-foreground/12 font-medium text-foreground",
      )}
      {...botao}
    >
      {children}
      {rotulo}
    </button>
  );
}

/** Só em telas estreitas: no desktop, a navegação fica nas abas do topo. */
export function BarraNavegacao({
  aba,
  painelAberto,
  onAbaChange,
  onPainelChange,
}: {
  aba: Aba;
  painelAberto: boolean;
  onAbaChange: (aba: Aba) => void;
  onPainelChange: (aberto: boolean) => void;
}) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--altura-aviso)+0.5rem)] z-40 px-3 lg:hidden">
      <nav
        aria-label="Tipos de investimento"
        className="pointer-events-auto mx-auto flex h-14 max-w-md items-center gap-1 rounded-full bg-card/95 p-1 shadow-lg ring-1 ring-foreground/10 backdrop-blur-xl"
      >
        {ITENS.map(({ aba: destino, rotulo, Icone, inclui }) => {
          const ativo =
            !painelAberto && (aba === destino || (inclui as readonly Aba[]).includes(aba));
          return (
            <Item
              key={destino}
              rotulo={rotulo}
              ativo={ativo}
              aria-current={ativo ? "page" : undefined}
              onClick={() => onAbaChange(ativo ? aba : destino)}
            >
              <Icone className="size-5" aria-hidden />
            </Item>
          );
        })}
        <Item
          rotulo="Ajustes"
          ativo={painelAberto}
          aria-expanded={painelAberto}
          aria-controls={ID_PAINEL_PARAMETROS}
          onClick={() => onPainelChange(!painelAberto)}
        >
          <SlidersHorizontal className="size-5" aria-hidden />
        </Item>
      </nav>
    </div>
  );
}

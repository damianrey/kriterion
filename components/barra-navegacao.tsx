"use client";

import { startTransition, useOptimistic, useRef, useState } from "react";
import { Building2, ChartNoAxesCombined, Layers, PiggyBank, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Aba } from "@/lib/estado";
import { cn } from "@/lib/utils";

export const ID_PAINEL_PARAMETROS = "painel-parametros";
/** Arraste mínimo, em pixels, para a alça mudar a altura do painel. */
const ARRASTE_MINIMO = 24;
/** Arraste para baixo, em pixels, que fecha o painel em altura média. */
const ARRASTE_PARA_FECHAR = 90;
/** Igual à animação folha-sai do globals.css. */
const DURACAO_SAIDA_MS = 220;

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
      ? "max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-30 max-lg:max-h-[62dvh] max-lg:overflow-y-auto max-lg:rounded-t-2xl max-lg:border-t max-lg:bg-background max-lg:p-4 max-lg:pt-0 max-lg:pb-[calc(var(--altura-barra)+1rem)] max-lg:animate-[folha-entra_380ms_var(--ease-ios)] max-lg:transition-[max-height] max-lg:duration-300 max-lg:ease-ios max-lg:has-data-[altura=cheia]:max-h-[88dvh]"
      : "max-lg:hidden",
  );
}

/**
 * Fecha o painel do celular com a animação de saída e só depois avisa o React. No desktop,
 * ou com "Reduzir movimento", fecha na hora.
 */
export function fecharPainelAnimado(fechar: () => void) {
  const painel = document.getElementById(ID_PAINEL_PARAMETROS);
  const semAnimacao =
    !painel ||
    window.matchMedia("(min-width: 1024px)").matches ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (semAnimacao) {
    fechar();
    return;
  }
  if (painel.hasAttribute("data-fechando")) return;
  painel.setAttribute("data-fechando", "");
  setTimeout(() => {
    painel.removeAttribute("data-fechando");
    painel.style.transform = "";
    painel.style.transition = "";
    fechar();
  }, DURACAO_SAIDA_MS);
}

/** Abre em altura média, com os ajustes principais. A alça leva à altura cheia e de volta. */
export function CabecalhoPainel({ onFechar }: { onFechar: () => void }) {
  const [cheia, setCheia] = useState(false);
  const inicioArraste = useRef<number | null>(null);
  const painel = (alvo: Element) => alvo.closest<HTMLElement>(`#${ID_PAINEL_PARAMETROS}`);

  const terminarArraste = (y: number, alvo: Element) => {
    const inicio = inicioArraste.current;
    inicioArraste.current = null;
    if (inicio === null) return;
    const distancia = y - inicio;
    const folha = painel(alvo);
    const fecha = !cheia && distancia >= ARRASTE_PARA_FECHAR;
    // Sem fechar, o painel volta ao lugar com a mesma curva da entrada.
    if (folha && !fecha) {
      folha.style.transition = "transform 300ms var(--ease-ios), max-height 300ms var(--ease-ios)";
      folha.style.transform = "";
    }
    if (Math.abs(distancia) < ARRASTE_MINIMO) setCheia(!cheia);
    else if (distancia < 0) setCheia(true);
    else if (cheia) setCheia(false);
    else if (fecha) onFechar();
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
          const folha = painel(evento.currentTarget);
          if (folha) folha.style.transition = "none";
        }}
        onPointerMove={(evento) => {
          if (inicioArraste.current === null || cheia) return;
          // Em altura média, o painel acompanha o dedo para baixo.
          const folha = painel(evento.currentTarget);
          const distancia = Math.max(0, evento.clientY - inicioArraste.current);
          if (folha) folha.style.transform = `translateY(${distancia}px)`;
        }}
        onPointerUp={(evento) => terminarArraste(evento.clientY, evento.currentTarget)}
        onPointerCancel={(evento) => {
          inicioArraste.current = null;
          const folha = painel(evento.currentTarget);
          if (folha) folha.style.transform = "";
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
        "relative z-10 flex h-full flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] leading-none text-muted-foreground transition-[color,transform] duration-150 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-95",
        ativo && "font-medium text-foreground",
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
  // A barra mostra a aba tocada na hora; a aba nova monta numa transição do React, que cede a
  // vez ao navegador. Assim a pílula começa a deslizar no quadro seguinte ao toque.
  const [mostrada, mostrar] = useOptimistic({ aba, painelAberto });
  const irPara = (destino: Aba) =>
    startTransition(() => {
      mostrar({ aba: destino, painelAberto: false });
      onAbaChange(destino);
    });
  const indiceAtivo = mostrada.painelAberto
    ? ITENS.length
    : ITENS.findIndex(
        ({ aba: destino, inclui }) =>
          mostrada.aba === destino || (inclui as readonly Aba[]).includes(mostrada.aba),
      );
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--altura-aviso)+0.5rem)] z-40 px-3 lg:hidden">
      {/* Fundo opaco, sem desfoque: o desfoque sobre a página rolando refaz o fundo a cada
          quadro e derruba a taxa no iPhone. Com 95% de opacidade, mal aparecia. */}
      <nav
        aria-label="Tipos de investimento"
        className="pointer-events-auto relative mx-auto flex h-14 max-w-md items-center gap-1 rounded-full bg-card p-1 shadow-lg ring-1 ring-foreground/10"
      >
        {/* Uma só pílula para os cinco botões: desliza até o botão tocado. Largura de um botão:
            a barra menos o respiro (2 × 0,25rem) e os vãos (4 × 0,25rem), dividida por 5. */}
        {indiceAtivo >= 0 ? (
          <span
            aria-hidden
            className="absolute inset-y-1 left-1 w-[calc((100%-1.5rem)/5)] rounded-full bg-foreground/12 transition-transform duration-300 ease-ios will-change-transform"
            style={{ transform: `translateX(calc(${indiceAtivo} * (100% + 0.25rem)))` }}
          />
        ) : null}
        {ITENS.map(({ aba: destino, rotulo, Icone, inclui }) => {
          const ativo =
            !mostrada.painelAberto &&
            (mostrada.aba === destino || (inclui as readonly Aba[]).includes(mostrada.aba));
          return (
            <Item
              key={destino}
              rotulo={rotulo}
              ativo={ativo}
              aria-current={ativo ? "page" : undefined}
              onClick={() => irPara(ativo ? mostrada.aba : destino)}
            >
              <Icone className="size-5" aria-hidden />
            </Item>
          );
        })}
        <Item
          rotulo="Ajustes"
          ativo={mostrada.painelAberto}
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

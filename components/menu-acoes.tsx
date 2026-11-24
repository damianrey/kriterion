"use client";

import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export interface AcaoDoItem {
  rotulo: string;
  icone: ReactNode;
  onSelecionar: () => void;
  /** Ação que apaga algo: fica em vermelho e por último, como no iOS. */
  destrutiva?: boolean;
  desabilitada?: boolean;
}

/**
 * Menu de ações de um item, aberto ao segurar o dedo (ou com o botão direito). No celular, sobe
 * como folha inferior, no estilo das "action sheets" do iOS; no computador, é uma janela pequena.
 */
export function MenuAcoes({
  aberto,
  titulo,
  acoes,
  onFechar,
}: {
  aberto: boolean;
  titulo: string;
  acoes: readonly AcaoDoItem[];
  onFechar: () => void;
}) {
  const ordenadas = [...acoes.filter((acao) => !acao.destrutiva), ...acoes.filter((acao) => acao.destrutiva)];
  return (
    <Dialog open={aberto} onOpenChange={(estaAberto) => !estaAberto && onFechar()}>
      <DialogContent className="gap-2 sm:max-w-xs">
        <DialogHeader>
          <DialogTitle className="text-center text-sm text-muted-foreground">{titulo}</DialogTitle>
        </DialogHeader>
        <ul className="grid gap-1">
          {ordenadas.map((acao) => (
            <li key={acao.rotulo}>
              <button
                type="button"
                disabled={acao.desabilitada}
                onClick={() => {
                  onFechar();
                  acao.onSelecionar();
                }}
                className={cn(
                  "flex h-12 w-full items-center gap-3 rounded-lg px-3 text-left text-base font-medium outline-none transition-colors hover:bg-muted focus-visible:bg-muted active:bg-muted disabled:opacity-40 sm:h-10 sm:text-sm [&_svg]:size-5 sm:[&_svg]:size-4",
                  acao.destrutiva && "text-[var(--negativo)]",
                )}
              >
                {acao.icone}
                {acao.rotulo}
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

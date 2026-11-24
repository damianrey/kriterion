"use client";

import { useCallback, type ReactNode } from "react";
import { Toast } from "@base-ui/react/toast";
import { X } from "lucide-react";
import { vibrar } from "@/lib/vibrar";

/** Tempo para desfazer, como no Gmail e no Material: curto o bastante para não atrapalhar. */
const DURACAO_DESFAZER_MS = 5000;

/**
 * Avisos curtos acima da barra inferior, com botão de desfazer. Um por vez: o novo substitui o
 * anterior, que já não dá mais para desfazer.
 */
export function ProvedorAvisos({ children }: { children: ReactNode }) {
  return (
    <Toast.Provider limit={1} timeout={DURACAO_DESFAZER_MS}>
      {children}
      <Toast.Portal>
        <Toast.Viewport className="fixed inset-x-0 bottom-[calc(var(--altura-barra)+0.5rem)] z-50 mx-auto flex w-full max-w-md flex-col px-4 lg:bottom-6">
          <ListaAvisos />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}

function ListaAvisos() {
  const { toasts } = Toast.useToastManager();
  return toasts.map((aviso) => (
    <Toast.Root
      key={aviso.id}
      toast={aviso}
      swipeDirection={["down", "left", "right"]}
      className="flex items-center gap-3 rounded-xl bg-foreground py-2.5 pr-2 pl-4 text-sm text-background shadow-lg transition-[transform,opacity] duration-300 ease-ios data-ending-style:translate-y-4 data-ending-style:opacity-0 data-starting-style:translate-y-4 data-starting-style:opacity-0 [transform:translateX(var(--toast-swipe-movement-x))_translateY(var(--toast-swipe-movement-y))]"
    >
      <Toast.Content className="min-w-0 flex-1">
        <Toast.Title className="truncate" />
      </Toast.Content>
      {aviso.actionProps ? (
        <Toast.Action className="alvo-toque shrink-0 rounded-md px-2 py-1 font-semibold text-[var(--aviso-claro,#fab219)] outline-none focus-visible:ring-2 focus-visible:ring-background/60" />
      ) : null}
      <Toast.Close
        aria-label="Fechar aviso"
        className="alvo-toque shrink-0 rounded-md p-1 opacity-70 outline-none hover:opacity-100 focus-visible:ring-2 focus-visible:ring-background/60"
      >
        <X className="size-4" aria-hidden />
      </Toast.Close>
    </Toast.Root>
  ));
}

/**
 * Avisa uma remoção com a opção de desfazer. `desfazer` deve recolocar o item como estava
 * (posição e cor): normalmente, restaurar o retrato da lista de antes.
 */
export function useAvisoDeRemocao() {
  const { add, close } = Toast.useToastManager();
  return useCallback(
    (titulo: string, desfazer: () => void) => {
      vibrar("confirmar");
      const id = add({
        title: titulo,
        actionProps: {
          children: "Desfazer",
          onClick: () => {
            desfazer();
            vibrar("leve");
            close(id);
          },
        },
      });
    },
    [add, close],
  );
}

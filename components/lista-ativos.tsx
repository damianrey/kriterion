"use client";

import { Info, Star, StarOff, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AcaoSelecionada } from "@/lib/acoes/types";
import type { ClasseCarteira } from "@/lib/carteira";
import { moverItem } from "@/lib/gestos";
import { useAvisoDeRemocao } from "./avisos";
import { EstrelaCarteira, useCarteira } from "./carteira";
import { ItemGestual } from "./item-gestual";
import { MarcaSerie } from "./lista-ofertas";

/**
 * Ativos escolhidos para a comparação. No computador, chips em linha; no celular, uma lista em
 * que cada ativo desliza para a esquerda para sair, desliza para a direita para entrar ou sair
 * da carteira, e, segurando, abre o menu ou é arrastado para mudar a ordem.
 */
export function ListaDeAtivos({
  selecao,
  classe,
  nomes,
  onSelecaoChange,
  onDetalhes,
}: {
  selecao: readonly AcaoSelecionada[];
  classe: ClasseCarteira;
  /** Nome de cada ticker, mostrado no celular. */
  nomes?: (ticker: string) => string | undefined;
  onSelecaoChange: (selecao: AcaoSelecionada[]) => void;
  /** Abre o detalhe da nota; ausente enquanto não há comparação. */
  onDetalhes?: (ticker: string) => void;
}) {
  const carteira = useCarteira();
  const avisar = useAvisoDeRemocao();

  const remover = (ticker: string) => {
    const anterior = [...selecao];
    onSelecaoChange(selecao.filter((item) => item.ticker !== ticker));
    avisar(`${ticker} saiu da comparação`, () => onSelecaoChange(anterior));
  };

  return (
    <ul className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:flex sm:flex-wrap">
      {selecao.map(({ ticker, cor }, indice) => {
        const item = { classe, ticker };
        const naCarteira = carteira?.contem(item) ?? false;
        const nome = nomes?.(ticker);
        return (
          <li key={ticker} className="min-w-0">
            <ItemGestual
              titulo={nome ? `${ticker} · ${nome}` : ticker}
              onRemover={() => remover(ticker)}
              rotuloRemover="Remover"
              acaoDireita={
                carteira && (naCarteira || !carteira.cheia)
                  ? {
                      rotulo: naCarteira ? "Tirar da carteira" : "Pôr na carteira",
                      icone: naCarteira ? <StarOff className="size-4" aria-hidden /> : <Star className="size-4" aria-hidden />,
                      cor: "var(--aviso)",
                      executar: () => carteira.alternar(item),
                    }
                  : undefined
              }
              acoes={[
                ...(onDetalhes
                  ? [{ rotulo: "Ver detalhes da nota", icone: <Info />, onSelecionar: () => onDetalhes(ticker) }]
                  : []),
                ...(carteira
                  ? [
                      {
                        rotulo: naCarteira ? "Tirar da minha carteira" : "Pôr na minha carteira",
                        icone: naCarteira ? <StarOff /> : <Star />,
                        onSelecionar: () => carteira.alternar(item),
                        desabilitada: !naCarteira && carteira.cheia,
                      },
                    ]
                  : []),
              ]}
              reordenar={{
                grupo: `ativos-${classe}`,
                indice,
                onSoltar: (de, para) => onSelecaoChange(moverItem(selecao, de, para)),
              }}
              className="border"
            >
              <div className="flex min-h-11 items-center gap-1.5 py-1 pr-1 pl-2.5 text-sm sm:min-h-0">
                <MarcaSerie cor={cor} />
                <span className="font-medium">{ticker}</span>
                {nome ? (
                  <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground sm:hidden">{nome}</span>
                ) : (
                  <span className="flex-1 sm:hidden" />
                )}
                <EstrelaCarteira classe={classe} ticker={ticker} />
                <Button
                  variant="ghost"
                  size="icon-xs"
                  className="alvo-toque"
                  aria-label={`Remover ${ticker}`}
                  onClick={() => remover(ticker)}
                >
                  <X />
                </Button>
              </div>
            </ItemGestual>
          </li>
        );
      })}
    </ul>
  );
}

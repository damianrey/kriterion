"use client";

import { useEffect, useState } from "react";
import { descreverTaxa } from "@/config/rotulos";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { buscarJson } from "@/lib/buscar";
import { formatarBRL, formatarData } from "@/lib/format";
import type { BaseTesouro, TituloTesouro } from "@/lib/tesouro/types";
import { CarregandoAcessivel, Esqueleto } from "./esqueleto";

const GRUPOS: ReadonlyArray<{ indexador: TituloTesouro["indexador"]; rotulo: string; descricao: string }> = [
  {
    indexador: "selic",
    rotulo: "Tesouro Selic",
    descricao: "Acompanha a Selic. O preço oscila pouco antes do vencimento.",
  },
  {
    indexador: "pre",
    rotulo: "Tesouro Prefixado",
    descricao: "Taxa fixa até o vencimento. Antes dele, o preço segue o mercado.",
  },
  {
    indexador: "ipca",
    rotulo: "Tesouro IPCA+",
    descricao: "Inflação mais uma taxa fixa. Antes do vencimento, o preço segue o mercado.",
  },
];

/** Lista os títulos à venda no Tesouro Direto para entrar na comparação. */
export function EscolherTesouro({
  aberto,
  onEscolher,
  onFechar,
}: {
  aberto: boolean;
  onEscolher: (titulo: TituloTesouro, dataBase: string) => void;
  onFechar: () => void;
}) {
  const [base, setBase] = useState<BaseTesouro | null>(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    if (!aberto || base) return;
    let ativo = true;
    buscarJson<BaseTesouro>("/api/tesouro")
      .then((dados) => {
        if (ativo) setBase(dados);
      })
      .catch(() => {
        if (ativo) setErro(true);
      });
    return () => {
      ativo = false;
    };
  }, [aberto, base]);

  return (
    <Dialog open={aberto} onOpenChange={(estaAberto) => !estaAberto && onFechar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Adicionar título do Tesouro Direto</DialogTitle>
          <DialogDescription>
            {base
              ? `Taxas de compra de ${formatarData(base.dataBase)}, do Tesouro Transparente. Elas mudam todo dia: confira no Tesouro Direto antes de investir.`
              : "Títulos à venda no Tesouro Direto."}
          </DialogDescription>
        </DialogHeader>
        {erro ? (
          <p role="alert" className="text-sm text-[var(--aviso)]">
            Não foi possível carregar os títulos do Tesouro.
          </p>
        ) : !base ? (
          <div className="grid gap-2">
            <CarregandoAcessivel texto="Carregando os títulos…" />
            <Esqueleto className="h-4 w-32" />
            {[0, 1, 2].map((indice) => (
              <Esqueleto key={indice} className="h-14 w-full rounded-lg" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4">
            {GRUPOS.map(({ indexador, rotulo, descricao }) => {
              const titulos = base.titulos.filter((titulo) => titulo.indexador === indexador);
              if (titulos.length === 0) return null;
              return (
                <section key={indexador} className="grid gap-2">
                  <div>
                    <h3 className="text-sm font-medium">{rotulo}</h3>
                    <p className="text-xs text-muted-foreground">{descricao}</p>
                  </div>
                  <ul className="grid gap-2">
                    {titulos.map((titulo) => (
                      <li key={titulo.id}>
                        <Button
                          variant="outline"
                          className="h-auto w-full justify-between gap-3 py-2 text-left whitespace-normal"
                          onClick={() => onEscolher(titulo, base.dataBase)}
                        >
                          <span className="grid gap-0.5">
                            <span className="font-medium">{titulo.nome}</span>
                            <span className="text-xs font-normal text-muted-foreground">
                              Vence em {formatarData(titulo.vencimento)} · mínimo de{" "}
                              {formatarBRL(titulo.minimo)}
                            </span>
                          </span>
                          <span className="numeros-tabulares shrink-0 text-sm">
                            {descreverTaxa({ indexador, taxa: titulo.taxa })}
                          </span>
                        </Button>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
            <p className="text-xs text-muted-foreground">
              Títulos com juros semestrais, Renda+ e Educa+ ficam de fora: pagam em parcelas, e
              a simulação ainda não projeta o reinvestimento delas.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

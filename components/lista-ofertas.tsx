"use client";

import { useRef } from "react";
import { Copy, Download, FlaskConical, Landmark, Pencil, Plus, Star, Trash2, Upload } from "lucide-react";
import { PREFIXO_POPULAR, REFERENCIA_POPULARES } from "@/config/ofertas-populares";
import { descreverLiquidez, descreverPrazo, descreverTaxa } from "@/config/rotulos";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MAX_OFERTAS, MIN_OFERTAS } from "@/lib/estado";
import type { Oferta } from "@/lib/fixed-income/types";
import { validarOferta } from "@/lib/fixed-income/validacao";
import { formatarData } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Em áreas muito largas, uma coluna por oferta. Classes literais para o Tailwind encontrá-las. */
export const COLUNAS_POR_OFERTA: Record<number, string> = {
  2: "@[85rem]:grid-cols-2",
  3: "@[85rem]:grid-cols-3",
  4: "@[85rem]:grid-cols-4",
  5: "@[85rem]:grid-cols-5",
};

export function MarcaSerie({ cor }: { cor: number }) {
  return (
    <span
      aria-hidden
      className="inline-block size-2.5 shrink-0 rounded-full"
      style={{ backgroundColor: `var(--serie-${cor + 1})` }}
    />
  );
}

export function ListaOfertas({
  ofertas,
  dataBase,
  mensagem,
  onAdicionar,
  onAdicionarTesouro,
  onEditar,
  onDuplicar,
  onRemover,
  onExportar,
  onImportar,
  onCarregarPopulares,
  onCarregarExemplos,
}: {
  ofertas: Oferta[];
  dataBase: string;
  mensagem: string | null;
  onAdicionar: () => void;
  onAdicionarTesouro: () => void;
  onEditar: (oferta: Oferta) => void;
  onDuplicar: (oferta: Oferta) => void;
  onRemover: (id: string) => void;
  onExportar: () => void;
  onImportar: (arquivo: File) => void;
  onCarregarPopulares: () => void;
  onCarregarExemplos: () => void;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const cheia = ofertas.length >= MAX_OFERTAS;
  const temPopular = ofertas.some(({ id }) => id.startsWith(PREFIXO_POPULAR));

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>
          Ofertas{" "}
          <span className="font-normal text-muted-foreground">
            ({ofertas.length} de {MAX_OFERTAS})
          </span>
        </CardTitle>
        <CardAction className="flex flex-wrap justify-end gap-1">
          {/* Contorno em vez de "ghost": sem o passar do mouse, no celular, o botão sumia no fundo. */}
          <Button variant="outline" size="sm" onClick={() => entrada.current?.click()}>
            <Upload /> Importar
          </Button>
          <Button variant="outline" size="sm" disabled={ofertas.length === 0} onClick={onExportar}>
            <Download /> Exportar
          </Button>
          <Button variant="outline" size="sm" disabled={cheia} onClick={onAdicionarTesouro}>
            <Landmark /> Tesouro
          </Button>
          <Button size="sm" disabled={cheia} onClick={onAdicionar}>
            <Plus /> Adicionar
          </Button>
          <input
            ref={entrada}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label="Arquivo JSON de ofertas"
            onChange={(evento) => {
              const arquivo = evento.target.files?.[0];
              if (arquivo) onImportar(arquivo);
              evento.target.value = "";
            }}
          />
        </CardAction>
      </CardHeader>
      <CardContent className="@container grid gap-2">
        {mensagem ? (
          <p role="status" className="text-xs text-[var(--aviso)]">
            {mensagem}
          </p>
        ) : null}
        {ofertas.length < MIN_OFERTAS ? (
          <p className="text-sm text-muted-foreground">
            Cadastre pelo menos {MIN_OFERTAS} ofertas para comparar.
          </p>
        ) : null}
        <ul
          className={cn(
            "grid gap-2 @xl:grid-cols-2 @[60rem]:grid-cols-3",
            COLUNAS_POR_OFERTA[ofertas.length],
          )}
        >
          {ofertas.map((oferta) => {
            const problemas = validarOferta(oferta, dataBase);
            return (
              <li key={oferta.id} className="rounded-lg border p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <MarcaSerie cor={oferta.cor} />
                      <span className="min-w-0 text-sm font-medium wrap-anywhere">{oferta.nome}</span>
                      <Badge variant="secondary">
                        {oferta.tipo === "Tesouro" ? "Tesouro Direto" : oferta.tipo}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {oferta.instituicao} · {descreverTaxa(oferta)} · {descreverPrazo(oferta)} ·{" "}
                      {descreverLiquidez(oferta)}
                    </p>
                    {problemas.length > 0 ? (
                      <p className="mt-1 text-xs text-[var(--aviso)]">{problemas[0]}</p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Editar ${oferta.nome}`}
                      onClick={() => onEditar(oferta)}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Duplicar ${oferta.nome}`}
                      disabled={cheia}
                      onClick={() => onDuplicar(oferta)}
                    >
                      <Copy />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remover ${oferta.nome}`}
                      onClick={() => onRemover(oferta.id)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        {temPopular ? (
          <p className="text-xs text-[var(--aviso)]">
            Taxas de referência pesquisadas em {formatarData(REFERENCIA_POPULARES)} em sites de
            finanças, algumas de meses anteriores. Mudam com frequência e podem depender de
            condições: confira e edite com a oferta real. Rating, prazo de LCI e LCA e aplicação
            mínima não foram confirmados.
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          Carregar modelo:
          <Button variant="outline" size="sm" onClick={onCarregarPopulares}>
            <Star /> Ofertas conhecidas
          </Button>
          <Button variant="outline" size="sm" onClick={onCarregarExemplos}>
            <FlaskConical /> Exemplos fictícios
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

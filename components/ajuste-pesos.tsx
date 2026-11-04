"use client";

import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import type { Pesos } from "@/lib/engine/types";
import { formatarPercentual } from "@/lib/format";

export function AjustePesos<Id extends string>({
  indicadores,
  pesosEfetivos,
  pesosManuais,
  onChange,
}: {
  indicadores: ReadonlyArray<{ id: Id; rotulo: string }>;
  /** Frações de 0 a 1, já com perfil e ajustes aplicados. */
  pesosEfetivos: Pesos<Id> | null;
  pesosManuais: Pesos<Id> | null;
  onChange: (pesos: Pesos<Id> | null) => void;
}) {
  return (
    <details className="group border-t pt-3">
      <summary className="cursor-pointer text-xs font-medium select-none">
        Modo avançado: ajustar pesos
      </summary>
      <div className="mt-3 grid gap-3">
        {indicadores.map(({ id, rotulo }) => {
          const peso = (pesosEfetivos?.[id] ?? 0) * 100;
          return (
            <div key={id} className="grid gap-1.5">
              <div className="flex justify-between text-xs">
                <span>{rotulo}</span>
                <span className="numeros-tabulares text-muted-foreground">
                  {formatarPercentual(peso, 0)}
                </span>
              </div>
              <Slider
                aria-label={`Peso de ${rotulo}`}
                min={0}
                max={100}
                step={1}
                value={[pesosManuais?.[id] ?? peso]}
                onValueChange={(novo) => {
                  const valor = Array.isArray(novo) ? novo[0] : novo;
                  const base = Object.fromEntries(
                    indicadores.map((indicador) => [
                      indicador.id,
                      pesosManuais?.[indicador.id] ?? (pesosEfetivos?.[indicador.id] ?? 0) * 100,
                    ]),
                  ) as Pesos<Id>;
                  onChange({ ...base, [id]: valor as number });
                }}
              />
            </div>
          );
        })}
        <p className="text-xs text-muted-foreground">Os pesos são reescalados para somar 100%.</p>
        {pesosManuais ? (
          <Button variant="outline" size="sm" onClick={() => onChange(null)}>
            Voltar aos pesos do perfil
          </Button>
        ) : null}
      </div>
    </details>
  );
}

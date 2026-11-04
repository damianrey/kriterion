import type { ReactNode } from "react";
import { CardAction } from "@/components/ui/card";
import { diasCorridos } from "@/lib/fixed-income/calendario";
import { formatarData } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Resumo das fontes em uma linha, com o restante recolhido para encurtar o painel. */
export function MaisSobreOsDados({ resumo, children }: { resumo: string; children: ReactNode }) {
  return (
    <>
      <p>{resumo}</p>
      <details>
        <summary className="cursor-pointer font-medium text-foreground select-none">
          Mais sobre os dados
        </summary>
        <div className="mt-2 grid gap-2">{children}</div>
      </details>
    </>
  );
}

/** Mostra de quando são os preços sem a pessoa precisar abrir as fontes. */
export function DataDosDados({
  data,
  dataBase,
  diasDefasada,
  ate = false,
}: {
  data: string;
  dataBase: string;
  /** A partir daqui, a data fica na cor de aviso: a atualização automática pode ter falhado. */
  diasDefasada: number;
  /** Para bases cujos itens têm datas diferentes, como os arquivos da SEC. */
  ate?: boolean;
}) {
  const defasada = diasCorridos(data, dataBase) > diasDefasada;
  return (
    <CardAction>
      <span
        className={cn(
          "numeros-tabulares rounded-md border px-2 py-0.5 text-xs whitespace-nowrap text-muted-foreground",
          defasada && "border-[var(--aviso)] text-[var(--aviso)]",
        )}
      >
        Preços {ate ? "até" : "de"} {formatarData(data)}
      </span>
    </CardAction>
  );
}

import { cn } from "@/lib/utils";

/** Bloco cinza no formato do conteúdo que ainda vai chegar. */
export function Esqueleto({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-md bg-muted", className)} />;
}

/** Aviso para leitores de tela: o esqueleto em si é só visual. */
export function CarregandoAcessivel({ texto }: { texto: string }) {
  return (
    <p role="status" className="sr-only">
      {texto}
    </p>
  );
}

/** Resultado de uma aba enquanto a base de dados carrega: resumo e dois cards de nota. */
export function EsqueletoResultado() {
  return (
    <div className="grid gap-3">
      <CarregandoAcessivel texto="Carregando os dados…" />
      <div className="grid gap-2 rounded-xl border p-4">
        <Esqueleto className="h-4 w-40" />
        <Esqueleto className="h-3 w-full max-w-md" />
        <Esqueleto className="h-3 w-3/4 max-w-sm" />
      </div>
      <div className="grid gap-3 @xl:grid-cols-2">
        {[0, 1].map((indice) => (
          <div key={indice} className="grid gap-3 rounded-xl border p-4">
            <div className="flex items-center gap-2.5">
              <Esqueleto className="size-9 rounded-lg" />
              <div className="grid flex-1 gap-1.5">
                <Esqueleto className="h-3.5 w-20" />
                <Esqueleto className="h-3 w-32" />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <Esqueleto className="h-10 w-16" />
              <Esqueleto className="size-20 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

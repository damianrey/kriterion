"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function Erro({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto grid max-w-xl gap-4 p-6">
      <h1 className="text-xl font-semibold tracking-tight">Algo deu errado</h1>
      <p className="text-sm text-muted-foreground">
        O comparador encontrou um erro ao montar a página. Tente de novo. Se o erro continuar, um
        link compartilhado antigo ou dados salvos no navegador podem ser a causa: abra o endereço
        sem o trecho depois do #.
      </p>
      <div>
        <Button onClick={() => retry()}>Tentar de novo</Button>
      </div>
    </main>
  );
}

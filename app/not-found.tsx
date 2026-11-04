import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NaoEncontrada() {
  return (
    <main className="mx-auto grid max-w-xl gap-4 p-6">
      <h1 className="text-xl font-semibold tracking-tight">Página não encontrada</h1>
      <p className="text-sm text-muted-foreground">
        Este endereço não existe. O comparador fica na página inicial.
      </p>
      <div>
        <Link href="/" className={buttonVariants()}>
          Ir para o comparador
        </Link>
      </div>
    </main>
  );
}

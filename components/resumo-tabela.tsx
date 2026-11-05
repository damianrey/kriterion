import { useId } from "react";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { TableCell, TableRow } from "@/components/ui/table";
import { resumirTabela, type LinhaComparavel } from "@/lib/resumo-tabela";

/** Dá a leitura principal antes da tabela, sem exigir que a pessoa percorra as linhas. */
export function ResumoTabela<R>({
  linhas,
  resultados,
  nome,
  diferencaMinima,
}: {
  linhas: readonly LinhaComparavel<R>[];
  resultados: readonly R[];
  nome: (resultado: R) => string;
  diferencaMinima?: number;
}) {
  const frase = resumirTabela(linhas, resultados, nome, diferencaMinima);
  return frase ? <p className="text-sm">{frase}</p> : null;
}

/** Liga a versão da tabela sem as linhas iguais em todas as opções. */
export function FiltroDiferencas({
  ligado,
  ocultas,
  onChange,
}: {
  ligado: boolean;
  /** Linhas escondidas com o filtro ligado. */
  ocultas: number;
  onChange: (ligado: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      <div className="flex items-center gap-2" data-pdf-ocultar>
        <Switch id={id} checked={ligado} onCheckedChange={onChange} />
        <Label htmlFor={id} className="text-xs font-medium">
          Só diferenças
        </Label>
      </div>
      {ligado ? (
        <p role="status" className="text-muted-foreground">
          {ocultas === 0
            ? "Nenhuma linha é igual em todas as opções."
            : `${ocultas} ${ocultas === 1 ? "linha igual oculta" : "linhas iguais ocultas"}.`}
        </p>
      ) : null}
    </div>
  );
}

/** Título de um bloco de linhas. O texto acompanha a coluna fixa ao rolar para o lado. */
export function LinhaDeGrupo({ rotulo, colunas }: { rotulo: string; colunas: number }) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={colunas} className="bg-muted/50 py-1 font-medium text-muted-foreground">
        <span className="sticky left-2">{rotulo}</span>
      </TableCell>
    </TableRow>
  );
}

/** Diz direto como ler a linha: se o número maior ou o menor é o melhor. */
export function CriterioMelhor({ melhor }: { melhor?: "maior" | "menor" }) {
  if (!melhor) return null;
  return (
    <span className="text-[11px] font-normal text-muted-foreground">
      {melhor === "maior" ? "Maior é melhor" : "Menor é melhor"}
    </span>
  );
}

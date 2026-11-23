import { cn } from "@/lib/utils";

/** Desvio da mediana a partir do qual a referência ganha destaque. */
const DESVIO_RELEVANTE = 0.3;

/**
 * Mediana do setor sob o valor da tabela, como "setor: 9,8". Só informa: a nota já usa faixas
 * por setor. Fica em destaque quando o valor se afasta mais de 30% da mediana.
 */
export function ReferenciaSetor({
  valor,
  mediana,
  formatar,
  rotulo,
}: {
  valor: number | null | undefined;
  mediana: number | null | undefined;
  formatar: (valor: number) => string;
  /** Do que é a mediana, como "Bancos" ou "FIIs de papel". */
  rotulo: string;
}) {
  if (mediana === null || mediana === undefined) return null;
  const desvio = valor !== null && valor !== undefined && mediana !== 0 ? valor / mediana - 1 : null;
  const destaque = desvio !== null && Math.abs(desvio) > DESVIO_RELEVANTE;
  return (
    <span
      className={cn(
        "block text-[0.7rem] leading-tight text-muted-foreground",
        destaque && "font-medium text-foreground",
      )}
      title={`Mediana de ${rotulo}`}
    >
      setor: {formatar(mediana)}
      <span className="sr-only">, mediana de {rotulo}</span>
    </span>
  );
}

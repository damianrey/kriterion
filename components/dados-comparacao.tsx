import { OPCOES_PERFIL } from "@/config/rotulos";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { BaseAcoes, MercadoAcoes, ResultadoAcao } from "@/lib/acoes/types";
import type { IdIndicadorAcao } from "@/lib/acoes/types";
import type { Perfil, Pesos } from "@/lib/engine/types";
import { formatarData, formatarNumero, formatarPercentual } from "@/lib/format";
import { Item } from "./premissas-usadas";

/** Fica no resultado para acompanhar o PDF: nota sem data e fonte não dá para conferir. */
export function DadosComparacao({
  mercado,
  resultados,
  base,
  perfil,
  pesosManuais,
  pesos,
  tickersComPrecoRecente,
  dataBase,
}: {
  mercado: MercadoAcoes;
  resultados: readonly ResultadoAcao[];
  base: BaseAcoes;
  perfil: Perfil;
  pesosManuais: boolean;
  /** Frações de 0 a 1 usadas na nota. */
  pesos: Pesos<IdIndicadorAcao>;
  tickersComPrecoRecente: readonly string[];
  dataBase: string;
}) {
  const balancos = resultados.map(({ acao }) => acao.dataBalanco).sort();
  const maisAntigo = balancos[0];
  const maisRecente = balancos[balancos.length - 1];
  const rotuloPerfil = OPCOES_PERFIL.find(({ value }) => value === perfil)?.label;
  const eua = mercado.id === "eua";

  return (
    <Card size="sm" data-pdf-bloco>
      <CardHeader>
        <CardTitle>Dados desta comparação</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <dl className="grid grid-cols-2 gap-3 text-xs @2xl:grid-cols-4">
          <Item rotulo="Data da comparação" valor={formatarData(dataBase)} />
          <Item rotulo="Pesos" valor={pesosManuais ? "Ajustados à mão" : `Perfil ${rotuloPerfil}`} />
          <Item
            rotulo={eua ? "Preços" : "Preços e volume"}
            valor={`${eua ? "SEC, até" : "B3, fechamento de"} ${formatarData(base.dataCotacao)}`}
          />
          <Item
            rotulo={eua ? "Preço digitado" : "Preço mais recente"}
            valor={tickersComPrecoRecente.join(", ") || "Não usado"}
          />
          <Item
            rotulo={`Balanços (${eua ? "SEC" : "CVM"})`}
            valor={
              maisAntigo === maisRecente
                ? formatarData(maisRecente)
                : `De ${formatarData(maisAntigo)} a ${formatarData(maisRecente)}`
            }
          />
          <Item rotulo="Lucro e receita" valor="Últimos 12 meses" />
          <Item rotulo="Dividendos" valor="Último ano fechado" />
          <Item rotulo="Base gerada em" valor={formatarData(base.geradoEm)} />
        </dl>
        <div className="grid gap-1 border-t pt-3 text-xs">
          <p>
            <span className="font-medium">Pesos da nota:</span>{" "}
            <span className="text-muted-foreground">
              {mercado.classe.indicadores
                .map(({ id, rotulo }) => `${rotulo} ${formatarPercentual(pesos[id] * 100, 0)}`)
                .join(", ")}
            </span>
          </p>
          <p className="mt-1 font-medium">Faixas por setor, sobre a régua geral</p>
          <ul className="grid gap-1 text-muted-foreground @2xl:grid-cols-2">
            {resultados.map(({ acao, grupo }) => (
              <li key={acao.t}>
                {acao.t}: {grupo.rotulo}, P/L × {formatarNumero(grupo.fatorPl, 1)}
                {acao.dividaLiquida === null
                  ? ""
                  : `, dívida × ${formatarNumero(grupo.fatorDivida, 1)}`}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-muted-foreground">
          Fontes: {eua ? "SEC e Banco Central" : "CVM, B3 e brapi"}. A nota usa apenas dados passados,
          que não garantem resultados futuros. Os cenários do simulador são hipotéticos.
        </p>
      </CardContent>
    </Card>
  );
}

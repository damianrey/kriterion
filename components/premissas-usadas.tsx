import { REGRAS_FISCAIS } from "@/config/regras-fiscais";
import { DESCRICAO_REINVESTIMENTO } from "@/config/rotulos";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Investidor, Premissas } from "@/lib/fixed-income/types";
import { formatarBRL, formatarData, formatarMeses, formatarPercentual } from "@/lib/format";

export function Item({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{rotulo}</dt>
      <dd className="font-medium">{valor}</dd>
    </div>
  );
}

/** Exigência legal: as premissas ficam sempre visíveis junto ao resultado. */
export function PremissasUsadas({
  premissas,
  investidor,
  dataBase,
}: {
  premissas: Premissas;
  investidor: Investidor;
  dataBase: string;
}) {
  const { ir, fgc, capitalizacao, conferidoEm, custodiaTesouro, rendaMensal } = REGRAS_FISCAIS;
  const faixas = ir.faixas
    .map(({ aliquota }) => formatarPercentual(aliquota * 100, 1))
    .join(" / ");

  return (
    <Card size="sm" data-pdf-bloco>
      <CardHeader>
        <CardTitle>Premissas desta simulação</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-2 gap-3 text-xs @2xl:grid-cols-4 @[85rem]:grid-cols-6">
          <Item rotulo="Data da simulação" valor={formatarData(dataBase)} />
          <Item
            rotulo="Valor e horizonte"
            valor={`${formatarBRL(investidor.valor)}${investidor.aporteMensal ? ` + ${formatarBRL(investidor.aporteMensal)} por mês` : ""} em ${formatarMeses(investidor.horizonteMeses)}`}
          />
          <Item rotulo="CDI atual" valor={`${formatarPercentual(premissas.cdiAtual)} a.a.`} />
          <Item
            rotulo={premissas.projecaoAutomatica ? "CDI médio (Focus)" : "CDI médio (manual)"}
            valor={`${formatarPercentual(premissas.cdiProjetado)} a.a.`}
          />
          <Item
            rotulo={premissas.projecaoAutomatica ? "IPCA médio (Focus)" : "IPCA médio (manual)"}
            valor={`${formatarPercentual(premissas.ipcaProjetado)} a.a.`}
          />
          <Item rotulo="Dados de mercado de" valor={formatarData(premissas.atualizadoEm)} />
          <Item rotulo="IR (até 180 / 360 / 720 / acima)" valor={faixas} />
          <Item rotulo="LCI e LCA" valor="Isentas de IR para pessoa física" />
          <Item rotulo="IOF" valor={`Regressivo até ${ROTULO_IOF} dias`} />
          <Item rotulo="FGC por CPF e instituição" valor={formatarBRL(fgc.limitePorInstituicao)} />
          <Item
            rotulo="Custódia do Tesouro (B3)"
            valor={`${formatarPercentual(custodiaTesouro.taxaAa * 100, 2)} a.a.; Selic isento até ${formatarBRL(custodiaTesouro.isencaoSelic)}`}
          />
          <Item
            rotulo="Renda+ e Educa+ (B3)"
            valor={`Só na venda antecipada (${formatarPercentual(rendaMensal.renda.vendaAntecipada[0].taxaAa * 100, 2)} a ${formatarPercentual(rendaMensal.renda.vendaAntecipada.at(-1)!.taxaAa * 100, 2)} a.a.) ou acima de ${rendaMensal.renda.isencaoSalarios} e ${rendaMensal.educa.isencaoSalarios} salários-mínimos por parcela`}
          />
          <Item
            rotulo="Pagamentos do Tesouro antes do resgate"
            valor={`Com IR retido, ${DESCRICAO_REINVESTIMENTO[premissas.reinvestimento]}`}
          />
          <Item rotulo="Capitalização" valor={`Dias úteis, base ${capitalizacao.diasUteisPorAno}`} />
          <Item rotulo="Regras conferidas em" valor={formatarData(conferidoEm)} />
        </dl>
      </CardContent>
    </Card>
  );
}

const ROTULO_IOF = REGRAS_FISCAIS.iof.tabela.length;

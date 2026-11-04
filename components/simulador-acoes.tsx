"use client";

import { CENARIOS, OPCOES_DIVISAO } from "@/config/simulador-acoes";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { simular, type AcaoSimulada, type ConfiguracaoSimulador } from "@/lib/acoes/simulador";
import { formatarBRL, formatarNumero, formatarPercentual, formatarUSD } from "@/lib/format";
import { CampoNumero, CampoSelect } from "./campos";
import { GraficoCenarios } from "./graficos";
import { MarcaSerie } from "./lista-ofertas";

/** "Proporcional à nota" é uma conta à vista de quem usa, nunca uma sugestão do site. */
const AJUDA_DIVISAO =
  "Na opção proporcional, cada ativo recebe sua nota dividida pela soma das notas. É só uma conta: não é recomendação e não considera diversificação nem o seu momento.";

export interface ItemSimulado extends AcaoSimulada {
  cor: number;
  /** Taxa anual do ETF, em %. Com ela, o quadro troca dividendos por custo estimado. */
  taxa?: number;
}

export function SimuladorAcoes({
  itens,
  rotuloAtivo = "ações",
  rotuloProventos = "Dividendos",
  cotadoEmDolar = false,
  valor,
  configuracao,
  dolar,
  onValorChange,
  onChange,
}: {
  itens: readonly ItemSimulado[];
  rotuloAtivo?: string;
  /** Nome do que o ativo distribui: "Rendimentos" nos FIIs. */
  rotuloProventos?: string;
  cotadoEmDolar?: boolean;
  /** O "valor a investir", o mesmo em todas as abas. */
  valor: number;
  configuracao: ConfiguracaoSimulador;
  /** Dólar PTAX, para mostrar quanto o valor representa na moeda da ação. */
  dolar?: number;
  onValorChange: (valor: number) => void;
  onChange: (configuracao: ConfiguracaoSimulador) => void;
}) {
  const eua = cotadoEmDolar;
  const parametros = { ...configuracao, valor };
  const simulacao = simular(itens, parametros);
  const comTaxa = itens.some(({ taxa }) => taxa !== undefined);
  const custoDe = (aporte: number, i: number) => aporte * ((itens[i].taxa ?? 0) / 100);
  const custoTotal = simulacao.linhas.reduce((soma, { aporte }, i) => soma + custoDe(aporte, i), 0);
  const { modo, variacoes } = configuracao;
  const alterar = (parcial: Partial<ConfiguracaoSimulador>) =>
    onChange({ ...configuracao, ...parcial });
  const proventos = rotuloProventos.toLowerCase();
  const menor = Math.min(...Object.values(simulacao.finais));
  const maior = Math.max(...Object.values(simulacao.finais));

  return (
    <>
      <Card size="sm" data-pdf-bloco>
        <CardHeader>
          <CardTitle>Simulador de cenários em 1 ano</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 @3xl:grid-cols-2">
          <div className="grid content-start gap-3">
            <div className="grid gap-3 @lg:grid-cols-2">
              <CampoNumero
                rotulo="Valor a investir"
                prefixo="R$"
                valor={valor}
                min={1}
                max={1_000_000_000}
                ajuda={`Total em reais dividido entre os ${rotuloAtivo} selecionados, o mesmo em todas as abas. É só uma conta: nenhum investimento é feito.`}
                onChange={onValorChange}
              />
              <CampoSelect
                rotulo="Como dividir"
                valor={modo}
                opcoes={OPCOES_DIVISAO}
                ajuda={AJUDA_DIVISAO}
                onChange={(novo) =>
                  // Parte da divisão visível, para o primeiro ajuste não zerar as demais ações.
                  alterar({
                    modo: novo,
                    percentuais:
                      novo === "manual"
                        ? Object.fromEntries(
                            simulacao.linhas.map(({ ticker, fracao }) => [
                              ticker,
                              Math.round(fracao * 1_000) / 10,
                            ]),
                          )
                        : configuracao.percentuais,
                  })
                }
              />
            </div>
            <div className={`grid gap-3 ${eua ? "grid-cols-2 @lg:grid-cols-4" : "grid-cols-3"}`}>
              {CENARIOS.map(({ id, rotulo, ajuda }) => (
                <CampoNumero
                  key={id}
                  rotulo={rotulo}
                  ajuda={ajuda}
                  sufixo="%"
                  casas={1}
                  min={-100}
                  max={1_000}
                  valor={variacoes[id]}
                  onChange={(novo) => alterar({ variacoes: { ...variacoes, [id]: novo } })}
                />
              ))}
              {eua ? (
                <CampoNumero
                  rotulo="Dólar"
                  sufixo="%"
                  casas={1}
                  min={-90}
                  max={500}
                  valor={configuracao.variacaoDolar}
                  ajuda="Variação do dólar em 1 ano, em todos os cenários. O resultado em reais sobe com o dólar e cai junto com ele."
                  onChange={(novo) => alterar({ variacaoDolar: novo })}
                />
              ) : null}
            </div>
            <p className="text-sm">
              Neste exemplo, {formatarBRL(valor)} terminariam entre {formatarBRL(menor)} e{" "}
              {formatarBRL(maior)}
              {comTaxa
                ? `. As taxas somariam cerca de ${formatarBRL(custoTotal)}, descontadas da própria cota.`
                : `, com ${formatarBRL(simulacao.dividendos)} de ${proventos}.`}
            </p>
          </div>
          <GraficoCenarios
            itens={itens}
            simulacao={simulacao}
            parametros={parametros}
            proventos={comTaxa ? null : proventos}
          />
        </CardContent>
      </Card>

      <Card size="sm" data-pdf-bloco>
        <CardHeader>
          <CardTitle>Divisão simulada do valor</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <div className="overflow-x-auto">
            <Table className="numeros-tabulares text-xs @[85rem]:text-sm">
              <TableHeader>
                <TableRow>
                  <TableHead>Ativo</TableHead>
                  {modo === "manual" ? <TableHead className="w-24">Peso digitado</TableHead> : null}
                  <TableHead>Parte</TableHead>
                  <TableHead>Valor</TableHead>
                  <TableHead>{comTaxa ? "Taxa estimada" : rotuloProventos}</TableHead>
                  {CENARIOS.map(({ id, rotulo }) => (
                    <TableHead key={id}>{rotulo}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {simulacao.linhas.map((linha, i) => (
                  <TableRow key={linha.ticker}>
                    <TableCell className="font-medium">
                      <span className="flex items-center gap-1.5">
                        <MarcaSerie cor={itens[i].cor} />
                        {linha.ticker}
                      </span>
                    </TableCell>
                    {modo === "manual" ? (
                      <TableCell>
                        <Input
                          type="number"
                          min="0"
                          max="100"
                          step="1"
                          aria-label={`Peso de ${linha.ticker} na divisão, em %`}
                          value={configuracao.percentuais[linha.ticker] ?? 0}
                          onChange={({ target }) =>
                            alterar({
                              percentuais: {
                                ...configuracao.percentuais,
                                [linha.ticker]: Math.min(100, Math.max(0, Number(target.value) || 0)),
                              },
                            })
                          }
                        />
                      </TableCell>
                    ) : null}
                    <TableCell>{formatarPercentual(linha.fracao * 100, 1)}</TableCell>
                    <TableCell>{formatarBRL(linha.aporte)}</TableCell>
                    <TableCell>
                      {formatarBRL(comTaxa ? custoDe(linha.aporte, i) : linha.dividendos)}
                    </TableCell>
                    {CENARIOS.map(({ id }) => (
                      <TableCell key={id}>{formatarBRL(linha.finais[id])}</TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={modo === "manual" ? 3 : 2}>Total</TableCell>
                  <TableCell>{formatarBRL(valor)}</TableCell>
                  <TableCell>{formatarBRL(comTaxa ? custoTotal : simulacao.dividendos)}</TableCell>
                  {CENARIOS.map(({ id }) => (
                    <TableCell key={id}>{formatarBRL(simulacao.finais[id])}</TableCell>
                  ))}
                </TableRow>
              </TableFooter>
            </Table>
          </div>
          <p className="text-xs text-muted-foreground">
            Cenários hipotéticos, com variações definidas por você: não são previsão nem recomendação.
            {comTaxa
              ? " Valores brutos, sem impostos nem corretagem. A taxa já reduz o valor da cota, então não é descontada de novo. Rendimentos distribuídos pelo ETF não entram na conta."
              : ` Valores brutos, sem impostos, taxas ou custos. Os ${proventos} repetem os últimos 12 meses informados, sem reinvestimento, e podem não se repetir.`}
            {modo === "manual" ? " Os pesos são reescalados para somar 100%." : ""}
            {eua && dolar
              ? ` ${formatarBRL(valor)} equivalem a ${formatarUSD(valor / dolar)} pelo dólar de ${formatarNumero(dolar, 4)}.${comTaxa ? "" : ` Os ${proventos} usam o preço da tabela, que pode estar defasado.`}`
              : ""}
          </p>
        </CardContent>
      </Card>
    </>
  );
}

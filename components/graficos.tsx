"use client";

import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CENARIOS } from "@/config/simulador-acoes";
import type { ParametrosSimulador, ResultadoSimulacao } from "@/lib/acoes/simulador";
import { mesmoValorInvestido } from "@/lib/fixed-income/comparacao";
import type { Oferta, PontoEvolucao, ResultadoOferta } from "@/lib/fixed-income/types";
import { formatarBRL, formatarMeses, formatarNumero } from "@/lib/format";
import { MarcaSerie } from "./lista-ofertas";

const corDaSerie = (cor: number) => `var(--serie-${cor + 1})`;
const DURACAO_GRAFICO_MS = 500;

/**
 * Anima só a primeira exibição. Depois, mudar um parâmetro redesenha na hora: animar a cada
 * ajuste cansaria a leitura. Também evita animação no meio da captura do PDF, que redimensiona
 * os gráficos, e respeita o "Reduzir movimento" do aparelho.
 */
function useAnimarAoAparecer(): boolean {
  const [animar, setAnimar] = useState(
    () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    if (!animar) return;
    const tarefa = setTimeout(() => setAnimar(false), DURACAO_GRAFICO_MS + 400);
    return () => clearTimeout(tarefa);
  }, [animar]);
  return animar;
}
const TEXTO_EIXO = { fill: "var(--eixo)", fontSize: 11 };

function formatarCompacto(valor: number): string {
  return valor >= 1_000_000
    ? `R$ ${formatarNumero(valor / 1_000_000, 1)} mi`
    : `R$ ${formatarNumero(valor / 1_000, 0)} mil`;
}

export function Legenda({ ofertas }: { ofertas: readonly Pick<Oferta, "id" | "nome" | "cor">[] }) {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {ofertas.map((oferta) => (
        <li key={oferta.id} className="flex items-center gap-1.5">
          <MarcaSerie cor={oferta.cor} />
          {oferta.nome}
        </li>
      ))}
    </ul>
  );
}

interface ItemDica {
  dataKey?: unknown;
  value?: unknown;
  color?: string;
}

/** Dica compartilhada, com as séries em ordem decrescente de valor. */
function Dica({
  active,
  payload,
  titulo,
  nomes,
  formatar,
}: {
  active?: boolean;
  payload?: readonly ItemDica[];
  titulo?: string;
  nomes: Record<string, string>;
  formatar: (valor: number) => string;
}) {
  if (!active || !payload?.length) return null;
  const itens = [...payload].sort((a, b) => Number(b.value) - Number(a.value));
  return (
    <div className="rounded-lg bg-popover p-2 text-xs text-popover-foreground shadow-md ring-1 ring-foreground/10">
      {titulo ? <p className="mb-1 font-medium">{titulo}</p> : null}
      <ul className="grid gap-0.5">
        {itens.map((item) => (
          <li key={String(item.dataKey)} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="size-2 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              {nomes[String(item.dataKey)]}
            </span>
            <span className="numeros-tabulares">{formatar(Number(item.value))}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Com totais aplicados diferentes (aportes cortados pelo vencimento, ou títulos sem aportes),
 * comparar o valor final favoreceria quem recebeu mais dinheiro: mostra o ganho líquido.
 */
function GraficoValorLiquido({
  resultados,
  ganho,
}: {
  resultados: ResultadoOferta[];
  ganho: boolean;
}) {
  const animar = useAnimarAoAparecer();
  const valorDe = ({ simulacao }: ResultadoOferta) =>
    ganho ? simulacao.valorLiquido - simulacao.valorInvestido : simulacao.valorLiquido;
  const dados = [...resultados]
    .sort((a, b) => valorDe(b) - valorDe(a))
    .map((resultado) => ({
      nome: resultado.oferta.nome,
      valor: valorDe(resultado),
      cor: resultado.oferta.cor,
    }));
  return (
    <div className="h-80">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={dados} layout="vertical" margin={{ left: 0, right: 92 }} barCategoryGap="28%">
          <XAxis type="number" hide domain={[0, "dataMax"]} />
          <YAxis
            type="category"
            dataKey="nome"
            width={124}
            tick={TEXTO_EIXO}
            axisLine={false}
            tickLine={false}
          />
          <Bar
            dataKey="valor"
            radius={[0, 4, 4, 0]}
            isAnimationActive={animar}
            animationDuration={DURACAO_GRAFICO_MS}
            animationEasing="ease-out"
          >
            {dados.map(({ nome, cor }) => (
              <Cell key={nome} fill={corDaSerie(cor)} />
            ))}
            <LabelList
              dataKey="valor"
              position="right"
              formatter={(valor: unknown) => formatarBRL(Number(valor))}
              style={{ fill: "var(--foreground)", fontSize: 11 }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function GraficoEvolucao({
  ofertas,
  evolucao,
}: {
  ofertas: readonly Oferta[];
  evolucao: PontoEvolucao[];
}) {
  const animar = useAnimarAoAparecer();
  const dados = evolucao.map(({ mes, valores, investido }) => ({ mes, ...valores, investido }));
  const nomes = {
    ...Object.fromEntries(ofertas.map(({ id, nome }) => [id, nome])),
    investido: "Total aplicado",
  };
  const comAportes = evolucao.some(({ investido }) => investido !== undefined);
  return (
    <div className="h-64 @[85rem]:h-72">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={dados} margin={{ left: 4, right: 12, top: 8 }}>
          <CartesianGrid stroke="var(--grade)" vertical={false} />
          <XAxis
            dataKey="mes"
            tick={TEXTO_EIXO}
            axisLine={{ stroke: "var(--grade)" }}
            tickLine={false}
            minTickGap={24}
            tickFormatter={(mes: number) => `${mes}m`}
          />
          <YAxis
            tick={TEXTO_EIXO}
            axisLine={false}
            tickLine={false}
            width={72}
            domain={["auto", "auto"]}
            tickFormatter={formatarCompacto}
          />
          <Tooltip
            content={({ active, payload, label }) => (
              <Dica
                active={active}
                payload={payload as readonly ItemDica[] | undefined}
                titulo={`Mês ${formatarMeses(Number(label)).replace(/\D+$/, "")}`}
                nomes={nomes}
                formatar={formatarBRL}
              />
            )}
          />
          {comAportes ? (
            <Line
              dataKey="investido"
              stroke="var(--eixo)"
              strokeWidth={1.5}
              strokeDasharray="4 4"
              dot={false}
              activeDot={false}
              isAnimationActive={false}
            />
          ) : null}
          {ofertas.map((oferta) => (
            <Line
              key={oferta.id}
              dataKey={oferta.id}
              stroke={corDaSerie(oferta.cor)}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
              isAnimationActive={animar}
              animationDuration={DURACAO_GRAFICO_MS}
              animationEasing="ease-out"
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

interface SerieRadar {
  oferta: Pick<Oferta, "id" | "nome" | "cor">;
  pontuacao: { contribuicoes: { id: string; rotulo: string; notaNormalizada: number }[] };
}

export function GraficoRadar({ resultados }: { resultados: SerieRadar[] }) {
  const animar = useAnimarAoAparecer();
  const [estreito, setEstreito] = useState(false);
  const eixos = resultados[0]?.pontuacao.contribuicoes.map(({ id, rotulo }) => ({ id, rotulo })) ?? [];
  const dados = eixos.map(({ id, rotulo }) => ({
    eixo: rotulo
      .replace(" ao horizonte", "")
      .replace(" líquida", "")
      .replace(/ \(.*\)$/, "")
      .replace("Acessibilidade", estreito ? "Acesso" : "Acessibilidade"),
    ...Object.fromEntries(
      resultados.map(({ oferta, pontuacao }) => [
        oferta.id,
        pontuacao.contribuicoes.find((item) => item.id === id)!.notaNormalizada,
      ]),
    ),
  }));
  const nomes = Object.fromEntries(resultados.map(({ oferta }) => [oferta.id, oferta.nome]));
  return (
    <div className="h-72 @[85rem]:h-80">
      <ResponsiveContainer
        width="100%"
        height="100%"
        onResize={(largura) => setEstreito(largura < 360)}
      >
        {/* No celular, os rótulos laterais não cabem ao lado do radar sem encurtar. */}
        <RadarChart data={dados} outerRadius={estreito ? "55%" : "60%"}>
          <PolarGrid stroke="var(--grade)" />
          <PolarAngleAxis dataKey="eixo" tick={TEXTO_EIXO} />
          <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
          <Tooltip
            content={({ active, payload, label }) => (
              <Dica
                active={active}
                payload={payload as readonly ItemDica[] | undefined}
                titulo={String(label)}
                nomes={nomes}
                formatar={(valor) => formatarNumero(valor, 0)}
              />
            )}
          />
          {resultados.map(({ oferta }) => (
            <Radar
              key={oferta.id}
              dataKey={oferta.id}
              stroke={corDaSerie(oferta.cor)}
              strokeWidth={2}
              fill={corDaSerie(oferta.cor)}
              fillOpacity={0.08}
              isAnimationActive={animar}
              animationDuration={DURACAO_GRAFICO_MS}
              animationEasing="ease-out"
            />
          ))}
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Uma barra por cenário, empilhada por ação: mostra o total e de onde ele vem. */
export function GraficoCenarios({
  itens,
  simulacao,
  parametros,
  proventos,
}: {
  itens: ReadonlyArray<{ ticker: string; cor: number }>;
  simulacao: ResultadoSimulacao;
  parametros: ParametrosSimulador;
  /** O que entra em cada barra além da variação, como "dividendos". Null quando não há. */
  proventos: string | null;
}) {
  const animar = useAnimarAoAparecer();
  const dados = CENARIOS.map(({ id, rotulo }) => ({
    cenario: `${rotulo} (${parametros.variacoes[id] > 0 ? "+" : ""}${formatarNumero(parametros.variacoes[id], 1)}%)`,
    total: simulacao.finais[id],
    ...Object.fromEntries(simulacao.linhas.map(({ ticker, finais }) => [ticker, finais[id]])),
  }));
  const nomes = Object.fromEntries(itens.map(({ ticker }) => [ticker, ticker]));
  const teto = Math.max(parametros.valor, ...dados.map(({ total }) => total)) * 1.14;
  return (
    <div className="grid gap-2">
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={dados} margin={{ left: 4, right: 4, top: 16 }} barCategoryGap="30%">
            <CartesianGrid stroke="var(--grade)" vertical={false} />
            <XAxis
              dataKey="cenario"
              tick={TEXTO_EIXO}
              axisLine={{ stroke: "var(--grade)" }}
              tickLine={false}
              interval={0}
            />
            <YAxis hide domain={[0, teto]} />
            <Tooltip
              cursor={{ fill: "var(--grade)", fillOpacity: 0.4 }}
              content={({ active, payload, label }) => (
                <Dica
                  active={active}
                  payload={payload as readonly ItemDica[] | undefined}
                  titulo={String(label)}
                  nomes={nomes}
                  formatar={formatarBRL}
                />
              )}
            />
            {itens.map(({ ticker, cor }, i) => (
              <Bar
                key={ticker}
                dataKey={ticker}
                stackId="total"
                fill={corDaSerie(cor)}
                stroke="var(--card)"
                strokeWidth={2}
                radius={i === itens.length - 1 ? [4, 4, 0, 0] : 0}
                isAnimationActive={animar}
                animationDuration={DURACAO_GRAFICO_MS}
                animationEasing="ease-out"
              >
                {i === itens.length - 1 ? (
                  <LabelList
                    dataKey="total"
                    position="top"
                    formatter={(valor: unknown) => formatarBRL(Number(valor))}
                    style={{ fill: "var(--foreground)", fontSize: 11 }}
                  />
                ) : null}
              </Bar>
            ))}
            <ReferenceLine
              y={parametros.valor}
              stroke="var(--eixo)"
              strokeDasharray="4 4"
              ifOverflow="extendDomain"
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <Legenda ofertas={itens.map(({ ticker, cor }) => ({ id: ticker, nome: ticker, cor }))} />
      <p className="text-xs text-muted-foreground">
        Linha tracejada: valor simulado.{proventos ? ` Cada barra inclui os ${proventos}.` : ""}
      </p>
    </div>
  );
}

function CardGrafico({
  titulo,
  children,
  rodape,
}: {
  titulo: string;
  children: React.ReactNode;
  rodape?: React.ReactNode;
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{titulo}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-2">
        {children}
        {rodape}
      </CardContent>
    </Card>
  );
}

export function Graficos({
  resultados,
  evolucao,
}: {
  resultados: ResultadoOferta[];
  evolucao: PontoEvolucao[];
}) {
  const ofertas = resultados.map(({ oferta }) => oferta);
  const ganho = !mesmoValorInvestido(resultados);
  return (
    <div className="grid gap-3 @[85rem]:grid-cols-3">
      {/* Um só bloco no PDF: capturados à parte, cada meia largura ocuparia uma página. */}
      <div className="grid gap-3 @3xl:grid-cols-2 @[85rem]:col-span-2" data-pdf-bloco>
        <CardGrafico
          titulo={ganho ? "Ganho líquido" : "Valor líquido final"}
          rodape={
            ganho ? (
              <p className="text-xs text-muted-foreground">
                As ofertas receberam totais diferentes (aportes depois do vencimento ou títulos que
                só aceitam a aplicação inicial): o gráfico mostra o valor final menos o aplicado.
              </p>
            ) : undefined
          }
        >
          <GraficoValorLiquido resultados={resultados} ganho={ganho} />
        </CardGrafico>
        <CardGrafico titulo="Perfil por indicador" rodape={<Legenda ofertas={ofertas} />}>
          <GraficoRadar resultados={resultados} />
        </CardGrafico>
      </div>
      <div className="grid" data-pdf-bloco>
        <CardGrafico
          titulo="Evolução do patrimônio líquido"
          rodape={
            <>
              <Legenda ofertas={ofertas} />
              <p className="text-xs text-muted-foreground">
                Valor líquido se resgatado em cada mês, com o CDI médio projetado. Os degraus vêm
                da queda do IR por prazo. Linhas retas indicam dinheiro vencido, sem reinvestimento
                projetado.
                {evolucao.some(({ investido }) => investido !== undefined)
                  ? " A linha tracejada é o total aplicado, com os aportes mensais."
                  : null}
              </p>
            </>
          }
        >
          <GraficoEvolucao ofertas={ofertas} evolucao={evolucao} />
        </CardGrafico>
      </div>
    </div>
  );
}

/** Taxa de compra semanal de um título do Tesouro, com a de hoje como linha de referência. */
export function GraficoHistoricoTaxa({
  serie,
  taxaAtual,
}: {
  serie: readonly (readonly [string, number])[];
  taxaAtual: number;
}) {
  const animar = useAnimarAoAparecer();
  const dados = serie.map(([data, taxa]) => ({ data, taxa }));
  const formatarTaxa = (taxa: number) => `${formatarNumero(taxa, 2)}%`;
  const formatarMes = (data: string) =>
    new Date(`${data}T12:00:00Z`).toLocaleDateString("pt-BR", { month: "short", year: "2-digit", timeZone: "UTC" });
  return (
    <div className="h-40">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={dados} margin={{ left: 0, right: 8, top: 8 }}>
          <CartesianGrid stroke="var(--grade)" vertical={false} />
          <XAxis
            dataKey="data"
            tick={TEXTO_EIXO}
            axisLine={{ stroke: "var(--grade)" }}
            tickLine={false}
            minTickGap={32}
            tickFormatter={formatarMes}
          />
          <YAxis
            tick={TEXTO_EIXO}
            axisLine={false}
            tickLine={false}
            width={48}
            domain={["auto", "auto"]}
            tickFormatter={formatarTaxa}
          />
          <ReferenceLine y={taxaAtual} stroke="var(--eixo)" strokeDasharray="4 4" />
          <Tooltip
            content={({ active, payload, label }) => (
              <Dica
                active={active}
                payload={payload as readonly ItemDica[] | undefined}
                titulo={new Date(`${label}T12:00:00Z`).toLocaleDateString("pt-BR", { timeZone: "UTC" })}
                nomes={{ taxa: "Taxa de compra" }}
                formatar={formatarTaxa}
              />
            )}
          />
          <Line
            dataKey="taxa"
            stroke="var(--serie-1)"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 3 }}
            isAnimationActive={animar}
            animationDuration={DURACAO_GRAFICO_MS}
            animationEasing="ease-out"
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatarVolume } from "@/lib/acoes/comparacao";
import type { MercadoAcoes, ResultadoAcao } from "@/lib/acoes/types";
import { formatarData, formatarNumero, formatarPercentual } from "@/lib/format";
import { soDiferencas } from "@/lib/resumo-tabela";
import { Ajuda } from "./campos";
import { MarcaSerie } from "./lista-ofertas";
import { ComparacaoEmPares } from "./comparacao-em-pares";
import { CriterioMelhor, FiltroDiferencas, LinhaDeGrupo, ResumoTabela } from "./resumo-tabela";

interface Linha {
  rotulo: string;
  /** Título do bloco na tabela. Linhas do mesmo grupo ficam em sequência. */
  grupo: string;
  ajuda: string;
  /** Valor comparado; ausente ou null não entra no destaque. */
  valor?: (resultado: ResultadoAcao) => number | null;
  texto: (resultado: ResultadoAcao) => string;
  melhor?: "maior" | "menor";
}

const nd = (valor: number | null, formatar: (n: number) => string) =>
  valor === null ? "n/d" : formatar(valor);

const linhasDe = (mercado: MercadoAcoes): Linha[] => [
  {
    rotulo: "Setor",
    grupo: "Empresa",
    ajuda:
      mercado.id === "eua"
        ? "Grupo de setores definido pelo código que a empresa informa à SEC. Múltiplos considerados normais variam entre setores."
        : "Setor informado pela empresa à CVM. Múltiplos considerados normais variam entre setores.",
    texto: ({ acao }) => acao.setor || "n/d",
  },
  {
    rotulo: "Preço",
    grupo: "Empresa",
    ajuda: "Último preço disponível da ação.",
    texto: ({ metricas }) => mercado.formatarMoeda(metricas.preco),
  },
  {
    rotulo: "Valor de mercado",
    grupo: "Empresa",
    ajuda: "Preço desta classe multiplicado por todas as ações da empresa. É uma estimativa em empresas com classes de ações de preços diferentes.",
    texto: ({ metricas }) => formatarVolume(metricas.valorMercado, mercado),
  },
  {
    rotulo: "Último balanço",
    grupo: "Empresa",
    ajuda: `Data do balanço mais recente na ${mercado.id === "eua" ? "SEC" : "CVM"}. Empresas publicam em datas diferentes.`,
    texto: ({ acao }) => formatarData(acao.dataBalanco),
  },
  {
    rotulo: "P/L",
    grupo: "Preço",
    ajuda: "Preço dividido pelo lucro por ação dos últimos 12 meses. Menor costuma significar mais barata, mas também pode refletir risco ou lucro passageiro.",
    valor: ({ metricas }) => metricas.pl,
    texto: ({ metricas }) => nd(metricas.pl, (n) => formatarNumero(n, 1)),
    melhor: "menor",
  },
  {
    rotulo: "P/VP",
    grupo: "Preço",
    ajuda: "Preço dividido pelo patrimônio por ação. Abaixo de 1, a ação custa menos que o patrimônio contábil.",
    valor: ({ metricas }) => metricas.pvp,
    texto: ({ metricas }) => nd(metricas.pvp, (n) => formatarNumero(n, 2)),
    melhor: "menor",
  },
  {
    rotulo: "ROE",
    grupo: "Rentabilidade",
    ajuda: "Lucro de 12 meses dividido pelo patrimônio líquido.",
    valor: ({ metricas }) => metricas.roe,
    texto: ({ metricas }) => nd(metricas.roe, (n) => formatarPercentual(n, 1)),
    melhor: "maior",
  },
  {
    rotulo: "Margem líquida",
    grupo: "Rentabilidade",
    ajuda: "Parte da receita que vira lucro. Em bancos, é calculada sobre as receitas de intermediação e não é comparável à de outros setores.",
    valor: ({ metricas }) => metricas.margemLiquida,
    texto: ({ metricas }) => nd(metricas.margemLiquida, (n) => formatarPercentual(n, 1)),
    melhor: "maior",
  },
  {
    rotulo: "Dividend yield",
    grupo: "Dívida e dividendos",
    ajuda:
      mercado.id === "eua"
        ? "Dividendos do último ano fechado sobre o valor de mercado. Pagamentos extraordinários inflam este número."
        : "Dividendos e JCP do último ano fechado sobre o valor de mercado. Pagamentos extraordinários inflam este número.",
    valor: ({ metricas }) => metricas.dividendYield,
    texto: ({ metricas }) => formatarPercentual(metricas.dividendYield, 1),
    melhor: "maior",
  },
  {
    rotulo: "Dívida líquida / EBIT",
    grupo: "Dívida e dividendos",
    ajuda: "Quantos anos de lucro operacional seriam necessários para pagar a dívida líquida. Não se aplica a bancos e seguradoras.",
    valor: ({ acao, metricas }) =>
      acao.dividaLiquida === null ? null : metricas.caixaLiquido ? 0 : metricas.dividaLiquidaEbit,
    texto: ({ acao, metricas }) =>
      acao.dividaLiquida === null
        ? acao.financeiro
          ? "Não se aplica"
          : "Não identificada"
        : metricas.caixaLiquido
          ? "Caixa líquido"
          : nd(metricas.dividaLiquidaEbit, (n) => formatarNumero(n, 1)),
    melhor: "menor",
  },
  ...(mercado.id === "eua"
    ? []
    : [
        {
          rotulo: "Liquidez por pregão",
          grupo: "Negociação",
          ajuda: "Volume financeiro médio dos últimos 5 pregões.",
          valor: ({ metricas }: ResultadoAcao) => metricas.volume,
          texto: ({ metricas }: ResultadoAcao) => formatarVolume(metricas.volume),
          melhor: "maior" as const,
        },
      ]),
  {
    rotulo: "Nota final",
    grupo: "Resultado",
    ajuda: "Soma ponderada dos indicadores, limitada a 49 quando há alerta importante.",
    valor: ({ pontuacao }) => pontuacao.nota,
    texto: ({ pontuacao }) => String(pontuacao.nota),
    melhor: "maior",
  },
];

function extremos(linha: Linha, resultados: readonly ResultadoAcao[]) {
  if (!linha.valor || !linha.melhor) return { melhor: null, pior: null };
  const valores = resultados.map(linha.valor).filter((valor) => valor !== null);
  if (valores.length < 2) return { melhor: null, pior: null };
  const maior = Math.max(...valores);
  const menor = Math.min(...valores);
  if (maior === menor) return { melhor: null, pior: null };
  return linha.melhor === "maior" ? { melhor: maior, pior: menor } : { melhor: menor, pior: maior };
}

/** Só a melhor de cada linha ganha cor: o restante fica neutro para os valores respirarem. */
const DESTAQUE_MELHOR = {
  color: "var(--positivo)",
  backgroundColor: "color-mix(in srgb, var(--positivo) 10%, transparent)",
};

export function TabelaAcoes({
  resultados,
  mercado,
}: {
  resultados: ResultadoAcao[];
  mercado: MercadoAcoes;
}) {
  const [soDiferentes, setSoDiferentes] = useState(false);
  const todas = linhasDe(mercado);
  const diferentes = soDiferencas(todas, resultados, ({ grupo }) => grupo === "Resultado");
  const linhas = soDiferentes ? diferentes : todas;
  return (
    <>
      <ResumoTabela
        linhas={todas.filter(({ grupo }) => grupo !== "Resultado")}
        resultados={resultados}
        nome={({ acao }) => acao.t}
      />
      <FiltroDiferencas
        ligado={soDiferentes}
        ocultas={todas.length - diferentes.length}
        onChange={setSoDiferentes}
      />
      {/* No celular em pé, duas ações por vez; a tabela completa fica para telas maiores e o PDF. */}
      <div className="tabela-pares sm:hidden">
        <ComparacaoEmPares
          linhas={linhas}
          resultados={resultados}
          id={({ acao }) => acao.t}
          nome={({ acao }) => acao.t}
          cor={({ cor }) => cor}
          nota={({ pontuacao }) => pontuacao.nota}
          destaque="melhor"
        />
      </div>
      {/* Com altura limitada no tablet, os códigos das ações seguem visíveis ao rolar a tabela. */}
      <Table
        className="numeros-tabulares text-xs @[85rem]:text-sm"
        classeContainer="tabela-completa max-sm:hidden max-lg:max-h-[calc(100dvh-14rem)] max-lg:overflow-y-auto"
      >
        <TableHeader>
          <TableRow>
            <TableHead className="sticky top-0 left-0 z-30 min-w-36 bg-card">Indicador</TableHead>
            {resultados.map(({ acao, cor }) => (
              <TableHead key={acao.t} className="sticky top-0 z-20 min-w-32 bg-card">
                <span className="flex items-center gap-1.5">
                  <MarcaSerie cor={cor} />
                  {acao.t}
                </span>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {linhas.flatMap((linha, i) => {
            const { melhor, pior } = extremos(linha, resultados);
            const novoGrupo = linhas[i - 1]?.grupo !== linha.grupo;
            return [
              ...(novoGrupo
                ? [
                    <LinhaDeGrupo
                      key={`grupo-${linha.grupo}`}
                      rotulo={linha.grupo}
                      colunas={resultados.length + 1}
                    />,
                  ]
                : []),
              <TableRow key={linha.rotulo}>
                <TableCell className="sticky left-0 z-10 whitespace-normal bg-card font-medium">
                  <span className="grid gap-0.5">
                    <span className="flex items-center gap-1">
                      {linha.rotulo}
                      <Ajuda titulo={linha.rotulo}>{linha.ajuda}</Ajuda>
                    </span>
                    <CriterioMelhor melhor={linha.melhor} />
                  </span>
                </TableCell>
                {resultados.map((resultado) => {
                  const valor = linha.valor?.(resultado) ?? null;
                  const ehMelhor = melhor !== null && valor === melhor;
                  const ehPior = pior !== null && valor === pior;
                  return (
                    <TableCell
                      key={resultado.acao.t}
                      className="whitespace-normal"
                      style={ehMelhor ? DESTAQUE_MELHOR : undefined}
                    >
                      <span className="inline-flex items-center gap-1">
                        {ehMelhor ? <ArrowUp className="size-3" aria-label="Melhor" /> : null}
                        {ehPior ? (
                          <ArrowDown className="size-3 text-muted-foreground" aria-label="Pior" />
                        ) : null}
                        {linha.texto(resultado)}
                      </span>
                    </TableCell>
                  );
                })}
              </TableRow>,
            ];
          })}
        </TableBody>
      </Table>
    </>
  );
}

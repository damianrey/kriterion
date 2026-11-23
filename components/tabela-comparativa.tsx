"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { RENDA_FIXA_BANCARIA } from "@/config/classes/renda-fixa-bancaria";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { IdIndicador, ResultadoOferta } from "@/lib/fixed-income/types";
import { formatarBRL, formatarData, formatarNumero, formatarPercentual } from "@/lib/format";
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
  /** Valor comparado; null não destaca a linha. */
  valor?: (resultado: ResultadoOferta) => number;
  texto: (resultado: ResultadoOferta) => string;
  melhor?: "maior" | "menor";
  /** Linha que só aparece quando há título do Tesouro na comparação. */
  soComTesouro?: boolean;
  /** Linha que só aparece com aportes mensais. */
  soComAportes?: boolean;
}

function linhaIndicador(id: IdIndicador): Linha {
  const definicao = RENDA_FIXA_BANCARIA.indicadores.find((item) => item.id === id)!;
  const contribuicao = (resultado: ResultadoOferta) =>
    resultado.pontuacao.contribuicoes.find((item) => item.id === id)!;
  return {
    rotulo: definicao.rotulo,
    grupo: "Indicadores da nota",
    ajuda: definicao.descricao,
    valor: (resultado) => contribuicao(resultado).notaNormalizada,
    texto: (resultado) => {
      const item = contribuicao(resultado);
      return `${formatarNumero(item.notaNormalizada, 0)} · ${item.valorTexto}`;
    },
    melhor: "maior",
  };
}

const LINHAS: Linha[] = [
  {
    rotulo: "Data de resgate considerada",
    grupo: "Na data de resgate",
    ajuda: "Vencimento, se ele cair dentro do horizonte; caso contrário, o fim do horizonte.",
    texto: ({ simulacao }) => formatarData(simulacao.dataResgate),
  },
  {
    rotulo: "Total aplicado",
    grupo: "Na data de resgate",
    ajuda: "Aplicação inicial mais os aportes mensais feitos até o resgate. Aportes depois do vencimento não entram.",
    texto: ({ simulacao }) => formatarBRL(simulacao.valorInvestido),
    soComAportes: true,
  },
  {
    rotulo: "Valor bruto final",
    grupo: "Na data de resgate",
    ajuda: "Quanto o investimento vale na data de resgate, antes dos impostos.",
    valor: ({ simulacao }) => simulacao.valorBruto,
    texto: ({ simulacao }) => formatarBRL(simulacao.valorBruto),
    melhor: "maior",
  },
  {
    rotulo: "IR e IOF",
    grupo: "Na data de resgate",
    ajuda: "Impostos descontados do rendimento no resgate.",
    valor: ({ simulacao }) => simulacao.ir + simulacao.iof,
    texto: ({ simulacao }) => formatarBRL(simulacao.ir + simulacao.iof),
    melhor: "menor",
  },
  {
    rotulo: "IR médio dos aportes",
    grupo: "Na data de resgate",
    ajuda: "IR pago dividido pelo rendimento tributável, somando todos os aportes. Cada aporte segue a tabela regressiva pelo próprio prazo, então os mais recentes pagam mais.",
    valor: ({ simulacao }) => simulacao.aliquotaIR,
    texto: ({ simulacao }) => formatarPercentual(simulacao.aliquotaIR * 100, 1),
    melhor: "menor",
    soComAportes: true,
  },
  {
    rotulo: "Taxa de custódia",
    grupo: "Na data de resgate",
    ajuda:
      "Tarifa da B3 no Tesouro Direto: 0,20% ao ano sobre o saldo. No Tesouro Selic, só o que passa de R$ 10 mil paga. Renda+ e Educa+ só pagam na venda antes do vencimento ou em parcelas acima da isenção. CDB, LCI e LCA não têm.",
    valor: ({ simulacao }) => simulacao.custodia,
    texto: ({ simulacao }) => formatarBRL(simulacao.custodia),
    melhor: "menor",
    soComTesouro: true,
  },
  {
    rotulo: "Valor líquido final",
    grupo: "Na data de resgate",
    ajuda: "O que chega à sua conta depois de IR e IOF, na data de resgate. Ofertas que vencem antes acumulam por menos tempo: para comparar prazos diferentes, use as linhas em % do CDI.",
    valor: ({ simulacao }) => simulacao.valorLiquido,
    texto: ({ simulacao }) => formatarBRL(simulacao.valorLiquido),
    melhor: "maior",
  },
  {
    rotulo: "Ganho líquido",
    grupo: "Na data de resgate",
    ajuda: "Valor líquido final menos o total aplicado. Com aportes, compare por aqui ou pelas linhas em % do CDI: ofertas que vencem antes recebem menos aportes.",
    valor: ({ simulacao }) => simulacao.valorLiquido - simulacao.valorInvestido,
    texto: ({ simulacao }) => formatarBRL(simulacao.valorLiquido - simulacao.valorInvestido),
    melhor: "maior",
    soComAportes: true,
  },
  {
    rotulo: "Rentabilidade líquida ao ano",
    grupo: "Rentabilidade",
    ajuda: "Ganho líquido convertido para uma taxa anual, o que permite comparar prazos diferentes.",
    valor: ({ simulacao }) => simulacao.rentabilidadeLiquidaAa,
    texto: ({ simulacao }) => formatarPercentual(simulacao.rentabilidadeLiquidaAa),
    melhor: "maior",
  },
  {
    rotulo: "Líquido em % do CDI",
    grupo: "Rentabilidade",
    ajuda: "Rendimento depois dos impostos em relação ao CDI bruto. É a métrica principal de comparação.",
    valor: ({ simulacao }) => simulacao.pctCdiBruto,
    texto: ({ simulacao }) => `${formatarPercentual(simulacao.pctCdiBruto, 1)} do CDI`,
    melhor: "maior",
  },
  {
    rotulo: "% do CDI líquido",
    grupo: "Rentabilidade",
    ajuda: "Compara com um CDB de 100% do CDI após os mesmos impostos. 100% significa empate; é o que entra na nota.",
    valor: ({ simulacao }) => simulacao.pctCdiLiquido,
    texto: ({ simulacao }) => formatarPercentual(simulacao.pctCdiLiquido, 1),
    melhor: "maior",
  },
  {
    rotulo: "CDB equivalente",
    grupo: "Rentabilidade",
    ajuda: "Quanto um CDB tributado precisaria render, no mesmo prazo, para empatar com esta oferta. Útil para comparar LCI e LCA com CDBs.",
    valor: ({ simulacao }) => simulacao.cdbEquivalentePctCdi,
    texto: ({ simulacao }) =>
      `${formatarPercentual(simulacao.cdbEquivalentePctCdi, 1)} do CDI (${formatarPercentual(simulacao.cdbEquivalenteTaxaAa)} a.a.)`,
    melhor: "maior",
  },
  linhaIndicador("liquidez"),
  linhaIndicador("seguranca"),
  linhaIndicador("aderencia"),
  linhaIndicador("acessibilidade"),
  {
    rotulo: "Nota final",
    grupo: "Resultado",
    ajuda: "Soma ponderada dos indicadores, limitada a 49 quando há alerta importante.",
    valor: ({ pontuacao }) => pontuacao.nota,
    texto: ({ pontuacao }) => String(pontuacao.nota),
    melhor: "maior",
  },
];

function extremos(linha: Linha, resultados: readonly ResultadoOferta[]) {
  if (!linha.valor || !linha.melhor) return { melhor: null, pior: null };
  const valores = resultados.map(linha.valor);
  const maior = Math.max(...valores);
  const menor = Math.min(...valores);
  // Diferença menor que um centavo não é vantagem real.
  if (maior - menor < 0.005) return { melhor: null, pior: null };
  return linha.melhor === "maior"
    ? { melhor: maior, pior: menor }
    : { melhor: menor, pior: maior };
}

export function TabelaComparativa({ resultados }: { resultados: ResultadoOferta[] }) {
  const [soDiferentes, setSoDiferentes] = useState(false);
  const temTesouro = resultados.some(({ oferta }) => oferta.tipo === "Tesouro");
  const temAportes = resultados.some(({ simulacao }) => simulacao.aportes);
  const aplicaveis = LINHAS.filter(
    (linha) => (temTesouro || !linha.soComTesouro) && (temAportes || !linha.soComAportes),
  );
  const diferentes = soDiferencas(aplicaveis, resultados, ({ grupo }) => grupo === "Resultado");
  const linhas = soDiferentes ? diferentes : aplicaveis;
  return (
    <div className="grid gap-3">
      <ResumoTabela
        linhas={aplicaveis.filter(({ rotulo }) => rotulo !== "Nota final")}
        resultados={resultados}
        nome={({ oferta }) => oferta.nome}
        diferencaMinima={0.005}
      />
      <FiltroDiferencas
        ligado={soDiferentes}
        ocultas={aplicaveis.length - diferentes.length}
        onChange={setSoDiferentes}
      />
      {/* No celular em pé, duas ofertas por vez; a tabela completa fica para telas maiores e o PDF. */}
      <div className="tabela-pares sm:hidden">
        <ComparacaoEmPares
          linhas={linhas}
          resultados={resultados}
          id={({ oferta }) => oferta.id}
          nome={({ oferta }) => oferta.nome}
          cor={({ oferta }) => oferta.cor}
          nota={({ pontuacao }) => pontuacao.nota}
          destaque="melhor-e-pior"
          diferencaMinima={0.005}
        />
      </div>
      <div className="tabela-completa overflow-x-auto max-sm:hidden">
        <Table className="numeros-tabulares text-xs @[85rem]:text-sm">
          <TableHeader>
            <TableRow>
              <TableHead className="sticky left-0 z-10 min-w-40 bg-card">Indicador</TableHead>
              {resultados.map(({ oferta }) => (
                <TableHead key={oferta.id} className="min-w-36 whitespace-normal">
                  <span className="flex items-center gap-1.5">
                    <MarcaSerie cor={oferta.cor} />
                    {oferta.nome}
                  </span>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {linhas.flatMap((linha, i) => {
              const { melhor, pior } = extremos(linha, resultados);
              return [
                ...(linhas[i - 1]?.grupo !== linha.grupo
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
                    const valor = linha.valor?.(resultado);
                    const ehMelhor = melhor !== null && valor === melhor;
                    const ehPior = pior !== null && valor === pior;
                    return (
                      <TableCell
                        key={resultado.oferta.id}
                        className="whitespace-normal"
                        style={
                          ehMelhor
                            ? {
                                color: "var(--positivo)",
                                backgroundColor: "color-mix(in srgb, var(--positivo) 10%, transparent)",
                              }
                            : ehPior
                              ? {
                                  color: "var(--negativo)",
                                  backgroundColor:
                                    "color-mix(in srgb, var(--negativo) 10%, transparent)",
                                }
                              : undefined
                        }
                      >
                        <span className="inline-flex items-center gap-1">
                          {ehMelhor ? <ArrowUp className="size-3" aria-label="Melhor" /> : null}
                          {ehPior ? <ArrowDown className="size-3" aria-label="Pior" /> : null}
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
    </div>
    </div>
  );
}

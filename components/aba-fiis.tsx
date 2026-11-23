"use client";

import { useEffect, useMemo, useState, type ReactNode, type RefObject } from "react";
import { ArrowUp, X } from "lucide-react";
import { FIIS, rotuloDoTipo } from "@/config/classes/fiis";
import { OPCOES_PERFIL } from "@/config/rotulos";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatarVolume } from "@/lib/acoes/comparacao";
import type { ConfiguracaoSimulador } from "@/lib/acoes/simulador";
import type { AcaoSelecionada } from "@/lib/acoes/types";
import { resolverPesos } from "@/lib/engine/pontuacao";
import type { Pesos } from "@/lib/engine/types";
import { MAX_OFERTAS, MIN_OFERTAS, proximaCor } from "@/lib/estado";
import { compararFiis } from "@/lib/fiis/comparacao";
import { medianasPorSegmento, type MedianasSegmento } from "@/lib/fiis/setor";
import type { BaseFiis, IdIndicadorFii, ResultadoFii } from "@/lib/fiis/types";
import { diasCorridos } from "@/lib/fixed-income/calendario";
import type { Investidor } from "@/lib/fixed-income/types";
import { formatarBRL, formatarData, formatarNumero, formatarPercentual } from "@/lib/format";
import { soDiferencas } from "@/lib/resumo-tabela";
import { buscarJson } from "@/lib/buscar";
import { cn } from "@/lib/utils";
import { AjustePesos } from "./ajuste-pesos";
import { EstrelaCarteira } from "./carteira";
import { CabecalhoPainel, classesPainelLateral, ID_PAINEL_PARAMETROS } from "./barra-navegacao";
import { DetalheNota, ListaAlertas, Selo } from "./cards-resultado";
import { Ajuda, CampoNumero, CampoSelect } from "./campos";
import { COLUNAS_POR_OFERTA, MarcaSerie } from "./lista-ofertas";
import { ReferenciaSetor } from "./referencia-setor";
import { descreverRadar, letraDoIndicador, MiniRadar } from "./mini-radar";
import { Alternador } from "./painel-investidor";
import { ComparacaoEmPares } from "./comparacao-em-pares";
import { CriterioMelhor, FiltroDiferencas, LinhaDeGrupo, ResumoTabela } from "./resumo-tabela";
import { DataDosDados, MaisSobreOsDados } from "./data-dos-dados";
import { EsqueletoResultado } from "./esqueleto";
import { SeloAcao } from "./selo-acao";
import { SimuladorAcoes } from "./simulador-acoes";

const DIAS_PARA_BASE_DEFASADA = 7;

interface Linha {
  rotulo: string;
  /** Título do bloco na tabela. Linhas do mesmo grupo ficam em sequência. */
  grupo: string;
  ajuda: string;
  texto: (resultado: ResultadoFii) => string;
  valor?: (resultado: ResultadoFii) => number;
  melhor?: "maior" | "menor";
  /** Mediana do segmento mostrada sob o valor. */
  mediana?: { campo: keyof MedianasSegmento["valores"]; formatar: (n: number) => string };
}

const partes = ({ fii }: ResultadoFii) => {
  const { imoveis, papel, fundos } = fii.composicao;
  return [
    imoveis > 0.005 ? `${formatarPercentual(imoveis * 100, 0)} imóveis` : null,
    papel > 0.005 ? `${formatarPercentual(papel * 100, 0)} recebíveis` : null,
    fundos > 0.005 ? `${formatarPercentual(fundos * 100, 0)} FIIs` : null,
  ]
    .filter(Boolean)
    .join(", ");
};

const LINHA_NOTA: Linha = {
  rotulo: "Nota",
  grupo: "Resultado",
  ajuda: "Soma ponderada dos indicadores, limitada a 49 quando há alerta importante.",
  texto: ({ pontuacao }) => String(pontuacao.nota),
  valor: ({ pontuacao }) => pontuacao.nota,
  melhor: "maior",
};

const LINHAS: Linha[] = [
  {
    rotulo: "Tipo",
    grupo: "Fundo",
    ajuda: "Calculado pela carteira informada à CVM: 60% ou mais em imóveis é tijolo, em recebíveis é papel, e em cotas de outros FIIs é fundo de fundos. Abaixo disso, é híbrido.",
    texto: ({ fii }) => rotuloDoTipo(fii.tipo),
  },
  {
    rotulo: "Carteira",
    grupo: "Fundo",
    ajuda: "Divisão entre imóveis, recebíveis (CRI, LCI e similares) e cotas de outros FIIs. Caixa e títulos públicos ficam de fora.",
    texto: partes,
  },
  {
    rotulo: "Segmento declarado",
    grupo: "Fundo",
    ajuda: "Segmento que o próprio fundo informa à CVM. Nem sempre corresponde à carteira.",
    texto: ({ fii }) => fii.segmento || "n/d",
  },
  {
    rotulo: "Cotistas",
    grupo: "Fundo",
    ajuda: "Número de cotistas no último informe.",
    texto: ({ fii }) => formatarNumero(fii.cotistas, 0),
  },
  {
    rotulo: "Último informe",
    grupo: "Fundo",
    ajuda: "Mês de referência do informe mensal mais recente na CVM.",
    texto: ({ fii }) => formatarData(fii.dataInforme),
  },
  {
    rotulo: "Rendimento em 12 meses",
    grupo: "Rendimentos",
    ajuda: "Rendimentos por cota dos últimos 12 meses de informe divididos pelo preço atual.",
    texto: ({ metricas }) => formatarPercentual(metricas.dividendYield, 1),
    valor: ({ metricas }) => metricas.dividendYield,
    melhor: "maior",
    mediana: { campo: "dividendYield", formatar: (n) => formatarPercentual(n, 1) },
  },
  {
    rotulo: "Rendimento por cota",
    grupo: "Rendimentos",
    ajuda: "Soma estimada dos rendimentos por cota em 12 meses, a partir do informe mensal.",
    texto: ({ fii }) => formatarBRL(fii.rendimento12m),
  },
  {
    rotulo: "Variação dos rendimentos",
    grupo: "Rendimentos",
    ajuda: "Desvio padrão dividido pela média dos rendimentos mensais. Quanto menor, mais estáveis.",
    texto: ({ fii }) => formatarPercentual(fii.variacaoRendimento * 100, 0),
    valor: ({ fii }) => fii.variacaoRendimento,
    melhor: "menor",
  },
  {
    rotulo: "Preço da cota",
    grupo: "Preço",
    ajuda: "Último fechamento na B3.",
    texto: ({ fii }) => formatarBRL(fii.preco),
  },
  {
    rotulo: "P/VP",
    grupo: "Preço",
    ajuda: "Preço dividido pelo valor patrimonial da cota no último informe.",
    texto: ({ metricas }) => formatarNumero(metricas.pvp, 2),
    valor: ({ metricas }) => metricas.pvp,
    melhor: "menor",
    mediana: { campo: "pvp", formatar: (n) => formatarNumero(n, 2) },
  },
  {
    rotulo: "Taxas ao ano",
    grupo: "Custo, liquidez e tamanho",
    ajuda: "Administração e gestão pagas nos últimos 12 meses, em % do patrimônio.",
    texto: ({ fii }) => formatarPercentual(fii.taxaAdm, 2),
    valor: ({ fii }) => fii.taxaAdm,
    melhor: "menor",
  },
  {
    rotulo: "Liquidez por pregão",
    grupo: "Custo, liquidez e tamanho",
    ajuda: "Volume financeiro médio dos últimos 5 pregões.",
    texto: ({ fii }) => formatarVolume(fii.volume),
    valor: ({ fii }) => fii.volume,
    melhor: "maior",
  },
  {
    rotulo: "Patrimônio",
    grupo: "Custo, liquidez e tamanho",
    ajuda: "Patrimônio líquido no último informe à CVM.",
    texto: ({ fii }) => formatarVolume(fii.patrimonio),
    valor: ({ fii }) => fii.patrimonio,
    melhor: "maior",
  },
  LINHA_NOTA,
];

const DESTAQUE_MELHOR = {
  color: "var(--positivo)",
  backgroundColor: "color-mix(in srgb, var(--positivo) 10%, transparent)",
};

function melhorDaLinha({ valor, melhor }: Linha, resultados: readonly ResultadoFii[]) {
  if (!valor || !melhor) return null;
  const valores = resultados.map(valor);
  const maior = Math.max(...valores);
  const menor = Math.min(...valores);
  if (maior === menor) return null;
  return melhor === "maior" ? maior : menor;
}

/** De onde vêm as medianas mostradas sob o rendimento e o P/VP. */
function descreverReferencia({ segmento }: ResultadoFii["fii"], { rotulo, fundos }: MedianasSegmento): string {
  return rotulo === segmento
    ? `Referência: mediana de ${fundos} fundos do segmento`
    : `Referência: mediana de ${fundos} ${rotulo}`;
}

function TabelaFiis({
  resultados,
  destacar,
  medianas,
}: {
  resultados: readonly ResultadoFii[];
  destacar: boolean;
  /** Medianas de DY e P/VP do segmento de cada fundo, para referência. */
  medianas?: (fii: ResultadoFii["fii"]) => MedianasSegmento;
}) {
  const [soDiferentes, setSoDiferentes] = useState(false);
  const diferentes = soDiferencas(LINHAS, resultados, (linha) => linha === LINHA_NOTA);
  const visiveis = soDiferentes ? diferentes : LINHAS;
  return (
    <>
      <FiltroDiferencas
        ligado={soDiferentes}
        ocultas={LINHAS.length - diferentes.length}
        onChange={setSoDiferentes}
      />
      {/* No celular em pé, dois por vez; a tabela completa fica para telas maiores e o PDF. Tipos
          diferentes não formam ranking: sem cores e na ordem da lista. */}
      <div className="tabela-pares sm:hidden">
        <ComparacaoEmPares
          linhas={visiveis}
          resultados={resultados}
          id={({ fii }) => fii.t}
          nome={({ fii }) => fii.t}
          cor={({ cor }) => cor}
          nota={destacar ? ({ pontuacao }) => pontuacao.nota : undefined}
          destaque={destacar ? "melhor" : "nenhum"}
        />
      </div>
      <Table
        className="numeros-tabulares text-xs @[85rem]:text-sm"
        classeContainer="tabela-completa max-sm:hidden max-lg:max-h-[calc(100dvh-14rem)] max-lg:overflow-y-auto"
      >
        <TableHeader>
          <TableRow>
            <TableHead className="sticky top-0 left-0 z-30 min-w-36 bg-card">Indicador</TableHead>
            {resultados.map(({ fii, cor }) => (
              <TableHead key={fii.t} className="sticky top-0 z-20 min-w-32 bg-card">
                <span className="flex items-center gap-1.5">
                  <MarcaSerie cor={cor} />
                  {fii.t}
                </span>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {visiveis.flatMap((linha, i) => {
            const melhor = destacar ? melhorDaLinha(linha, resultados) : null;
            return [
              ...(visiveis[i - 1]?.grupo !== linha.grupo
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
                  const ehMelhor = melhor !== null && linha.valor?.(resultado) === melhor;
                  return (
                    <TableCell
                      key={resultado.fii.t}
                      className="whitespace-normal"
                      style={ehMelhor ? DESTAQUE_MELHOR : undefined}
                    >
                      <span className="inline-flex items-center gap-1">
                        {ehMelhor ? <ArrowUp className="size-3" aria-label="Melhor" /> : null}
                        {linha.texto(resultado)}
                      </span>
                      {linha.mediana && medianas ? (
                        <ReferenciaSetor
                          valor={linha.valor?.(resultado)}
                          mediana={medianas(resultado.fii).valores[linha.mediana.campo]}
                          formatar={linha.mediana.formatar}
                          rotulo={medianas(resultado.fii).rotulo}
                        />
                      ) : null}
                      {linha.rotulo === "Segmento declarado" && medianas ? (
                        <span className="block text-[0.7rem] leading-tight text-muted-foreground">
                          {descreverReferencia(resultado.fii, medianas(resultado.fii))}
                        </span>
                      ) : null}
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

function FonteDeDados({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <p>
      <strong className="font-medium text-foreground">{rotulo}:</strong> {children}
    </p>
  );
}

export function AbaFiis({
  selecao,
  investidor,
  dataBase,
  pesosManuais,
  simulador,
  painelAberto,
  refResultado,
  onSelecaoChange,
  onInvestidorChange,
  onPesosChange,
  onSimuladorChange,
  onPainelChange,
}: {
  selecao: AcaoSelecionada[];
  investidor: Investidor;
  dataBase: string;
  pesosManuais: Pesos<IdIndicadorFii> | null;
  simulador: ConfiguracaoSimulador;
  painelAberto: boolean;
  refResultado: RefObject<HTMLDivElement | null>;
  onSelecaoChange: (selecao: AcaoSelecionada[]) => void;
  onInvestidorChange: (parcial: Partial<Investidor>) => void;
  onPesosChange: (pesos: Pesos<IdIndicadorFii> | null) => void;
  onSimuladorChange: (simulador: ConfiguracaoSimulador) => void;
  onPainelChange: (aberto: boolean) => void;
}) {
  const [base, setBase] = useState<BaseFiis | null>(null);
  const [erroBase, setErroBase] = useState(false);
  const [busca, setBusca] = useState("");
  const [detalheTicker, setDetalheTicker] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    buscarJson<BaseFiis>("/api/fiis")
      .then((dados) => {
        if (ativo) setBase(dados);
      })
      .catch(() => {
        if (ativo) setErroBase(true);
      });
    return () => {
      ativo = false;
    };
  }, []);

  // Só cotas com R$ 100 mil por pregão: sem negócio, o preço da cota fica parado e distorce DY e P/VP.
  const medianas = useMemo(() => (base ? medianasPorSegmento(base.fiis, 100_000) : undefined), [base]);

  const comparacao = useMemo(
    () =>
      base && selecao.length >= MIN_OFERTAS
        ? compararFiis({
            selecao,
            base: base.fiis,
            perfil: investidor.perfil,
            precisaLiquidez: investidor.precisaLiquidez,
            pesosManuais,
          })
        : null,
    [base, selecao, investidor.perfil, investidor.precisaLiquidez, pesosManuais],
  );

  const adicionar = (texto: string) => {
    const ticker = texto.trim().toUpperCase();
    if (
      !base?.fiis.some(({ t }) => t === ticker) ||
      selecao.some((item) => item.ticker === ticker) ||
      selecao.length >= MAX_OFERTAS
    ) {
      return false;
    }
    onSelecaoChange([...selecao, { ticker, cor: proximaCor(selecao) }]);
    setBusca("");
    return true;
  };

  const resultados = comparacao?.resultados ?? [];
  const ordenados = comparacao?.mesmoTipo
    ? comparacao.ranking.map((t) => resultados.find(({ fii }) => fii.t === t)!)
    : resultados;
  const detalhe = ordenados.find(({ fii }) => fii.t === detalheTicker);
  const pesos = resolverPesos(FIIS, {
    perfil: investidor.perfil,
    condicoes: investidor.precisaLiquidez ? ["precisaLiquidez"] : [],
    manuais: pesosManuais,
  });
  const cheia = selecao.length >= MAX_OFERTAS;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[20rem_minmax(0,1fr)] 2xl:grid-cols-[22rem_minmax(0,1fr)]">
      <aside
        id={ID_PAINEL_PARAMETROS}
        tabIndex={-1}
        aria-label="Parâmetros"
        className={classesPainelLateral(painelAberto)}
      >
        <CabecalhoPainel key={String(painelAberto)} onFechar={() => onPainelChange(false)} />
        <Card size="sm">
          <CardHeader>
            <CardTitle>Seus parâmetros</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            {/* No desktop, o valor fica junto do simulador. */}
            <div className="lg:hidden">
              <CampoNumero
                rotulo="Valor a investir"
                prefixo="R$"
                valor={investidor.valor}
                min={1}
                max={1_000_000_000}
                onChange={(valor) => onInvestidorChange({ valor })}
              />
            </div>
            <CampoSelect
              rotulo="Perfil"
              valor={investidor.perfil}
              opcoes={OPCOES_PERFIL}
              onChange={(perfil) => onInvestidorChange({ perfil })}
              ajuda="Ajusta os pesos: o conservador valoriza rendimentos estáveis e fundos grandes, e o arrojado, rendimento e preço."
            />
            <Alternador
              rotulo="Preciso vender com facilidade"
              ajuda="Aumenta o peso da liquidez para 25%."
              ligado={investidor.precisaLiquidez}
              onChange={(precisaLiquidez) => onInvestidorChange({ precisaLiquidez })}
            />
            <AjustePesos
              indicadores={FIIS.indicadores}
              pesosEfetivos={pesos}
              pesosManuais={pesosManuais}
              onChange={onPesosChange}
            />
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle>Fontes dos dados</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 text-xs text-muted-foreground">
            {base && diasCorridos(base.dataCotacao, dataBase) > DIAS_PARA_BASE_DEFASADA ? (
              <p role="status" className="text-[var(--aviso)]">
                Os preços têm mais de {DIAS_PARA_BASE_DEFASADA} dias: a atualização automática pode
                ter falhado.
              </p>
            ) : null}
            <MaisSobreOsDados resumo="Preços da B3 e informes mensais da CVM, que chegam com cerca de um mês de atraso.">
              <FonteDeDados rotulo="Preços e volume">
                {base ? `fechamento da B3 em ${formatarData(base.dataCotacao)}.` : "B3."}
              </FonteDeDados>
              <FonteDeDados rotulo="Rendimentos, patrimônio e carteira">
                informes mensais entregues à CVM (dados abertos, licença ODbL).
              </FonteDeDados>
              <FonteDeDados rotulo="Impostos">
                não simulados. A isenção dos rendimentos para pessoa física tem condições: confira
                na Receita Federal.
              </FonteDeDados>
              <p>
                A base traz FIIs com pelo menos R$ 500 mil negociados por pregão. Ficam de fora os
                que não aparecem ligados ao código da B3 nos informes da CVM ou têm dados
                incoerentes, como rendimento zerado em todos os meses.
              </p>
              <p>
                A nota não avalia a qualidade dos imóveis nem dos recebíveis, e não prevê
                rendimentos.
              </p>
            </MaisSobreOsDados>
          </CardContent>
        </Card>
      </aside>

      <div className="grid min-w-0 gap-4">
        <Card size="sm">
          <CardHeader>
            <CardTitle>
              FIIs{" "}
              <span className="font-normal text-muted-foreground">
                ({selecao.length} de {MAX_OFERTAS})
              </span>
            </CardTitle>
            {base ? (
              <DataDosDados
                data={base.dataCotacao}
                dataBase={dataBase}
                diasDefasada={DIAS_PARA_BASE_DEFASADA}
              />
            ) : null}
          </CardHeader>
          <CardContent className="grid gap-3">
            <form
              onSubmit={(evento) => {
                evento.preventDefault();
                adicionar(busca);
              }}
            >
              <Input
                list="lista-fiis"
                aria-label="Buscar FII por código"
                placeholder={cheia ? "Limite de 5 FIIs: remova um para adicionar" : "Código, como MXRF11"}
                disabled={cheia || !base}
                autoComplete="off"
                value={busca}
                onChange={(evento) => {
                  setBusca(evento.target.value);
                  adicionar(evento.target.value);
                }}
              />
              <datalist id="lista-fiis">
                {base?.fiis.map(({ t, nome, tipo }) => (
                  <option key={t} value={t} label={`${nome} (${rotuloDoTipo(tipo)})`} />
                ))}
              </datalist>
            </form>
            {erroBase ? (
              <p role="alert" className="text-sm text-[var(--aviso)]">
                Não foi possível carregar os dados dos FIIs.
              </p>
            ) : null}
            <ul className="flex flex-wrap gap-2">
              {selecao.map(({ ticker, cor }) => (
                <li
                  key={ticker}
                  className="flex items-center gap-1.5 rounded-lg border py-1 pr-1 pl-2.5 text-sm"
                >
                  <MarcaSerie cor={cor} />
                  {ticker}
                  <EstrelaCarteira classe="fiis" ticker={ticker} />
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    className="alvo-toque"
                    aria-label={`Remover ${ticker}`}
                    onClick={() => onSelecaoChange(selecao.filter((item) => item.ticker !== ticker))}
                  >
                    <X />
                  </Button>
                </li>
              ))}
            </ul>
            {selecao.length < MIN_OFERTAS ? (
              <p className="text-sm text-muted-foreground">
                Escolha pelo menos {MIN_OFERTAS} FIIs para comparar.
              </p>
            ) : null}
          </CardContent>
        </Card>

        {!base && !erroBase && selecao.length >= MIN_OFERTAS ? <EsqueletoResultado /> : null}
        {comparacao && ordenados.length >= MIN_OFERTAS ? (
          <div ref={refResultado} className="@container grid min-w-0 gap-4">
            <section className="grid gap-3" data-pdf-bloco>
              <Card size="sm">
                <CardHeader>
                  <CardTitle>Resultado da comparação</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-1.5 text-sm">
                  {comparacao.resumo.map((frase) => (
                    <p key={frase}>{frase}</p>
                  ))}
                </CardContent>
              </Card>
              <div
                className={cn(
                  "grid gap-3 @xl:grid-cols-2 @[52rem]:grid-cols-3",
                  COLUNAS_POR_OFERTA[ordenados.length],
                )}
              >
                {ordenados.map(({ fii, cor, grupo, metricas, pontuacao, alertas }) => (
                  <Card key={fii.t} size="sm">
                    <CardContent className="grid grid-cols-1 gap-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <SeloAcao ticker={fii.t} cor={cor} grupo={grupo} />
                          <div className="min-w-0">
                            <h3 className="text-sm font-medium">{fii.t}</h3>
                            <p className="truncate text-xs text-muted-foreground">{fii.nome}</p>
                          </div>
                        </div>
                        <Selo classificacao={pontuacao.classificacao} />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="grid min-w-0 gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetalheTicker(fii.t)}
                            aria-label={`Nota ${pontuacao.nota} de 100. Ver como foi calculada`}
                            className="group rounded-md text-left outline-none transition-transform duration-150 focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97]"
                          >
                            <span className="text-4xl font-semibold tracking-tight">
                              {pontuacao.nota}
                            </span>
                            <span className="ml-1 text-xs text-muted-foreground underline underline-offset-2 group-hover:text-foreground">
                              de 100
                            </span>
                          </button>
                          <div className="text-xs text-muted-foreground">
                            <p className="text-sm font-medium text-foreground">
                              {formatarBRL(fii.preco)}
                            </p>
                            <p>
                              {formatarPercentual(metricas.dividendYield, 1)} em 12 meses · P/VP{" "}
                              {formatarNumero(metricas.pvp, 2)}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDetalheTicker(fii.t)}
                          aria-label={`Abrir radar de ${fii.t}. ${descreverRadar(pontuacao.contribuicoes)}`}
                          className="shrink-0 rounded-md outline-none transition-transform duration-150 focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97]"
                        >
                          <MiniRadar
                            ticker={fii.t}
                            cor={cor}
                            contribuicoes={pontuacao.contribuicoes}
                          />
                        </button>
                      </div>
                      <ListaAlertas alertas={alertas} />
                    </CardContent>
                  </Card>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Radar:{" "}
                {FIIS.indicadores
                  .map(({ rotulo }) => `${letraDoIndicador(rotulo)} ${rotulo}`)
                  .join(" · ")}
                . Quanto mais longe do centro, melhor.
              </p>
            </section>

            <Card size="sm" data-pdf-bloco>
              <CardHeader>
                <CardTitle>Tabela comparativa</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3">
                {comparacao.mesmoTipo ? (
                  <ResumoTabela
                    linhas={LINHAS.filter((linha) => linha !== LINHA_NOTA)}
                    resultados={resultados}
                    nome={({ fii }) => fii.t}
                  />
                ) : null}
                <TabelaFiis resultados={resultados} destacar={comparacao.mesmoTipo} medianas={medianas} />
                {/* Fora do PDF: lá, os pesos saem em "Dados desta comparação". */}
                <details className="border-t pt-3" data-pdf-ocultar>
                  <summary className="cursor-pointer text-xs font-medium select-none">
                    Como ler a nota
                  </summary>
                  <ul className="mt-3 grid gap-3 text-sm @3xl:grid-cols-2">
                    {FIIS.indicadores.map(({ id, rotulo, descricao }) => (
                      <li key={id} className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1">
                          {rotulo}
                          <Ajuda titulo={rotulo}>{descricao}</Ajuda>
                        </span>
                        <span className="numeros-tabulares text-muted-foreground">
                          Peso de {formatarPercentual(pesos[id] * 100, 0)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              </CardContent>
            </Card>

            <SimuladorAcoes
              itens={resultados.map(({ fii, cor, pontuacao, metricas }) => ({
                ticker: fii.t,
                cor,
                nota: pontuacao.nota,
                dividendYield: metricas.dividendYield,
              }))}
              rotuloAtivo="FIIs"
              rotuloProventos="Rendimentos"
              valor={investidor.valor}
              configuracao={simulador}
              onValorChange={(valor) => onInvestidorChange({ valor })}
              onChange={onSimuladorChange}
            />

            {base ? (
              <Card size="sm" data-pdf-bloco>
                <CardHeader>
                  <CardTitle>Dados desta comparação</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-2 text-xs">
                  <p>
                    <span className="font-medium">Data da comparação:</span>{" "}
                    <span className="text-muted-foreground">{formatarData(dataBase)}</span>
                  </p>
                  <p>
                    <span className="font-medium">Pesos da nota:</span>{" "}
                    <span className="text-muted-foreground">
                      {FIIS.indicadores
                        .map(({ id, rotulo }) => `${rotulo} ${formatarPercentual(pesos[id] * 100, 0)}`)
                        .join(", ")}
                      {pesosManuais ? " (ajustados à mão)" : ""}
                    </span>
                  </p>
                  <p>
                    <span className="font-medium">Dados:</span>{" "}
                    <span className="text-muted-foreground">
                      B3 em {formatarData(base.dataCotacao)} e informes mensais da CVM.
                    </span>
                  </p>
                  <p className="text-muted-foreground">
                    A nota usa apenas dados passados, que não garantem resultados futuros. Os
                    cenários do simulador são hipotéticos.
                  </p>
                </CardContent>
              </Card>
            ) : null}
          </div>
        ) : null}
      </div>

      <DetalheNota
        resultado={detalhe ? { oferta: { nome: detalhe.fii.t, cor: detalhe.cor }, pontuacao: detalhe.pontuacao } : null}
        visual={
          detalhe ? (
            <MiniRadar
              grande
              ticker={detalhe.fii.t}
              cor={detalhe.cor}
              contribuicoes={detalhe.pontuacao.contribuicoes}
            />
          ) : null
        }
        onFechar={() => setDetalheTicker(null)}
      />
    </div>
  );
}

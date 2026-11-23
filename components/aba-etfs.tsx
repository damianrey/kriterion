"use client";

import { useEffect, useMemo, useState, type ReactNode, type RefObject } from "react";
import { ArrowUp, ExternalLink, X } from "lucide-react";
import { MERCADO_ETFS_EUA, rotuloDaCategoria } from "@/config/classes/etfs";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatarVolume } from "@/lib/acoes/comparacao";
import type { ConfiguracaoSimulador } from "@/lib/acoes/simulador";
import type { AcaoSelecionada } from "@/lib/acoes/types";
import { resolverPesos } from "@/lib/engine/pontuacao";
import type { Pesos } from "@/lib/engine/types";
import { MAX_OFERTAS, MIN_OFERTAS, proximaCor } from "@/lib/estado";
import { compararEtfs } from "@/lib/etfs/comparacao";
import type { BaseEtfs, Etf, IdIndicadorEtf, MercadoEtfs, ResultadoEtf } from "@/lib/etfs/types";
import { diasCorridos } from "@/lib/fixed-income/calendario";
import { formatarBRL, formatarData, formatarPercentual, formatarUSD } from "@/lib/format";
import { soDiferencas } from "@/lib/resumo-tabela";
import { buscarJson } from "@/lib/buscar";
import { cn } from "@/lib/utils";
import { AjustePesos } from "./ajuste-pesos";
import { EstrelaCarteira } from "./carteira";
import { CabecalhoPainel, classesPainelLateral, ID_PAINEL_PARAMETROS } from "./barra-navegacao";
import { DetalheNota, ListaAlertas, Selo } from "./cards-resultado";
import { Ajuda, CampoNumero } from "./campos";
import { COLUNAS_POR_OFERTA, MarcaSerie } from "./lista-ofertas";
import { descreverRadar, letraDoIndicador, MiniRadar } from "./mini-radar";
import { ComparacaoEmPares } from "./comparacao-em-pares";
import { CriterioMelhor, FiltroDiferencas, LinhaDeGrupo, ResumoTabela } from "./resumo-tabela";
import { DataDosDados, MaisSobreOsDados } from "./data-dos-dados";
import { EsqueletoResultado } from "./esqueleto";
import { SeloAcao } from "./selo-acao";
import { SimuladorAcoes } from "./simulador-acoes";

const ROTULOS_FONTE_TAXA: Record<Etf["fonteTaxa"], string> = {
  gestora: "Gestora",
  agregador: "Não confirmada",
  sec: "SEC",
};

interface Linha {
  rotulo: string;
  /** Título do bloco na tabela. Linhas do mesmo grupo ficam em sequência. */
  grupo: string;
  ajuda: string;
  texto: (resultado: ResultadoEtf) => string;
  valor?: (resultado: ResultadoEtf) => number;
  melhor?: "maior" | "menor";
}

const LINHA_CATEGORIA: Linha = {
  rotulo: "Categoria",
  grupo: "Fundo",
  ajuda: "Grupo do índice seguido. ETFs de categorias diferentes têm riscos diferentes.",
  texto: ({ etf }) => rotuloDaCategoria(etf.categoria),
};

const LINHA_NOTA: Linha = {
  rotulo: "Nota",
  grupo: "Resultado",
  ajuda: "Soma ponderada dos indicadores da nota, limitada a 49 quando há alerta importante.",
  texto: ({ pontuacao }) => String(pontuacao.nota),
  valor: ({ pontuacao }) => pontuacao.nota,
  melhor: "maior",
};

function linhaTaxa(ajuda: string): Linha {
  return {
    rotulo: "Taxa ao ano",
    grupo: "Custo",
    ajuda,
    texto: ({ etf }) => formatarPercentual(etf.taxa, 2),
    valor: ({ etf }) => etf.taxa,
    melhor: "menor",
  };
}

const LINHAS_BR: Linha[] = [
  LINHA_CATEGORIA,
  {
    rotulo: "Preço da cota",
    grupo: "Fundo",
    ajuda: "Último fechamento na B3. O preço da cota não indica se um ETF é caro ou barato.",
    texto: ({ etf }) => formatarBRL(etf.preco),
  },
  linhaTaxa(
    "Taxa total cobrada pelo fundo. Em fundos que compram outro ETF, soma a taxa dele.",
  ),
  {
    rotulo: "Fonte da taxa",
    grupo: "Custo",
    ajuda: "Gestora: conferida no site de quem gere o fundo. Não confirmada: veio de um site agregador.",
    texto: ({ etf }) => ROTULOS_FONTE_TAXA[etf.fonteTaxa],
  },
  {
    rotulo: "Liquidez por pregão",
    grupo: "Tamanho e liquidez",
    ajuda: "Volume financeiro médio dos últimos 5 pregões.",
    texto: ({ etf }) => formatarVolume(etf.volume),
    valor: ({ etf }) => etf.volume,
    melhor: "maior",
  },
  {
    rotulo: "Patrimônio",
    grupo: "Tamanho e liquidez",
    ajuda: "Patrimônio do fundo no cadastro da CVM.",
    texto: ({ etf }) => formatarVolume(etf.patrimonio),
    valor: ({ etf }) => etf.patrimonio,
    melhor: "maior",
  },
  LINHA_NOTA,
];

const LINHAS_EUA: Linha[] = [
  LINHA_CATEGORIA,
  {
    rotulo: "Preço da cota",
    grupo: "Fundo",
    ajuda: "Último preço em dólar nos arquivos abertos da SEC, que chegam com semanas de atraso. O preço não entra na nota e não indica se um ETF é caro ou barato.",
    texto: ({ etf }) => formatarUSD(etf.preco),
  },
  {
    rotulo: "Data do preço",
    grupo: "Fundo",
    ajuda: "Dia do preço acima. Pode variar entre ETFs.",
    texto: ({ etf }) => formatarData(etf.dataPreco ?? ""),
  },
  linhaTaxa("Taxa anual informada à SEC, já com descontos contratuais quando existem."),
  {
    rotulo: "Data da taxa",
    grupo: "Custo",
    ajuda: "Data do documento de onde a taxa saiu. Cada fundo atualiza o seu em uma época do ano.",
    texto: ({ etf }) => formatarData(etf.dataTaxa ?? ""),
  },
  {
    rotulo: "Patrimônio",
    grupo: "Tamanho",
    ajuda: "Patrimônio informado à SEC. Quando o fundo tem outras classes além do ETF, como é comum na Vanguard, o valor soma todas elas.",
    texto: ({ etf }) =>
      `${formatarVolume(etf.patrimonio, MERCADO_ETFS_EUA)}${etf.todasAsClasses ? " (todas as classes)" : ""}`,
    valor: ({ etf }) => etf.patrimonio,
    melhor: "maior",
  },
  {
    rotulo: "Data do patrimônio",
    grupo: "Tamanho",
    ajuda: "Fim do período informado à SEC. Pode variar entre ETFs.",
    texto: ({ etf }) => formatarData(etf.dataPatrimonio),
  },
  LINHA_NOTA,
];

const DESTAQUE_MELHOR = {
  color: "var(--positivo)",
  backgroundColor: "color-mix(in srgb, var(--positivo) 10%, transparent)",
};

function melhorDaLinha({ valor, melhor }: Linha, resultados: readonly ResultadoEtf[]) {
  if (!valor || !melhor) return null;
  const valores = resultados.map(valor);
  const maior = Math.max(...valores);
  const menor = Math.min(...valores);
  if (maior === menor) return null;
  return melhor === "maior" ? maior : menor;
}

function FonteDeDados({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <p>
      <strong className="font-medium text-foreground">{rotulo}:</strong> {children}
    </p>
  );
}

function FontesBr({ base }: { base: BaseEtfs | null }) {
  const confirmadas = base?.etfs.filter(({ fonteTaxa }) => fonteTaxa === "gestora").length ?? 0;
  return (
    <>
      <FonteDeDados rotulo="Preços e volume">
        {base ? `fechamento da B3 em ${formatarData(base.dataCotacao)}.` : "B3."}
      </FonteDeDados>
      <FonteDeDados rotulo="Patrimônio">cadastro de fundos da CVM.</FonteDeDados>
      <FonteDeDados rotulo="Taxas">
        tabela mantida à mão
        {base ? `, conferida em ${formatarData(base.taxasConferidasEm)}` : ""}, porque a CVM não as
        publica em dados abertos. {confirmadas} foram confirmadas na gestora, e as demais vêm de um
        site agregador.
      </FonteDeDados>
      <FonteDeDados rotulo="Impostos">
        não simulados. As regras de ETFs diferem das de ações: confira na Receita Federal.
      </FonteDeDados>
      <p>
        A base traz ETFs líquidos de renda variável. ETFs de renda fixa ficam de fora porque não
        aparecem no arquivo aberto de cotações da B3.
      </p>
    </>
  );
}

function FontesEua({ base }: { base: BaseEtfs | null }) {
  return (
    <>
      <FonteDeDados rotulo="Preços">
        arquivos abertos da SEC
        {base ? `, até ${formatarData(base.dataCotacao)}` : ""}, com semanas de atraso. O preço não
        entra na nota.
      </FonteDeDados>
      <FonteDeDados rotulo="Taxas">
        prospectos entregues à SEC. Fundos de metais e criptoativos usam o último balanço, e SPY e
        DIA têm a taxa conferida à mão no prospecto.
      </FonteDeDados>
      <FonteDeDados rotulo="Patrimônio">
        relatórios N-PORT e balanços entregues à SEC, com alguns meses de atraso.
      </FonteDeDados>
      <FonteDeDados rotulo="Liquidez">
        fora da nota: não há fonte aberta de volume por ETF. A base só traz fundos grandes.
      </FonteDeDados>
      <FonteDeDados rotulo="Impostos e câmbio">
        não simulados. Investir no exterior tem regras e custos próprios: confira na Receita Federal
        e na sua corretora.
      </FonteDeDados>
      <p>A lista de ETFs é escolhida à mão, e ETFs com alavancagem ficam de fora.</p>
    </>
  );
}

function TabelaEtfs({
  linhas,
  resultados,
  destacar,
}: {
  linhas: readonly Linha[];
  resultados: readonly ResultadoEtf[];
  destacar: boolean;
}) {
  const [soDiferentes, setSoDiferentes] = useState(false);
  const diferentes = soDiferencas(linhas, resultados, (linha) => linha === LINHA_NOTA);
  const visiveis = soDiferentes ? diferentes : linhas;
  return (
    <>
      <FiltroDiferencas
        ligado={soDiferentes}
        ocultas={linhas.length - diferentes.length}
        onChange={setSoDiferentes}
      />
      {/* No celular em pé, dois por vez; a tabela completa fica para telas maiores e o PDF. Tipos
          diferentes não formam ranking: sem cores e na ordem da lista. */}
      <div className="tabela-pares sm:hidden">
        <ComparacaoEmPares
          linhas={visiveis}
          resultados={resultados}
          id={({ etf }) => etf.t}
          nome={({ etf }) => etf.t}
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
            {resultados.map(({ etf, cor }) => (
              <TableHead key={etf.t} className="sticky top-0 z-20 min-w-32 bg-card">
                <span className="flex items-center gap-1.5">
                  <MarcaSerie cor={cor} />
                  {etf.t}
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
                      key={resultado.etf.t}
                      className="whitespace-normal"
                      style={ehMelhor ? DESTAQUE_MELHOR : undefined}
                    >
                      <span className="inline-flex items-center gap-1">
                        {ehMelhor ? <ArrowUp className="size-3" aria-label="Melhor" /> : null}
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

export function AbaEtfs({
  mercado,
  selecao,
  valor,
  dataBase,
  pesosManuais,
  simulador,
  painelAberto,
  refResultado,
  onMercadoChange,
  onSelecaoChange,
  onValorChange,
  onPesosChange,
  onSimuladorChange,
  onPainelChange,
}: {
  mercado: MercadoEtfs;
  selecao: AcaoSelecionada[];
  valor: number;
  dataBase: string;
  pesosManuais: Pesos<IdIndicadorEtf> | null;
  simulador: ConfiguracaoSimulador;
  painelAberto: boolean;
  refResultado: RefObject<HTMLDivElement | null>;
  onMercadoChange: (mercado: MercadoEtfs["id"]) => void;
  onSelecaoChange: (selecao: AcaoSelecionada[]) => void;
  onValorChange: (valor: number) => void;
  onPesosChange: (pesos: Pesos<IdIndicadorEtf> | null) => void;
  onSimuladorChange: (simulador: ConfiguracaoSimulador) => void;
  onPainelChange: (aberto: boolean) => void;
}) {
  const [base, setBase] = useState<BaseEtfs | null>(null);
  const [erroBase, setErroBase] = useState(false);
  const [busca, setBusca] = useState("");
  const [detalheTicker, setDetalheTicker] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    buscarJson<BaseEtfs>(mercado.urlBase)
      .then((dados) => {
        if (ativo) setBase(dados);
      })
      .catch(() => {
        if (ativo) setErroBase(true);
      });
    return () => {
      ativo = false;
    };
  }, [mercado.urlBase]);

  const comparacao = useMemo(
    () =>
      base && selecao.length >= MIN_OFERTAS
        ? compararEtfs({ selecao, base: base.etfs, mercado, pesosManuais })
        : null,
    [base, selecao, mercado, pesosManuais],
  );

  const adicionar = (texto: string) => {
    const ticker = texto.trim().toUpperCase();
    if (
      !base?.etfs.some(({ t }) => t === ticker) ||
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
  const ordenados = comparacao?.mesmaCategoria
    ? comparacao.ranking.map((t) => resultados.find(({ etf }) => etf.t === t)!)
    : resultados;
  const detalhe = ordenados.find(({ etf }) => etf.t === detalheTicker);
  const pesos = resolverPesos(mercado.classe, { perfil: "moderado", manuais: pesosManuais });
  const cheia = selecao.length >= MAX_OFERTAS;
  const eua = mercado.id === "eua";
  const { indicadores } = mercado.classe;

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
                valor={valor}
                min={1}
                max={1_000_000_000}
                onChange={onValorChange}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              O perfil não muda a nota dos ETFs: ela avalia custo e estrutura do fundo, não o risco
              do índice.
            </p>
            <AjustePesos
              indicadores={indicadores}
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
            {base && diasCorridos(base.dataCotacao, dataBase) > mercado.diasBaseDefasada ? (
              <p role="status" className="text-[var(--aviso)]">
                Os preços têm mais de {mercado.diasBaseDefasada} dias: a atualização automática pode
                ter falhado.
              </p>
            ) : null}
            <MaisSobreOsDados
              resumo={
                eua
                  ? "Taxas, patrimônio e preços da SEC, que saem com semanas de atraso."
                  : "Preços da B3, patrimônio da CVM e taxas conferidas à mão."
              }
            >
              {eua ? <FontesEua base={base} /> : <FontesBr base={base} />}
              <p>A nota não mede retorno nem a diferença entre o ETF e o índice.</p>
            </MaisSobreOsDados>
          </CardContent>
        </Card>
      </aside>

      <div className="grid min-w-0 gap-4">
        <Tabs
          value={mercado.id}
          onValueChange={(valor) => onMercadoChange(valor as MercadoEtfs["id"])}
        >
          <TabsList aria-label="Mercado dos ETFs">
            <TabsTrigger value="br">Brasil (B3)</TabsTrigger>
            <TabsTrigger value="eua">EUA</TabsTrigger>
          </TabsList>
        </Tabs>
        <Card size="sm">
          <CardHeader>
            <CardTitle>
              {eua ? "ETFs dos EUA" : "ETFs da B3"}{" "}
              <span className="font-normal text-muted-foreground">
                ({selecao.length} de {MAX_OFERTAS})
              </span>
            </CardTitle>
            {base ? (
              <DataDosDados
                data={base.dataCotacao}
                dataBase={dataBase}
                diasDefasada={mercado.diasBaseDefasada}
                ate={eua}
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
                list="lista-etfs"
                aria-label="Buscar ETF por código"
                placeholder={
                  cheia
                    ? "Limite de 5 ETFs: remova um para adicionar"
                    : `Código, como ${mercado.exemploTicker}`
                }
                disabled={cheia || !base}
                autoComplete="off"
                value={busca}
                onChange={(evento) => {
                  setBusca(evento.target.value);
                  adicionar(evento.target.value);
                }}
              />
              <datalist id="lista-etfs">
                {base?.etfs.map(({ t, nome, categoria }) => (
                  <option key={t} value={t} label={`${nome} (${rotuloDaCategoria(categoria)})`} />
                ))}
              </datalist>
            </form>
            {erroBase ? (
              <p role="alert" className="text-sm text-[var(--aviso)]">
                Não foi possível carregar os dados dos ETFs.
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
                  <EstrelaCarteira classe={eua ? "etfs-eua" : "etfs"} ticker={ticker} />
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
                Escolha pelo menos {MIN_OFERTAS} ETFs para comparar.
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
                {ordenados.map(({ etf, cor, grupo, pontuacao, alertas }) => (
                  <Card key={etf.t} size="sm">
                    <CardContent className="grid grid-cols-1 gap-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <SeloAcao ticker={etf.t} cor={cor} grupo={grupo} />
                          <div className="min-w-0">
                            <h3 className="text-sm font-medium">{etf.t}</h3>
                            <p className="truncate text-xs text-muted-foreground">{etf.nome}</p>
                          </div>
                        </div>
                        <Selo classificacao={pontuacao.classificacao} />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="grid min-w-0 gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetalheTicker(etf.t)}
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
                              {mercado.formatarMoeda(etf.preco)}
                            </p>
                            <p>
                              Taxa de {formatarPercentual(etf.taxa, 2)} ·{" "}
                              {rotuloDaCategoria(etf.categoria)}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDetalheTicker(etf.t)}
                          aria-label={`Abrir perfil de ${etf.t}. ${descreverRadar(pontuacao.contribuicoes)}`}
                          className="shrink-0 rounded-md outline-none transition-transform duration-150 focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97]"
                        >
                          <MiniRadar
                            ticker={etf.t}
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
                {eua ? "Barras" : "Radar"}:{" "}
                {indicadores
                  .map(({ rotulo }) => `${letraDoIndicador(rotulo)} ${rotulo}`)
                  .join(" · ")}
                . {eua ? "Quanto maior a barra, melhor." : "Quanto mais longe do centro, melhor."}
              </p>
            </section>

            <Card size="sm" data-pdf-bloco>
              <CardHeader>
                <CardTitle>Tabela comparativa</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3">
                {comparacao.mesmaCategoria ? (
                  <ResumoTabela
                    linhas={(eua ? LINHAS_EUA : LINHAS_BR).filter((linha) => linha !== LINHA_NOTA)}
                    resultados={resultados}
                    nome={({ etf }) => etf.t}
                  />
                ) : null}
                <TabelaEtfs
                  linhas={eua ? LINHAS_EUA : LINHAS_BR}
                  resultados={resultados}
                  destacar={comparacao.mesmaCategoria}
                />
                {/* Fora do PDF: lá, os pesos saem em "Dados desta comparação". */}
                <details className="border-t pt-3" data-pdf-ocultar>
                  <summary className="cursor-pointer text-xs font-medium select-none">
                    Como ler a nota
                  </summary>
                  <ul className="mt-3 grid gap-3 text-sm @3xl:grid-cols-2">
                    {indicadores.map(({ id, rotulo, descricao }) => (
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
              itens={resultados.map(({ etf, cor, pontuacao }) => ({
                ticker: etf.t,
                cor,
                nota: pontuacao.nota,
                dividendYield: 0,
                taxa: etf.taxa,
              }))}
              rotuloAtivo="ETFs"
              cotadoEmDolar={eua}
              valor={valor}
              configuracao={simulador}
              dolar={base?.dolar?.valor}
              onValorChange={onValorChange}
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
                      {indicadores
                        .map(({ id, rotulo }) => `${rotulo} ${formatarPercentual(pesos[id] * 100, 0)}`)
                        .join(", ")}
                      {pesosManuais ? " (ajustados à mão)" : ""}
                    </span>
                  </p>
                  <p>
                    <span className="font-medium">Dados:</span>{" "}
                    <span className="text-muted-foreground">
                      {eua
                        ? `SEC, com preços até ${formatarData(base.dataCotacao)}.`
                        : `B3 em ${formatarData(base.dataCotacao)}, CVM e taxas conferidas em ${formatarData(base.taxasConferidasEm)}.`}
                    </span>
                  </p>
                  <ul className="grid gap-1 @2xl:grid-cols-2" data-pdf-ocultar>
                    {resultados.map(({ etf }) => (
                      <li key={etf.t}>
                        <a
                          href={etf.urlTaxa}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-muted-foreground underline underline-offset-2 hover:text-foreground"
                        >
                          Fonte da taxa de {etf.t}
                          <ExternalLink className="size-3" aria-hidden />
                        </a>
                      </li>
                    ))}
                  </ul>
                  <p className="text-muted-foreground">
                    A nota usa apenas dados passados, que não garantem resultados futuros, e não mede
                    o retorno nem o risco do índice. Os cenários do simulador são hipotéticos.
                  </p>
                </CardContent>
              </Card>
            ) : null}
          </div>
        ) : null}
      </div>

      <DetalheNota
        resultado={detalhe ? { oferta: { nome: detalhe.etf.t, cor: detalhe.cor }, pontuacao: detalhe.pontuacao } : null}
        visual={
          detalhe ? (
            <MiniRadar
              grande
              ticker={detalhe.etf.t}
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

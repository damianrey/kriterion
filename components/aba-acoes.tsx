"use client";

import { useEffect, useMemo, useState, type RefObject } from "react";
import { X } from "lucide-react";
import { OPCOES_PERFIL } from "@/config/rotulos";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { compararAcoes } from "@/lib/acoes/comparacao";
import { medianasPorSetor } from "@/lib/acoes/setor";
import type { ConfiguracaoSimulador } from "@/lib/acoes/simulador";
import { resolverPesos } from "@/lib/engine/pontuacao";
import type { AcaoSelecionada, BaseAcoes, IdIndicadorAcao, MercadoAcoes } from "@/lib/acoes/types";
import type { Pesos } from "@/lib/engine/types";
import { MAX_OFERTAS, MIN_OFERTAS, proximaCor } from "@/lib/estado";
import { diasCorridos } from "@/lib/fixed-income/calendario";
import type { Investidor } from "@/lib/fixed-income/types";
import { formatarBRL, formatarData, formatarNumero, formatarPercentual } from "@/lib/format";
import { buscarJson } from "@/lib/buscar";
import { cn } from "@/lib/utils";
import { DetalheNota, ListaAlertas, Selo } from "./cards-resultado";
import { Ajuda, CampoNumero, CampoSelect } from "./campos";
import { DadosComparacao } from "./dados-comparacao";
import { AjustePesos } from "./ajuste-pesos";
import { EstrelaCarteira } from "./carteira";
import { CabecalhoPainel, classesPainelLateral, ID_PAINEL_PARAMETROS } from "./barra-navegacao";
import { COLUNAS_POR_OFERTA, MarcaSerie } from "./lista-ofertas";
import { Alternador } from "./painel-investidor";
import { descreverRadar, letraDoIndicador, MiniRadar } from "./mini-radar";
import { DataDosDados, MaisSobreOsDados } from "./data-dos-dados";
import { EsqueletoResultado } from "./esqueleto";
import { SeloAcao } from "./selo-acao";
import { SimuladorAcoes } from "./simulador-acoes";
import { TabelaAcoes } from "./tabela-acoes";

function FontesEua({ base }: { base: BaseAcoes | null }) {
  return (
    <>
      <p>
        <strong className="font-medium text-foreground">Balanços:</strong> relatórios 10-K e 10-Q
        entregues à SEC, últimos 12 meses de cada empresa.
      </p>
      <p>
        <strong className="font-medium text-foreground">Preços:</strong> arquivos públicos da SEC
        {base ? `, até ${formatarData(base.dataCotacao)}` : ""}. Eles saem com semanas de atraso:
        digite o preço do dia de cada ação para atualizar a nota.
      </p>
      {base?.dolar ? (
        <p>
          <strong className="font-medium text-foreground">Dólar:</strong> PTAX de{" "}
          {formatarData(base.dolar.data)}, {formatarBRL(base.dolar.valor)}. Só para referência: as
          notas usam valores em dólar.
        </p>
      ) : null}
      <p>
        <strong className="font-medium text-foreground">Impostos:</strong> não simulados. Rendimentos
        de aplicações no exterior pagam 15% ao ano, apurados à parte, conforme a Receita Federal.
      </p>
      <p>
        Só empresas com relatórios 10-K e 10-Q, entre as maiores da bolsa americana. Fundos
        imobiliários (REITs) ficam de fora.
      </p>
    </>
  );
}

function PrecosDoDia({
  selecao,
  base,
  precos,
  onChange,
}: {
  selecao: readonly AcaoSelecionada[];
  base: BaseAcoes;
  precos: Record<string, number>;
  onChange: (precos: Record<string, number>) => void;
}) {
  const acoes = selecao.flatMap(({ ticker }) => base.acoes.filter(({ t }) => t === ticker));
  return (
    <div className="grid gap-2 border-t pt-3">
      <p className="text-xs text-muted-foreground">
        Preço do dia, em dólar (opcional). Em branco, vale o último preço da SEC.
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        {acoes.map(({ t, preco, dataPreco }) => (
          <label key={t} className="grid gap-1 text-xs">
            <span>
              {t}
              {dataPreco ? (
                <span className="text-muted-foreground"> · SEC em {formatarData(dataPreco).slice(0, 5)}</span>
              ) : null}
            </span>
            <Input
              type="number"
              min="0"
              step="0.01"
              aria-label={`Preço do dia de ${t}, em dólar`}
              placeholder={preco.toFixed(2)}
              value={precos[t] ?? ""}
              onChange={({ target }) => {
                const demais = Object.fromEntries(
                  Object.entries(precos).filter(([ticker]) => ticker !== t),
                );
                const valor = Number(target.value);
                onChange(valor > 0 ? { ...demais, [t]: valor } : demais);
              }}
            />
          </label>
        ))}
      </div>
    </div>
  );
}

export function AbaAcoes({
  mercado,
  onMercadoChange,
  selecao,
  investidor,
  dataBase,
  pesosManuais,
  precosDigitados,
  simulador,
  painelAberto,
  refResultado,
  onSelecaoChange,
  onInvestidorChange,
  onPesosChange,
  onPrecosChange,
  onSimuladorChange,
  onPainelChange,
}: {
  mercado: MercadoAcoes;
  onMercadoChange: (mercado: MercadoAcoes["id"]) => void;
  selecao: AcaoSelecionada[];
  investidor: Investidor;
  dataBase: string;
  pesosManuais: Pesos<IdIndicadorAcao> | null;
  /** Só nos EUA: a fonte aberta atrasa, e quem usa pode informar o preço do dia. */
  precosDigitados?: Record<string, number>;
  simulador: ConfiguracaoSimulador;
  /** No celular, o painel lateral só aparece quando aberto pela barra inferior. */
  painelAberto: boolean;
  refResultado: RefObject<HTMLDivElement | null>;
  onSelecaoChange: (selecao: AcaoSelecionada[]) => void;
  onInvestidorChange: (parcial: Partial<Investidor>) => void;
  onPesosChange: (pesos: Pesos<IdIndicadorAcao> | null) => void;
  onPrecosChange?: (precos: Record<string, number>) => void;
  onSimuladorChange: (simulador: ConfiguracaoSimulador) => void;
  onPainelChange: (aberto: boolean) => void;
}) {
  const eua = mercado.id === "eua";
  const { classe } = mercado;
  const [base, setBase] = useState<BaseAcoes | null>(null);
  const [erroBase, setErroBase] = useState(false);
  const [precosBrapi, setPrecos] = useState<Record<string, number>>({});
  const [busca, setBusca] = useState("");
  const [detalheTicker, setDetalheTicker] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    buscarJson<BaseAcoes>(mercado.urlBase)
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

  const tickers = selecao.map(({ ticker }) => ticker).join(",");
  useEffect(() => {
    if (!tickers || eua) return;
    let ativo = true;
    fetch(`/api/acoes/precos?tickers=${tickers}`)
      .then((resposta) => (resposta.ok ? resposta.json() : { precos: {} }))
      .then((dados: { precos: Record<string, number> }) => {
        if (ativo) setPrecos((atuais) => ({ ...atuais, ...dados.precos }));
      })
      // Sem preço recente, a comparação segue com o fechamento da B3.
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [tickers, eua]);

  const precos = useMemo(
    () => (eua ? (precosDigitados ?? {}) : precosBrapi),
    [eua, precosDigitados, precosBrapi],
  );

  // Na B3, só ações com R$ 1 milhão por pregão, como na calibração das faixas por setor. A base
  // americana não tem volume e já traz só as maiores empresas.
  const medianas = useMemo(
    () => (base ? medianasPorSetor(base.acoes, mercado.grupoDoSetor, eua ? 0 : 1_000_000) : undefined),
    [base, mercado, eua],
  );

  const comparacao = useMemo(
    () =>
      base && selecao.length >= MIN_OFERTAS
        ? compararAcoes({
            selecao,
            base: base.acoes,
            perfil: investidor.perfil,
            precisaLiquidez: investidor.precisaLiquidez,
            dataBase,
            pesosManuais,
            precos,
            mercado,
          })
        : null,
    [base, selecao, investidor.perfil, investidor.precisaLiquidez, dataBase, pesosManuais, precos, mercado],
  );

  const adicionar = (texto: string) => {
    const ticker = texto.trim().toUpperCase().replace(".", "-");
    if (
      !base?.acoes.some(({ t }) => t === ticker) ||
      selecao.some((item) => item.ticker === ticker) ||
      selecao.length >= MAX_OFERTAS
    ) {
      return false;
    }
    onSelecaoChange([...selecao, { ticker, cor: proximaCor(selecao) }]);
    setBusca("");
    return true;
  };

  const ordenados =
    comparacao?.ranking.map((t) => comparacao.resultados.find(({ acao }) => acao.t === t)!) ?? [];
  const detalhe = ordenados.find(({ acao }) => acao.t === detalheTicker);
  const pesos = resolverPesos(classe, {
    perfil: investidor.perfil,
    condicoes: investidor.precisaLiquidez ? ["precisaLiquidez"] : [],
    manuais: pesosManuais,
  });
  const cheia = selecao.length >= MAX_OFERTAS;
  const tickersComPrecoRecente = selecao.filter(({ ticker }) => precos[ticker]).map(({ ticker }) => ticker);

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
              ajuda="Ajusta os pesos: o conservador valoriza balanço forte e dividendos, e o arrojado, rentabilidade e preço."
            />
            {eua ? null : (
              <Alternador
                rotulo="Preciso vender com facilidade"
                ajuda="Aumenta o peso da liquidez da ação para 20%."
                ligado={investidor.precisaLiquidez}
                onChange={(precisaLiquidez) => onInvestidorChange({ precisaLiquidez })}
              />
            )}
            <AjustePesos
              indicadores={classe.indicadores}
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
                  ? "Balanços e preços da SEC, que saem com semanas de atraso."
                  : "Balanços da CVM e preços da B3."
              }
            >
              {eua ? (
                <FontesEua base={base} />
              ) : (
                <>
                  <p>
                    <strong className="font-medium text-foreground">Balanços:</strong> CVM, últimos
                    12 meses de cada empresa.
                  </p>
                  <p>
                    <strong className="font-medium text-foreground">Preços e volume:</strong>{" "}
                    {base ? `fechamento da B3 em ${formatarData(base.dataCotacao)}` : "B3"}
                    {tickersComPrecoRecente.length > 0
                      ? `; ${tickersComPrecoRecente.join(", ")} com preço mais recente da brapi.`
                      : "."}
                  </p>
                </>
              )}
              {base ? <p>Base gerada em {formatarData(base.geradoEm)}.</p> : null}
              <p>
                A nota usa apenas dados passados, que não garantem resultados futuros. Os cenários
                do simulador são hipotéticos.
              </p>
            </MaisSobreOsDados>
          </CardContent>
        </Card>
      </aside>

      <div className="grid min-w-0 gap-4">
        <Tabs
          value={mercado.id}
          onValueChange={(valor) => onMercadoChange(valor as MercadoAcoes["id"])}
        >
          <TabsList aria-label="Mercado das ações">
            <TabsTrigger value="br">Brasil (B3)</TabsTrigger>
            <TabsTrigger value="eua">EUA</TabsTrigger>
          </TabsList>
        </Tabs>
        <Card size="sm">
          <CardHeader>
            <CardTitle>
              {classe.rotulo}{" "}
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
                list={`lista-acoes-${mercado.id}`}
                aria-label="Buscar ação por código ou empresa"
                placeholder={
                  cheia
                    ? "Limite de 5 ações: remova uma para adicionar"
                    : `Código, como ${mercado.exemploTicker}`
                }
                disabled={cheia || !base}
                autoComplete="off"
                value={busca}
                onChange={(evento) => {
                  setBusca(evento.target.value);
                  // Escolher na lista do navegador preenche o código completo.
                  adicionar(evento.target.value);
                }}
              />
              <datalist id={`lista-acoes-${mercado.id}`}>
                {base?.acoes.map(({ t, nome }) => <option key={t} value={t} label={nome} />)}
              </datalist>
            </form>
            {erroBase ? (
              <p role="alert" className="text-sm text-[var(--aviso)]">
                Não foi possível carregar os dados das ações.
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
                  <EstrelaCarteira classe={eua ? "acoes-eua" : "acoes"} ticker={ticker} />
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
            {eua && base && selecao.length > 0 ? (
              <PrecosDoDia
                selecao={selecao}
                base={base}
                precos={precos}
                onChange={(novos) => onPrecosChange?.(novos)}
              />
            ) : null}
            {selecao.length < MIN_OFERTAS ? (
              <p className="text-sm text-muted-foreground">
                Escolha pelo menos {MIN_OFERTAS} ações para comparar.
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
                {ordenados.map(({ acao, cor, grupo, metricas, pontuacao, alertas }) => (
                  <Card key={acao.t} size="sm">
                    {/* grid-cols-1 limita a coluna: sem isso, o nome longo alarga e corta o card. */}
                    <CardContent className="grid grid-cols-1 gap-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <SeloAcao ticker={acao.t} cor={cor} grupo={grupo} />
                          <div className="min-w-0">
                            <h3 className="text-sm font-medium">{acao.t}</h3>
                            <p className="truncate text-xs text-muted-foreground">{acao.nome}</p>
                          </div>
                        </div>
                        <Selo classificacao={pontuacao.classificacao} />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="grid min-w-0 gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetalheTicker(acao.t)}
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
                              {mercado.formatarMoeda(metricas.preco)}
                            </p>
                            {base?.dolar ? (
                              <p>≈ {formatarBRL(metricas.preco * base.dolar.valor)}</p>
                            ) : null}
                            <p>
                              P/L {metricas.pl === null ? "n/d" : formatarNumero(metricas.pl, 1)} · ROE{" "}
                              {metricas.roe === null ? "n/d" : formatarPercentual(metricas.roe, 1)}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDetalheTicker(acao.t)}
                          aria-label={`Abrir radar de ${acao.t}. ${descreverRadar(pontuacao.contribuicoes)}`}
                          className="shrink-0 rounded-md outline-none transition-transform duration-150 focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97]"
                        >
                          <MiniRadar
                            ticker={acao.t}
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
                {classe.indicadores
                  .map(({ rotulo }) => `${letraDoIndicador(rotulo)} ${rotulo.replace(/ \(.*\)$/, "")}`)
                  .join(" · ")}
                . Quanto mais longe do centro, melhor.
              </p>
            </section>

            <Card size="sm" data-pdf-bloco>
              <CardHeader>
                <CardTitle>Tabela comparativa</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3">
                <TabelaAcoes resultados={comparacao.resultados} mercado={mercado} medianas={medianas} />
                {/* Fora do PDF: lá, os pesos saem em "Dados desta comparação". */}
                <details className="border-t pt-3" data-pdf-ocultar>
                  <summary className="cursor-pointer text-xs font-medium select-none">
                    Como ler a nota
                  </summary>
                  <ul className="mt-3 grid gap-3 text-sm @3xl:grid-cols-2">
                    {classe.indicadores.map(({ id, rotulo, descricao }) => (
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
                  <p className="mt-3 text-xs text-muted-foreground">
                    Em bancos e seguradoras, o peso do endividamento é redistribuído, e o radar
                    mostra esse eixo em posição neutra. As faixas de P/L e dívida variam por grupo
                    de setores, mas compare preferencialmente empresas parecidas.
                  </p>
                </details>
              </CardContent>
            </Card>

            <SimuladorAcoes
              itens={comparacao.resultados.map(({ acao, cor, pontuacao, metricas }) => ({
                ticker: acao.t,
                cor,
                nota: pontuacao.nota,
                dividendYield: metricas.dividendYield,
              }))}
              cotadoEmDolar={eua}
              valor={investidor.valor}
              configuracao={simulador}
              dolar={base?.dolar?.valor}
              onValorChange={(valor) => onInvestidorChange({ valor })}
              onChange={onSimuladorChange}
            />

            {base ? (
              <DadosComparacao
                mercado={mercado}
                resultados={ordenados}
                base={base}
                perfil={investidor.perfil}
                pesosManuais={pesosManuais !== null}
                pesos={pesos}
                tickersComPrecoRecente={tickersComPrecoRecente}
                dataBase={dataBase}
              />
            ) : null}
          </div>
        ) : null}
      </div>

      <DetalheNota
        resultado={
          detalhe ? { oferta: { nome: detalhe.acao.t, cor: detalhe.cor }, pontuacao: detalhe.pontuacao } : null
        }
        visual={
          detalhe ? (
            <MiniRadar
              grande
              ticker={detalhe.acao.t}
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

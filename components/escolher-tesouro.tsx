"use client";

import { useEffect, useState } from "react";
import { descreverTaxa } from "@/config/rotulos";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { buscarJson } from "@/lib/buscar";
import { inicioDasParcelas } from "@/lib/fixed-income/fluxos";
import { formatarBRL, formatarData, formatarNumero } from "@/lib/format";
import { posicaoDaTaxa } from "@/lib/tesouro/processar";
import type { BaseTesouro, HistoricoTesouro, PosicaoDaTaxa, TituloTesouro } from "@/lib/tesouro/types";
import { CarregandoAcessivel, Esqueleto } from "./esqueleto";
import { GraficoHistoricoTaxa } from "./graficos";

type Grupo = Pick<TituloTesouro, "indexador" | "fluxo"> & {
  rotulo: string;
  descricao: string;
  /** Grupos longos começam fechados para a lista caber na tela. */
  recolhido?: boolean;
};

const GRUPOS: readonly Grupo[] = [
  {
    indexador: "selic",
    fluxo: "unico",
    rotulo: "Tesouro Selic",
    descricao: "Acompanha a Selic. O preço oscila pouco antes do vencimento.",
  },
  {
    indexador: "pre",
    fluxo: "unico",
    rotulo: "Tesouro Prefixado",
    descricao: "Taxa fixa até o vencimento. Antes dele, o preço segue o mercado.",
  },
  {
    indexador: "ipca",
    fluxo: "unico",
    rotulo: "Tesouro IPCA+",
    descricao: "Inflação mais uma taxa fixa. Antes do vencimento, o preço segue o mercado.",
  },
  {
    indexador: "pre",
    fluxo: "semestral",
    rotulo: "Tesouro Prefixado com Juros Semestrais",
    descricao: "Taxa fixa, com juros pagos a cada seis meses e IR retido em cada pagamento.",
  },
  {
    indexador: "ipca",
    fluxo: "semestral",
    rotulo: "Tesouro IPCA+ com Juros Semestrais",
    descricao: "Inflação mais taxa fixa, com juros pagos a cada seis meses e IR retido em cada um.",
  },
  {
    indexador: "ipca",
    fluxo: "renda",
    rotulo: "Tesouro Renda+",
    descricao:
      "Para a aposentadoria: acumula até o ano do nome e depois paga 240 parcelas mensais corrigidas pelo IPCA.",
    recolhido: true,
  },
  {
    indexador: "ipca",
    fluxo: "educa",
    rotulo: "Tesouro Educa+",
    descricao:
      "Para a educação: acumula até o ano do nome e depois paga 60 parcelas mensais corrigidas pelo IPCA.",
    recolhido: true,
  },
];

/** Vencimento ou, no Renda+ e no Educa+, o período das parcelas. */
function descreverPrazoTitulo({ fluxo, vencimento }: TituloTesouro): string {
  if (fluxo === "renda" || fluxo === "educa") {
    return `Parcelas de ${formatarMesAno(inicioDasParcelas(fluxo, vencimento))} a ${formatarMesAno(vencimento)}`;
  }
  return `Vence em ${formatarData(vencimento)}`;
}

const formatarMesAno = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("pt-BR", { month: "short", year: "numeric", timeZone: "UTC" });

/** "Taxa maior que em 91% das semanas desde fev. de 2025": a taxa de hoje está alta ou baixa? */
function descreverPosicao({ percentil, desde }: PosicaoDaTaxa): string {
  const pct = Math.round(percentil * 100);
  const periodo = `desde ${formatarMesAno(desde)}`;
  if (pct >= 50) return `Taxa maior que em ${pct}% das semanas ${periodo}`;
  return `Taxa menor que em ${100 - pct}% das semanas ${periodo}`;
}

/** Lista os títulos à venda no Tesouro Direto para entrar na comparação. */
export function EscolherTesouro({
  aberto,
  onEscolher,
  onFechar,
}: {
  aberto: boolean;
  onEscolher: (titulo: TituloTesouro, dataBase: string) => void;
  onFechar: () => void;
}) {
  const [base, setBase] = useState<BaseTesouro | null>(null);
  const [erro, setErro] = useState(false);
  // O histórico é opcional: se falhar, a lista sai sem ele.
  const [historico, setHistorico] = useState<HistoricoTesouro | null>(null);
  const [comGrafico, setComGrafico] = useState<string | null>(null);

  useEffect(() => {
    if (!aberto || base) return;
    let ativo = true;
    buscarJson<BaseTesouro>("/api/tesouro")
      .then((dados) => {
        if (ativo) setBase(dados);
      })
      .catch(() => {
        if (ativo) setErro(true);
      });
    return () => {
      ativo = false;
    };
  }, [aberto, base]);

  useEffect(() => {
    if (!aberto || historico) return;
    let ativo = true;
    buscarJson<HistoricoTesouro>("/api/tesouro/historico")
      .then((dados) => {
        if (ativo) setHistorico(dados);
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [aberto, historico]);

  return (
    <Dialog open={aberto} onOpenChange={(estaAberto) => !estaAberto && onFechar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Adicionar título do Tesouro Direto</DialogTitle>
          <DialogDescription>
            {base
              ? `Taxas de compra de ${formatarData(base.dataBase)}, do Tesouro Transparente. Elas mudam todo dia: confira no Tesouro Direto antes de investir.`
              : "Títulos à venda no Tesouro Direto."}
          </DialogDescription>
        </DialogHeader>
        {erro ? (
          <p role="alert" className="text-sm text-[var(--aviso)]">
            Não foi possível carregar os títulos do Tesouro.
          </p>
        ) : !base ? (
          <div className="grid gap-2">
            <CarregandoAcessivel texto="Carregando os títulos…" />
            <Esqueleto className="h-4 w-32" />
            {[0, 1, 2].map((indice) => (
              <Esqueleto key={indice} className="h-14 w-full rounded-lg" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4">
            {GRUPOS.map(({ indexador, fluxo, rotulo, descricao, recolhido }) => {
              const titulos = base.titulos.filter(
                (titulo) => titulo.indexador === indexador && (titulo.fluxo ?? "unico") === fluxo,
              );
              if (titulos.length === 0) return null;
              const lista = (
                <ul className="grid gap-2">
                  {titulos.map((titulo) => {
                    const serie = historico?.series[titulo.id];
                    const posicao = posicaoDaTaxa(titulo.taxa, serie);
                    const expandido = comGrafico === titulo.id;
                    return (
                      <li key={titulo.id} className="grid gap-1">
                        <Button
                          variant="outline"
                          className="h-auto w-full justify-between gap-3 py-2 text-left whitespace-normal"
                          onClick={() => onEscolher(titulo, base.dataBase)}
                        >
                          <span className="grid gap-0.5">
                            <span className="font-medium">{titulo.nome}</span>
                            <span className="text-xs font-normal text-muted-foreground">
                              {descreverPrazoTitulo(titulo)} · mínimo de {formatarBRL(titulo.minimo)}
                            </span>
                            {posicao ? (
                              <span className="text-xs font-normal text-muted-foreground">
                                {descreverPosicao(posicao)}
                              </span>
                            ) : null}
                          </span>
                          <span className="numeros-tabulares shrink-0 text-sm">
                            {descreverTaxa({ indexador, taxa: titulo.taxa })}
                          </span>
                        </Button>
                        {posicao && serie ? (
                          <button
                            type="button"
                            className="justify-self-start rounded-sm text-xs text-muted-foreground underline underline-offset-2 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                            aria-expanded={expandido}
                            onClick={() => setComGrafico(expandido ? null : titulo.id)}
                          >
                            {expandido ? "Ocultar histórico" : "Ver histórico da taxa"}
                          </button>
                        ) : null}
                        {posicao && serie && expandido ? (
                          <div className="grid gap-1">
                            <GraficoHistoricoTaxa serie={serie} taxaAtual={titulo.taxa} />
                            <p className="text-xs text-muted-foreground">
                              Mínima de {formatarNumero(posicao.minimo, 2)}%, mediana de{" "}
                              {formatarNumero(posicao.mediana, 2)}% e máxima de{" "}
                              {formatarNumero(posicao.maximo, 2)}% no período. A linha tracejada é a taxa
                              de hoje. Taxa passada não indica a futura.
                            </p>
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              );
              const cabecalho = (
                <div>
                  <h3 className="text-sm font-medium">{rotulo}</h3>
                  <p className="text-xs text-muted-foreground">{descricao}</p>
                </div>
              );
              return recolhido ? (
                <details key={`${indexador}-${fluxo}`} className="group grid gap-2">
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-3 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
                    {cabecalho}
                    <span className="shrink-0 pt-0.5 text-xs text-muted-foreground">
                      <span className="group-open:hidden">Ver {titulos.length}</span>
                      <span className="hidden group-open:inline">Ocultar</span>
                    </span>
                  </summary>
                  <div className="pt-2">{lista}</div>
                </details>
              ) : (
                <section key={`${indexador}-${fluxo}`} className="grid gap-2">
                  {cabecalho}
                  {lista}
                </section>
              );
            })}
            <p className="text-xs text-muted-foreground">
              Nos títulos que pagam antes do vencimento, a simulação supõe que cada pagamento,
              já sem IR, é reinvestido na mesma taxa do título. Dá para mudar isso nas premissas
              de mercado.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

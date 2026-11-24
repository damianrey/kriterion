"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, Info, OctagonAlert, Scale, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buscarJson } from "@/lib/buscar";
import {
  alternarItem,
  CARTEIRA_VAZIA,
  chaveDoItem,
  compararRetratos,
  estaNaCarteira,
  MAX_ITENS_CARTEIRA,
  novoRetrato,
  ROTULO_CLASSE,
  sanitizarCarteira,
  type Carteira,
  type ClasseCarteira,
  type ItemCarteira,
  type MudancaAtivo,
  type RetratoAtivo,
} from "@/lib/carteira";
import { situacoesDaClasse, URL_DA_CLASSE, type BaseDaClasse, type SituacaoAtivo } from "@/lib/carteira-retratos";
import { formatarData } from "@/lib/format";
import { moverItem } from "@/lib/gestos";
import { cn } from "@/lib/utils";
import { useAvisoDeRemocao } from "./avisos";
import { Selo } from "./cards-resultado";
import { ItemGestual } from "./item-gestual";

/** Fora do estado do comparador: a carteira não vai no link compartilhado. */
const CHAVE_CARTEIRA = "kriterion:carteira:v1";

function lerCarteira(): Carteira {
  try {
    const texto = localStorage.getItem(CHAVE_CARTEIRA);
    return texto ? sanitizarCarteira(JSON.parse(texto)) : CARTEIRA_VAZIA;
  } catch {
    return CARTEIRA_VAZIA;
  }
}

interface ContextoCarteira {
  carteira: Carteira;
  alternar: (item: ItemCarteira) => void;
  guardarRetrato: (retrato: Record<string, RetratoAtivo>) => void;
  /** Troca a carteira inteira: para desfazer e para reordenar. */
  restaurar: (carteira: Carteira) => void;
}

const Contexto = createContext<ContextoCarteira | null>(null);

export function ProvedorCarteira({ children }: { children: ReactNode }) {
  const [carteira, setCarteira] = useState(lerCarteira);

  useEffect(() => {
    try {
      localStorage.setItem(CHAVE_CARTEIRA, JSON.stringify(carteira));
    } catch {
      // Navegação privada ou armazenamento cheio: a carteira vale só nesta visita.
    }
  }, [carteira]);

  const valor = useMemo<ContextoCarteira>(
    () => ({
      carteira,
      alternar: (item) => setCarteira((atual) => alternarItem(atual, item)),
      guardarRetrato: (retrato) => setCarteira((atual) => ({ ...atual, retrato })),
      restaurar: setCarteira,
    }),
    [carteira],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/** Carteira atual e a ação de pôr ou tirar um ativo; null fora do provedor. */
export function useCarteira() {
  const contexto = useContext(Contexto);
  if (!contexto) return null;
  return {
    contem: (item: ItemCarteira) => estaNaCarteira(contexto.carteira, item),
    alternar: contexto.alternar,
    cheia: contexto.carteira.itens.length >= MAX_ITENS_CARTEIRA,
  };
}

/** Estrela para pôr ou tirar o ativo da carteira. Fora do provedor, não aparece. */
export function EstrelaCarteira({ classe, ticker, className }: ItemCarteira & { className?: string }) {
  const contexto = useContext(Contexto);
  if (!contexto) return null;
  const marcado = estaNaCarteira(contexto.carteira, { classe, ticker });
  const cheia = !marcado && contexto.carteira.itens.length >= MAX_ITENS_CARTEIRA;
  const titulo = marcado
    ? `Tirar ${ticker} da minha carteira`
    : cheia
      ? `A carteira tem o limite de ${MAX_ITENS_CARTEIRA} ativos`
      : `Acompanhar ${ticker} na minha carteira`;
  return (
    <button
      type="button"
      aria-pressed={marcado}
      aria-label={titulo}
      title={titulo}
      disabled={cheia}
      onClick={() => contexto.alternar({ classe, ticker })}
      className={cn(
        "inline-flex size-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-40",
        marcado && "text-[var(--aviso)] hover:text-[var(--aviso)]",
        className,
      )}
    >
      <Star className="size-3.5" fill={marcado ? "currentColor" : "none"} aria-hidden />
    </button>
  );
}

const ICONE_SEVERIDADE = {
  critico: { Icone: OctagonAlert, cor: "var(--negativo)" },
  aviso: { Icone: AlertTriangle, cor: "var(--aviso)" },
  info: { Icone: Info, cor: "var(--eixo)" },
} as const;

/** Busca as bases das classes com ativos na carteira e calcula a situação de cada um. */
function useSituacoes(itens: readonly ItemCarteira[], dataBase: string) {
  const [bases, setBases] = useState<Partial<Record<ClasseCarteira, BaseDaClasse>>>({});
  const classes = useMemo(() => [...new Set(itens.map(({ classe }) => classe))], [itens]);

  // Cada base é pedida uma vez: a chegada de uma não cancela as outras ainda em curso.
  const pedidas = useRef(new Set<ClasseCarteira>());
  const montado = useRef(true);
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  useEffect(() => {
    for (const classe of classes) {
      if (pedidas.current.has(classe)) continue;
      pedidas.current.add(classe);
      buscarJson<Record<string, unknown>>(URL_DA_CLASSE[classe])
        .then((dados) => {
          const lista = (classe === "fiis" ? dados.fiis : classe.startsWith("etfs") ? dados.etfs : dados.acoes) as
            BaseDaClasse["itens"];
          if (montado.current) setBases((atuais) => ({ ...atuais, [classe]: { classe, itens: lista } as BaseDaClasse }));
        })
        // Sem a base, os ativos da classe ficam sem situação e sem aviso; libera para tentar de novo.
        .catch(() => pedidas.current.delete(classe));
    }
  }, [classes]);

  return useMemo(() => {
    const situacoes: Record<string, SituacaoAtivo | null> = {};
    for (const classe of classes) {
      const base = bases[classe];
      if (!base) continue;
      const tickers = itens.filter((item) => item.classe === classe).map(({ ticker }) => ticker);
      for (const [ticker, situacao] of Object.entries(situacoesDaClasse(base, tickers, dataBase))) {
        situacoes[chaveDoItem({ classe, ticker })] = situacao;
      }
    }
    return situacoes;
  }, [bases, classes, itens, dataBase]);
}

/**
 * Card da carteira: os ativos marcados com a estrela, a situação de cada um e o que mudou desde a
 * última vez que o usuário marcou como visto.
 */
export function PainelCarteira({
  dataBase,
  onAbrir,
}: {
  dataBase: string;
  onAbrir: (item: ItemCarteira) => void;
}) {
  const contexto = useContext(Contexto);
  const itens = contexto?.carteira.itens ?? CARTEIRA_VAZIA.itens;
  const situacoes = useSituacoes(itens, dataBase);
  const [aberto, setAberto] = useState(false);
  const avisar = useAvisoDeRemocao();

  const retratoAtual = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(situacoes).map(([chave, situacao]) => [chave, situacao?.retrato ?? null]),
      ),
    [situacoes],
  );
  const antes = contexto?.carteira.retrato ?? CARTEIRA_VAZIA.retrato;
  const mudancas = useMemo(
    () => compararRetratos(itens, antes, retratoAtual),
    [itens, antes, retratoAtual],
  );

  // Ativo novo na carteira começa com o retrato de hoje: não há o que comparar ainda.
  const guardar = contexto?.guardarRetrato;
  useEffect(() => {
    if (!guardar) return;
    const semRetrato = itens.filter((item) => !antes[chaveDoItem(item)] && retratoAtual[chaveDoItem(item)]);
    if (semRetrato.length === 0) return;
    guardar({
      ...antes,
      ...Object.fromEntries(semRetrato.map((item) => [chaveDoItem(item), retratoAtual[chaveDoItem(item)]!])),
    });
  }, [guardar, itens, antes, retratoAtual]);

  if (!contexto || itens.length === 0) return null;

  const desde = mudancas
    .map((mudanca) => antes[chaveDoItem(mudanca)]?.data)
    .filter(Boolean)
    .sort()[0];
  const porAtivo = new Map<string, MudancaAtivo[]>();
  for (const mudanca of mudancas) {
    porAtivo.set(chaveDoItem(mudanca), [...(porAtivo.get(chaveDoItem(mudanca)) ?? []), mudanca]);
  }

  return (
    <Card size="sm">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Star className="size-4 text-[var(--aviso)]" fill="currentColor" aria-hidden />
          Minha carteira
          <span className="font-normal text-muted-foreground">({itens.length})</span>
        </CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn("text-xs", mudancas.length > 0 ? "font-medium" : "text-muted-foreground")} role="status">
            {mudancas.length === 0
              ? "Nada mudou desde a última visita"
              : `${mudancas.length} ${mudancas.length === 1 ? "mudança" : "mudanças"}${desde ? ` desde ${formatarData(desde)}` : ""}`}
          </span>
          {mudancas.length > 0 ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => contexto.guardarRetrato(novoRetrato(itens, antes, retratoAtual))}
            >
              Marcar como visto
            </Button>
          ) : null}
          <Button size="sm" variant="ghost" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
            {aberto ? "Ocultar" : "Ver ativos"}
          </Button>
        </div>
      </CardHeader>
      {mudancas.length > 0 || aberto ? (
        <CardContent className="grid gap-3">
          {mudancas.length > 0 ? (
            <ul className="grid gap-1.5" aria-label="Mudanças desde a última visita">
              {mudancas.map((mudanca) => {
                const { Icone, cor } = ICONE_SEVERIDADE[mudanca.severidade];
                return (
                  <li key={`${chaveDoItem(mudanca)}-${mudanca.tipo}`} className="flex gap-1.5 text-xs leading-snug">
                    <Icone className="mt-px size-3.5 shrink-0" style={{ color: cor }} aria-hidden />
                    <span>
                      <strong className="font-medium">{mudanca.ticker}</strong>{" "}
                      <span className="text-muted-foreground">({ROTULO_CLASSE[mudanca.classe]})</span>:{" "}
                      {mudanca.mensagem}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {aberto ? (
            <ul className="grid gap-1 sm:grid-cols-2 xl:grid-cols-3">
              {itens.map((item) => {
                const chave = chaveDoItem(item);
                const situacao = situacoes[chave];
                const tirar = () => {
                  const anterior = contexto.carteira;
                  contexto.alternar(item);
                  avisar(`${item.ticker} saiu da carteira`, () => contexto.restaurar(anterior));
                };
                return (
                  <li key={chave} className="min-w-0">
                    <ItemGestual
                      titulo={`${item.ticker} · ${ROTULO_CLASSE[item.classe]}`}
                      onRemover={tirar}
                      rotuloRemover="Tirar"
                      acoes={[{ rotulo: "Comparar", icone: <Scale />, onSelecionar: () => onAbrir(item) }]}
                      reordenar={{
                        grupo: "carteira",
                        indice: itens.indexOf(item),
                        onSoltar: (de, para) =>
                          contexto.restaurar({ ...contexto.carteira, itens: moverItem(itens, de, para) }),
                      }}
                      className={cn("rounded-md border", porAtivo.has(chave) && "border-foreground/30")}
                    >
                      <div className="flex items-center gap-2 px-2 py-1.5 text-xs">
                        <EstrelaCarteira {...item} />
                        <span className="grid min-w-0 flex-1">
                          <span className="font-medium">{item.ticker}</span>
                          <span className="truncate text-muted-foreground">
                            {situacao === undefined
                              ? `${ROTULO_CLASSE[item.classe]} · carregando…`
                              : situacao === null
                                ? `${ROTULO_CLASSE[item.classe]} · fora da base`
                                : `${ROTULO_CLASSE[item.classe]} · nota ${situacao.retrato.nota}`}
                          </span>
                        </span>
                        {situacao ? <Selo classificacao={situacao.classificacao} /> : null}
                        <Button size="xs" variant="ghost" onClick={() => onAbrir(item)}>
                          Comparar
                        </Button>
                      </div>
                    </ItemGestual>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {aberto ? (
            <p className="text-xs text-muted-foreground">
              Fica só neste aparelho e não vai no link compartilhado. A nota da carteira usa o perfil
              moderado, sem pesos ajustados, para que as mudanças venham dos dados.
            </p>
          ) : null}
        </CardContent>
      ) : null}
    </Card>
  );
}

"use client";

import { useState, type ReactNode } from "react";
import { AlertTriangle, CircleCheck, CircleMinus, Info, OctagonAlert } from "lucide-react";
import { RENDA_FIXA_BANCARIA } from "@/config/classes/renda-fixa-bancaria";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Classificacao, ResultadoPontuacao } from "@/lib/engine/types";
import type { Alerta, ResultadoOferta, Severidade } from "@/lib/fixed-income/types";
import { formatarBRL, formatarNumero, formatarPercentual } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CascataNota } from "./cascata-nota";
import { COLUNAS_POR_OFERTA, MarcaSerie } from "./lista-ofertas";

const SELO: Record<Classificacao, { rotulo: string; Icone: typeof CircleCheck; cor: string }> = {
  destaque: { rotulo: "Destaque", Icone: CircleCheck, cor: "var(--positivo)" },
  neutro: { rotulo: "Neutro", Icone: CircleMinus, cor: "var(--eixo)" },
  atencao: { rotulo: "Atenção", Icone: AlertTriangle, cor: "var(--negativo)" },
};

const ALERTA: Record<Severidade, { Icone: typeof Info; cor: string }> = {
  critico: { Icone: OctagonAlert, cor: "var(--negativo)" },
  aviso: { Icone: AlertTriangle, cor: "var(--aviso)" },
  info: { Icone: Info, cor: "var(--eixo)" },
};

export function Selo({ classificacao }: { classificacao: Classificacao }) {
  const { rotulo, Icone, cor } = SELO[classificacao];
  return (
    <Badge variant="outline" style={{ color: cor, borderColor: cor }}>
      <Icone aria-hidden /> {rotulo}
    </Badge>
  );
}

export function ListaAlertas({ alertas }: { alertas: Alerta[] }) {
  if (alertas.length === 0) return null;
  return (
    <ul className="grid gap-1.5">
      {alertas.map(({ id, severidade, mensagem }) => {
        const { Icone, cor } = ALERTA[severidade];
        return (
          <li key={id} className="flex gap-1.5 text-xs leading-snug">
            <Icone className="mt-px size-3.5 shrink-0" style={{ color: cor }} aria-hidden />
            <span>{mensagem}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function DetalheNota({
  resultado,
  visual,
  onFechar,
}: {
  resultado: { oferta: { nome: string; cor?: number }; pontuacao: ResultadoPontuacao } | null;
  /** Gráfico opcional acima da conta, como a versão grande do radar. */
  visual?: ReactNode;
  onFechar: () => void;
}) {
  return (
    <Dialog open={resultado !== null} onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        {resultado ? (
          <>
            <DialogHeader>
              <DialogTitle>Como a nota foi calculada</DialogTitle>
              <DialogDescription>
                {resultado.oferta.nome}: cada indicador vira uma nota de 0 a 100, que multiplicada
                pelo peso gera os pontos.
              </DialogDescription>
            </DialogHeader>
            <CascataNota
              contribuicoes={resultado.pontuacao.contribuicoes}
              notaSemLimite={resultado.pontuacao.notaSemLimite}
              limite={
                resultado.pontuacao.limitadaPorRedFlag
                  ? RENDA_FIXA_BANCARIA.notaMaximaComRedFlag
                  : null
              }
              cor={resultado.oferta.cor}
            />
            {visual}
            <details className="border-t pt-3">
              <summary className="cursor-pointer text-xs font-medium select-none">
                Ver a conta em tabela
              </summary>
              <div className="mt-3 overflow-x-auto">
                <Table className="numeros-tabulares">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Indicador</TableHead>
                      <TableHead>Valor</TableHead>
                      <TableHead className="text-right">Nota</TableHead>
                      <TableHead className="text-right">Peso</TableHead>
                      <TableHead className="text-right">Pontos</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {resultado.pontuacao.contribuicoes.map(
                      ({ id, rotulo, valorTexto, notaNormalizada, peso, pontos }) => (
                        <TableRow key={id}>
                          <TableCell>{rotulo}</TableCell>
                          <TableCell className="whitespace-normal">{valorTexto}</TableCell>
                          <TableCell className="text-right">
                            {formatarNumero(notaNormalizada, 1)}
                          </TableCell>
                          <TableCell className="text-right">
                            {formatarPercentual(peso * 100, 1)}
                          </TableCell>
                          <TableCell className="text-right">{formatarNumero(pontos, 1)}</TableCell>
                        </TableRow>
                      ),
                    )}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={4}>Soma dos pontos</TableCell>
                      <TableCell className="text-right">
                        {formatarNumero(resultado.pontuacao.notaSemLimite, 1)}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              </div>
            </details>
            {resultado.pontuacao.redFlags.length > 0 ? (
              <div className="grid gap-1 text-xs">
                <p className="font-medium">
                  {resultado.pontuacao.limitadaPorRedFlag
                    ? `Nota limitada a ${RENDA_FIXA_BANCARIA.notaMaximaComRedFlag} por alerta importante:`
                    : "Alerta importante:"}
                </p>
                <ul className="list-disc pl-4">
                  {resultado.pontuacao.redFlags.map(({ id, mensagem }) => (
                    <li key={id}>{mensagem}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="flex items-center gap-3">
              <span className="text-2xl font-semibold">{resultado.pontuacao.nota}</span>
              <Selo classificacao={resultado.pontuacao.classificacao} />
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function CardsResultado({
  resultados,
  ranking,
}: {
  resultados: ResultadoOferta[];
  ranking: string[];
}) {
  const [detalheId, setDetalheId] = useState<string | null>(null);
  const ordenados = ranking.map((id) => resultados.find(({ oferta }) => oferta.id === id)!);
  const detalhe = ordenados.find(({ oferta }) => oferta.id === detalheId) ?? null;

  return (
    <>
      <div
        className={cn(
          "grid gap-3 @xl:grid-cols-2 @[52rem]:grid-cols-3",
          COLUNAS_POR_OFERTA[ordenados.length],
        )}
      >
        {ordenados.map((resultado) => {
          const { oferta, simulacao, pontuacao, alertas } = resultado;
          return (
            <Card key={oferta.id} size="sm">
              <CardContent className="grid grid-cols-1 gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <MarcaSerie cor={oferta.cor} />
                      <h3 className="truncate text-sm font-medium">{oferta.nome}</h3>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">{oferta.instituicao}</p>
                  </div>
                  <Selo classificacao={pontuacao.classificacao} />
                </div>
                <div className="flex items-end justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setDetalheId(oferta.id)}
                    aria-label={`Nota ${pontuacao.nota} de 100. Ver como foi calculada`}
                    className="group rounded-md text-left outline-none transition-transform duration-150 focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97]"
                  >
                    <span className="text-4xl font-semibold tracking-tight">{pontuacao.nota}</span>
                    <span className="ml-1 text-xs text-muted-foreground underline underline-offset-2 group-hover:text-foreground">
                      de 100
                    </span>
                  </button>
                  <div className="text-right text-xs text-muted-foreground">
                    <p className="text-sm font-medium text-foreground">
                      {formatarBRL(simulacao.valorLiquido)}
                    </p>
                    <p>{formatarPercentual(simulacao.pctCdiLiquido, 1)} do CDI líquido</p>
                  </div>
                </div>
                <ListaAlertas alertas={alertas} />
              </CardContent>
            </Card>
          );
        })}
      </div>
      <DetalheNota resultado={detalhe} onFechar={() => setDetalheId(null)} />
    </>
  );
}


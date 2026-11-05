"use client";

import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Perfil } from "@/lib/engine/types";
import type { Aba } from "@/lib/estado";

export interface RespostasGuia {
  aba: Aba;
  perfil: Perfil;
  precisaLiquidez: boolean;
}

interface Opcao<V> {
  valor: V;
  rotulo: string;
  descricao: string;
}

interface Pergunta<V> {
  titulo: string;
  /** Por que a pergunta existe: o que muda no site com a resposta. */
  porque: string;
  opcoes: Opcao<V>[];
}

const NAO_SEI = "nao-sei" as const;

const PERGUNTA_ABA: Pergunta<Aba | typeof NAO_SEI> = {
  titulo: "O que você quer comparar?",
  porque: "Cada classe tem critérios próprios. Dá para trocar a qualquer momento nas abas.",
  opcoes: [
    { valor: "renda-fixa", rotulo: "Renda fixa", descricao: "CDB, LCI e LCA de bancos." },
    { valor: "acoes", rotulo: "Ações", descricao: "Empresas da B3 ou dos EUA." },
    { valor: "fiis", rotulo: "FIIs", descricao: "Fundos imobiliários da B3." },
    { valor: "etfs", rotulo: "ETFs", descricao: "Fundos de índice da B3 ou dos EUA." },
    { valor: NAO_SEI, rotulo: "Ainda não sei", descricao: "Começa pela renda fixa." },
  ],
};

const PERGUNTA_PERFIL: Pergunta<Perfil | typeof NAO_SEI> = {
  titulo: "Como você lida com oscilações?",
  porque: "A resposta muda os pesos da nota, e não os dados de cada investimento.",
  opcoes: [
    {
      valor: "conservador",
      rotulo: "Prefiro pouca oscilação",
      descricao: "Mesmo que isso signifique rendimentos menores.",
    },
    {
      valor: "moderado",
      rotulo: "Aceito alguma oscilação",
      descricao: "Equilíbrio entre estabilidade e rendimento.",
    },
    {
      valor: "arrojado",
      rotulo: "Aceito oscilações grandes",
      descricao: "Em busca de rendimentos maiores, sem garantia de obtê-los.",
    },
    { valor: NAO_SEI, rotulo: "Não sei", descricao: "Usa os pesos do meio, do perfil moderado." },
  ],
};

const PERGUNTA_LIQUIDEZ: Pergunta<"sim" | "nao" | typeof NAO_SEI> = {
  titulo: "Você pode precisar do dinheiro antes do previsto?",
  porque: "Se sim, a facilidade de resgatar ou vender ganha mais peso na nota.",
  opcoes: [
    { valor: "sim", rotulo: "Sim", descricao: "Aumenta o peso da liquidez." },
    { valor: "nao", rotulo: "Não", descricao: "Mantém os pesos do perfil." },
    {
      valor: NAO_SEI,
      rotulo: "Não sei",
      descricao: "Considera que pode precisar e aumenta o peso da liquidez.",
    },
  ],
};

function Opcoes<V extends string>({
  pergunta,
  valor,
  onChange,
}: {
  pergunta: Pergunta<V>;
  valor: V | null;
  onChange: (valor: V) => void;
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="sr-only">{pergunta.titulo}</legend>
      {pergunta.opcoes.map((opcao) => (
        <label
          key={opcao.valor}
          className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm transition-transform duration-150 active:scale-[0.99] has-checked:border-primary has-checked:bg-muted/50 has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
        >
          <input
            type="radio"
            name={pergunta.titulo}
            className="mt-0.5 size-4 accent-[var(--primary)] outline-none"
            checked={valor === opcao.valor}
            onChange={() => onChange(opcao.valor)}
          />
          <span className="grid gap-0.5">
            <span className="font-medium">{opcao.rotulo}</span>
            <span className="text-xs text-muted-foreground">{opcao.descricao}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/** Três perguntas opcionais, uma por vez, para quem chega sem saber por onde começar. */
export function GuiaInicial({
  aberto,
  onConcluir,
  onFechar,
}: {
  aberto: boolean;
  onConcluir: (respostas: RespostasGuia) => void;
  onFechar: () => void;
}) {
  const [passo, setPasso] = useState(0);
  const [aba, setAba] = useState<Aba | typeof NAO_SEI | null>(null);
  const [perfil, setPerfil] = useState<Perfil | typeof NAO_SEI | null>(null);
  const [liquidez, setLiquidez] = useState<"sim" | "nao" | typeof NAO_SEI | null>(null);

  const perguntas = [PERGUNTA_ABA, PERGUNTA_PERFIL, PERGUNTA_LIQUIDEZ];
  const pergunta = perguntas[passo];
  const respondida = [aba, perfil, liquidez][passo] !== null;
  const ultimo = passo === perguntas.length - 1;

  const avancar = () => {
    if (!ultimo) {
      setPasso(passo + 1);
      return;
    }
    onConcluir({
      aba: aba === NAO_SEI || aba === null ? "renda-fixa" : aba,
      perfil: perfil === NAO_SEI || perfil === null ? "moderado" : perfil,
      precisaLiquidez: liquidez !== "nao",
    });
    setPasso(0);
  };

  return (
    <Dialog open={aberto} onOpenChange={(estaAberto) => !estaAberto && onFechar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <p className="text-xs text-muted-foreground">
            Passo {passo + 1} de {perguntas.length}
          </p>
          <DialogTitle>{pergunta.titulo}</DialogTitle>
          <DialogDescription>{pergunta.porque}</DialogDescription>
        </DialogHeader>
        {passo === 0 ? (
          <Opcoes pergunta={PERGUNTA_ABA} valor={aba} onChange={setAba} />
        ) : passo === 1 ? (
          <Opcoes pergunta={PERGUNTA_PERFIL} valor={perfil} onChange={setPerfil} />
        ) : (
          <Opcoes pergunta={PERGUNTA_LIQUIDEZ} valor={liquidez} onChange={setLiquidez} />
        )}
        <DialogFooter className="sm:justify-between">
          {passo > 0 ? (
            <Button variant="outline" onClick={() => setPasso(passo - 1)}>
              <ArrowLeft /> Voltar
            </Button>
          ) : (
            <Button variant="outline" onClick={onFechar}>
              Pular
            </Button>
          )}
          <Button disabled={!respondida} onClick={avancar}>
            {ultimo ? "Ver comparação" : "Continuar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

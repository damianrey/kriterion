"use client";

import { useId, useState, type ReactNode } from "react";
import { CircleHelp } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatarData, formatarNumero, interpretarData, interpretarNumero } from "@/lib/format";

/** Dica que abre com o mouse e também com toque, onde hover não existe. */
export function Ajuda({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        delay={150}
        data-pdf-ocultar
        aria-label={`Ajuda: ${titulo}`}
        className="alvo-toque inline-flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
      >
        <CircleHelp className="size-3.5" aria-hidden />
      </PopoverTrigger>
      <PopoverContent className="w-64 text-xs leading-relaxed">{children}</PopoverContent>
    </Popover>
  );
}

function Rotulo({ htmlFor, texto, ajuda }: { htmlFor?: string; texto: string; ajuda?: ReactNode }) {
  return (
    <div className="flex min-h-5 items-center gap-1">
      <Label htmlFor={htmlFor} className="text-xs font-medium">
        {texto}
      </Label>
      {ajuda ? <Ajuda titulo={texto}>{ajuda}</Ajuda> : null}
    </div>
  );
}

interface CampoNumeroProps {
  rotulo: string;
  valor: number;
  onChange: (valor: number) => void;
  casas?: number;
  min?: number;
  max?: number;
  prefixo?: string;
  sufixo?: string;
  ajuda?: ReactNode;
  desabilitado?: boolean;
}

/** Número com vírgula decimal: enquanto há foco, mantém o texto digitado. */
export function CampoNumero({
  rotulo,
  valor,
  onChange,
  casas = 2,
  min = -Infinity,
  max = Infinity,
  prefixo,
  sufixo,
  ajuda,
  desabilitado,
}: CampoNumeroProps) {
  const id = useId();
  const [rascunho, setRascunho] = useState<string | null>(null);
  const exibido = rascunho ?? formatarNumero(valor, casas);

  return (
    <div className="grid gap-1.5">
      <Rotulo htmlFor={id} texto={rotulo} ajuda={ajuda} />
      <div className="relative">
        {prefixo ? (
          <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-muted-foreground">
            {prefixo}
          </span>
        ) : null}
        <Input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          disabled={desabilitado}
          className={`numeros-tabulares ${prefixo ? "pl-8" : ""} ${sufixo ? "pr-16" : ""}`}
          value={exibido}
          onFocus={(evento) => {
            setRascunho(exibido);
            evento.target.select();
          }}
          onChange={(evento) => {
            setRascunho(evento.target.value);
            const numero = interpretarNumero(evento.target.value);
            if (numero !== null) onChange(Math.min(max, Math.max(min, numero)));
          }}
          onBlur={() => setRascunho(null)}
        />
        {sufixo ? (
          <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted-foreground">
            {sufixo}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function CampoTexto({
  rotulo,
  valor,
  onChange,
  placeholder,
}: {
  rotulo: string;
  valor: string;
  onChange: (valor: string) => void;
  placeholder?: string;
}) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <Rotulo htmlFor={id} texto={rotulo} />
      <Input
        id={id}
        value={valor}
        placeholder={placeholder}
        maxLength={80}
        onChange={(evento) => onChange(evento.target.value)}
      />
    </div>
  );
}

/** Data digitada em DD/MM/AAAA, independente do idioma do navegador. */
export function CampoData({
  rotulo,
  valor,
  onChange,
}: {
  rotulo: string;
  valor: string;
  onChange: (iso: string) => void;
}) {
  const id = useId();
  const [rascunho, setRascunho] = useState<string | null>(null);
  const texto = rascunho ?? formatarData(valor);
  const invalido = rascunho !== null && rascunho.length === 10 && !interpretarData(rascunho);

  return (
    <div className="grid gap-1.5">
      <Rotulo htmlFor={id} texto={rotulo} />
      <Input
        id={id}
        inputMode="numeric"
        placeholder="DD/MM/AAAA"
        maxLength={10}
        aria-invalid={invalido}
        className="numeros-tabulares"
        value={texto}
        onFocus={() => setRascunho(texto)}
        onChange={(evento) => {
          const digitos = evento.target.value.replace(/\D/g, "").slice(0, 8);
          const mascara = [digitos.slice(0, 2), digitos.slice(2, 4), digitos.slice(4)]
            .filter(Boolean)
            .join("/");
          setRascunho(mascara);
          const iso = interpretarData(mascara);
          if (iso) onChange(iso);
        }}
        onBlur={() => setRascunho(null)}
      />
    </div>
  );
}

export function CampoSelect<T extends string>({
  rotulo,
  valor,
  opcoes,
  onChange,
  ajuda,
}: {
  rotulo: string;
  valor: T;
  opcoes: { value: T; label: string }[];
  onChange: (valor: T) => void;
  ajuda?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <Rotulo htmlFor={id} texto={rotulo} ajuda={ajuda} />
      <Select
        value={valor}
        items={opcoes}
        onValueChange={(novo) => {
          if (novo !== null) onChange(novo);
        }}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {opcoes.map(({ value, label }) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

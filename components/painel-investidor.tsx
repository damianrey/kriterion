"use client";

import { useId } from "react";
import { RENDA_FIXA_BANCARIA } from "@/config/classes/renda-fixa-bancaria";
import { OPCOES_PERFIL } from "@/config/rotulos";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { Pesos } from "@/lib/engine/types";
import type { IdIndicador, Investidor } from "@/lib/fixed-income/types";
import { AjustePesos } from "./ajuste-pesos";
import { Ajuda, CampoNumero, CampoSelect } from "./campos";

export function Alternador({
  rotulo,
  ajuda,
  ligado,
  onChange,
}: {
  rotulo: string;
  ajuda: string;
  ligado: boolean;
  onChange: (ligado: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-1">
        <Label htmlFor={id} className="text-xs font-medium">
          {rotulo}
        </Label>
        <Ajuda titulo={rotulo}>{ajuda}</Ajuda>
      </div>
      <Switch id={id} checked={ligado} onCheckedChange={onChange} />
    </div>
  );
}

export function PainelInvestidor({
  investidor,
  onChange,
  pesosEfetivos,
  pesosManuais,
  onPesosChange,
}: {
  investidor: Investidor;
  onChange: (parcial: Partial<Investidor>) => void;
  /** Frações de 0 a 1, já com perfil e ajustes aplicados. */
  pesosEfetivos: Pesos<IdIndicador> | null;
  pesosManuais: Pesos<IdIndicador> | null;
  onPesosChange: (pesos: Pesos<IdIndicador> | null) => void;
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Seus parâmetros</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <CampoNumero
          rotulo="Valor a investir"
          prefixo="R$"
          valor={investidor.valor}
          min={1}
          onChange={(valor) => onChange({ valor })}
        />
        <CampoNumero
          rotulo="Aporte mensal"
          prefixo="R$"
          valor={investidor.aporteMensal ?? 0}
          min={0}
          onChange={(aporteMensal) => onChange({ aporteMensal: Math.max(0, aporteMensal) })}
          ajuda="Quanto você aplica todo mês, além do valor inicial. Cada aporte paga IR pelo próprio prazo: os mais recentes caem em alíquota maior. Deixe zero para simular só a aplicação inicial."
        />
        <CampoNumero
          rotulo="Horizonte"
          sufixo="meses"
          casas={0}
          valor={investidor.horizonteMeses}
          min={1}
          max={360}
          onChange={(horizonteMeses) => onChange({ horizonteMeses: Math.round(horizonteMeses) })}
          ajuda="Todas as ofertas são comparadas neste mesmo prazo."
        />
        <CampoSelect
          rotulo="Perfil"
          valor={investidor.perfil}
          opcoes={OPCOES_PERFIL}
          onChange={(perfil) => onChange({ perfil })}
          ajuda="Ajusta os pesos: o conservador dá mais peso à segurança, e o arrojado, à rentabilidade."
        />
        <Alternador
          rotulo="Preciso de liquidez antes do vencimento"
          ajuda="Aumenta o peso da liquidez para 30% e avisa nas ofertas sem resgate diário."
          ligado={investidor.precisaLiquidez}
          onChange={(precisaLiquidez) => onChange({ precisaLiquidez })}
        />
        <Alternador
          rotulo="Somar ofertas da mesma instituição no FGC"
          ajuda="Ligado: considera que você aplicaria em todas as ofertas, como uma carteira. Desligado: trata as ofertas como alternativas entre si e verifica cada uma isoladamente."
          ligado={investidor.somarExposicao}
          onChange={(somarExposicao) => onChange({ somarExposicao })}
        />

        <AjustePesos
          indicadores={RENDA_FIXA_BANCARIA.indicadores}
          pesosEfetivos={pesosEfetivos}
          pesosManuais={pesosManuais}
          onChange={onPesosChange}
        />
      </CardContent>
    </Card>
  );
}

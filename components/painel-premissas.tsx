"use client";

import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { OPCOES_REINVESTIMENTO } from "@/config/rotulos";
import type { Premissas } from "@/lib/fixed-income/types";
import { formatarData } from "@/lib/format";
import { CampoNumero, CampoSelect } from "./campos";

export type StatusMercado = "carregando" | "ok" | "parcial" | "falha" | "ocioso";

function textoStatus(status: StatusMercado, premissas: Premissas): string {
  const data = formatarData(premissas.atualizadoEm);
  if (status === "carregando") return "Buscando dados no Banco Central…";
  if (status === "falha") return `Banco Central indisponível. Usando valores de ${data}.`;
  if (status === "parcial") return `Parte das fontes falhou. Dados de ${data}.`;
  const focus = premissas.dataFocus ? ` Focus de ${formatarData(premissas.dataFocus)}.` : "";
  return premissas.origem === "bcb"
    ? `Banco Central, atualizado em ${data}.${focus}`
    : `Valores padrão de ${data}.${focus}`;
}

export function PainelPremissas({
  premissas,
  efetivas,
  status,
  mostrarReinvestimento,
  onChange,
  onAtualizar,
}: {
  premissas: Premissas;
  /** Só faz diferença com títulos que pagam antes do vencimento na comparação. */
  mostrarReinvestimento: boolean;
  /** Premissas com a projeção já calculada para o horizonte. */
  efetivas: Premissas;
  status: StatusMercado;
  onChange: (parcial: Partial<Premissas>) => void;
  onAtualizar: () => void;
}) {
  const editarProjecao = (parcial: Partial<Premissas>) =>
    onChange({
      cdiProjetado: efetivas.cdiProjetado,
      ipcaProjetado: efetivas.ipcaProjetado,
      ...parcial,
      projecaoAutomatica: false,
    });

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Premissas de mercado</CardTitle>
        <CardAction>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Atualizar dados do Banco Central"
            disabled={status === "carregando"}
            onClick={onAtualizar}
          >
            <RefreshCw className={status === "carregando" ? "animate-spin" : ""} />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div className="grid grid-cols-2 gap-3">
          <CampoNumero
            rotulo="CDI atual"
            sufixo="% a.a."
            valor={premissas.cdiAtual}
            min={0}
            max={100}
            onChange={(cdiAtual) => onChange({ cdiAtual })}
          />
          <CampoNumero
            rotulo="Selic atual"
            sufixo="% a.a."
            valor={premissas.selicAtual}
            min={0}
            max={100}
            onChange={(selicAtual) => onChange({ selicAtual })}
          />
          <CampoNumero
            rotulo="CDI médio projetado"
            sufixo="% a.a."
            valor={efetivas.cdiProjetado}
            min={0}
            max={100}
            onChange={(cdiProjetado) => editarProjecao({ cdiProjetado })}
            ajuda="Média esperada do CDI no seu horizonte, usada nos cálculos. Vem da mediana do Boletim Focus para a Selic; ao editar, passa a valer o seu número."
          />
          <CampoNumero
            rotulo="IPCA projetado"
            sufixo="% a.a."
            valor={efetivas.ipcaProjetado}
            min={-10}
            max={100}
            onChange={(ipcaProjetado) => editarProjecao({ ipcaProjetado })}
            ajuda="Inflação média esperada no seu horizonte, segundo o Boletim Focus. Afeta só as ofertas híbridas (IPCA +)."
          />
        </div>
        {mostrarReinvestimento ? (
          <CampoSelect
            rotulo="Reinvestir pagamentos do Tesouro"
            valor={premissas.reinvestimento}
            opcoes={OPCOES_REINVESTIMENTO}
            onChange={(reinvestimento) => onChange({ reinvestimento })}
            ajuda="Destino dos juros semestrais e das parcelas do Renda+ e do Educa+ recebidos antes do resgate, já sem IR. Na taxa do título é a convenção de mercado; sem reinvestir mostra só o que o título paga."
          />
        ) : null}
        {!premissas.projecaoAutomatica ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => onChange({ projecaoAutomatica: true })}
          >
            Voltar à projeção do Focus
          </Button>
        ) : null}
        <p aria-live="polite" className="text-xs text-muted-foreground">
          {textoStatus(status, premissas)}
        </p>
      </CardContent>
    </Card>
  );
}

"use client";

import { useState } from "react";
import {
  OPCOES_FLUXO_TESOURO,
  OPCOES_INDEXADOR,
  OPCOES_INDEXADOR_TESOURO,
  OPCOES_LIQUIDEZ,
  OPCOES_RATING,
  OPCOES_TIPO,
} from "@/config/rotulos";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { indexadorDoTipo } from "@/lib/estado";
import { adicionarMeses } from "@/lib/fixed-income/calendario";
import { fluxoEfetivo } from "@/lib/fixed-income/fluxos";
import { dataDeVencimento } from "@/lib/fixed-income/simulacao";
import type { FluxoTesouro, Indexador, Oferta } from "@/lib/fixed-income/types";
import { validarOferta } from "@/lib/fixed-income/validacao";
import { CampoData, CampoNumero, CampoSelect, CampoTexto } from "./campos";

const SUFIXO_TAXA: Record<Indexador, string> = {
  pos: "% do CDI",
  pre: "% a.a.",
  ipca: "% a.a.",
  selic: "% a.a.",
};
const ROTULO_TAXA: Record<Indexador, string> = {
  pos: "Taxa contratada",
  pre: "Taxa contratada",
  ipca: "Taxa acima do IPCA",
  selic: "Taxa acima da Selic",
};

/** Mantém a forma de pagamento só se ela existir no tipo e indexador. */
function comFluxo(oferta: Pick<Oferta, "tipo" | "indexador" | "fluxo">): FluxoTesouro | undefined {
  const fluxo = fluxoEfetivo(oferta);
  return fluxo === "unico" ? undefined : fluxo;
}

const OPCOES_PRAZO = [
  { value: "meses" as const, label: "Em meses" },
  { value: "data" as const, label: "Data de vencimento" },
];

function Formulario({
  inicial,
  dataBase,
  onSalvar,
  onCancelar,
}: {
  inicial: Oferta;
  dataBase: string;
  onSalvar: (oferta: Oferta) => void;
  onCancelar: () => void;
}) {
  const [oferta, setOferta] = useState(inicial);
  const atualizar = (parcial: Partial<Oferta>) => setOferta((atual) => ({ ...atual, ...parcial }));
  const problemas = validarOferta(oferta, dataBase);
  const faltaIdentificacao = !oferta.nome.trim() || !oferta.instituicao.trim();
  const tesouro = oferta.tipo === "Tesouro";

  return (
    <form
      className="grid gap-4"
      onSubmit={(evento) => {
        evento.preventDefault();
        if (!faltaIdentificacao) onSalvar(oferta);
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <CampoTexto
          rotulo="Nome ou apelido"
          valor={oferta.nome}
          placeholder="CDB 110% 2 anos"
          onChange={(nome) => atualizar({ nome })}
        />
        <CampoTexto
          rotulo="Instituição emissora"
          valor={oferta.instituicao}
          placeholder={tesouro ? "Tesouro Nacional" : "Banco X"}
          onChange={(instituicao) => atualizar({ instituicao })}
        />
        <CampoSelect
          rotulo="Tipo"
          valor={oferta.tipo}
          opcoes={OPCOES_TIPO}
          onChange={(tipo) =>
            // Tesouro Direto: emissor, liquidez diária e indexadores próprios.
            atualizar({
              tipo,
              indexador: indexadorDoTipo(tipo, oferta.indexador),
              fluxo: comFluxo({ ...oferta, tipo, indexador: indexadorDoTipo(tipo, oferta.indexador) }),
              ...(tipo === "Tesouro"
                ? { instituicao: "Tesouro Nacional", liquidez: "diaria", carenciaMeses: 0 }
                : {}),
            })
          }
        />
        <CampoSelect
          rotulo="Indexador"
          valor={oferta.indexador}
          opcoes={tesouro ? OPCOES_INDEXADOR_TESOURO : OPCOES_INDEXADOR}
          onChange={(indexador) =>
            // Uma forma de pagamento que não existe no novo indexador volta a ser pagamento único.
            atualizar({ indexador, fluxo: comFluxo({ ...oferta, indexador }) })
          }
        />
        {tesouro && (oferta.indexador === "pre" || oferta.indexador === "ipca") ? (
          <CampoSelect
            rotulo="Pagamentos"
            valor={fluxoEfetivo(oferta)}
            opcoes={OPCOES_FLUXO_TESOURO[oferta.indexador]}
            onChange={(fluxo) => atualizar({ fluxo: fluxo === "unico" ? undefined : fluxo })}
            ajuda={
              oferta.fluxo === "renda" || oferta.fluxo === "educa"
                ? "O vencimento é a data da última parcela."
                : undefined
            }
          />
        ) : null}
        <CampoNumero
          rotulo={ROTULO_TAXA[oferta.indexador]}
          sufixo={SUFIXO_TAXA[oferta.indexador]}
          valor={oferta.taxa}
          min={0}
          max={1000}
          onChange={(taxa) => atualizar({ taxa })}
          ajuda={
            tesouro
              ? "Taxa de compra do título no dia. Ela muda diariamente no Tesouro Direto."
              : undefined
          }
        />
        <CampoNumero
          rotulo="Aplicação mínima"
          prefixo="R$"
          valor={oferta.aplicacaoMinima}
          min={0}
          onChange={(aplicacaoMinima) => atualizar({ aplicacaoMinima })}
        />
        <CampoSelect
          rotulo="Prazo até o vencimento"
          valor={oferta.prazo.tipo}
          opcoes={OPCOES_PRAZO}
          onChange={(tipo) =>
            atualizar({
              prazo:
                tipo === "data"
                  ? { tipo, data: dataDeVencimento(oferta, dataBase) }
                  : { tipo, meses: 24 },
            })
          }
        />
        {oferta.prazo.tipo === "meses" ? (
          <CampoNumero
            rotulo="Meses até o vencimento"
            sufixo="meses"
            casas={0}
            valor={oferta.prazo.meses}
            min={1}
            max={600}
            onChange={(meses) => atualizar({ prazo: { tipo: "meses", meses: Math.round(meses) } })}
          />
        ) : (
          <CampoData
            rotulo="Vencimento"
            valor={oferta.prazo.data || adicionarMeses(dataBase, 12)}
            onChange={(data) => atualizar({ prazo: { tipo: "data", data } })}
          />
        )}
        {/* O Tesouro recompra todo dia útil: não há carência nem resgate só no vencimento. */}
        {tesouro ? null : (
          <CampoSelect
            rotulo="Liquidez"
            valor={oferta.liquidez}
            opcoes={OPCOES_LIQUIDEZ}
            onChange={(liquidez) => atualizar({ liquidez })}
          />
        )}
        {!tesouro && oferta.liquidez === "carencia" ? (
          <CampoNumero
            rotulo="Carência"
            sufixo="meses"
            casas={0}
            valor={oferta.carenciaMeses}
            min={0}
            max={600}
            onChange={(carenciaMeses) => atualizar({ carenciaMeses: Math.round(carenciaMeses) })}
            ajuda="Período em que não é possível resgatar. Depois dele, a oferta é tratada como resgatável."
          />
        ) : null}
        {tesouro ? null : (
          <CampoSelect
            rotulo="Rating do emissor"
            valor={oferta.rating}
            opcoes={OPCOES_RATING}
            onChange={(rating) => atualizar({ rating })}
            ajuda="Opcional. Nota de uma agência de risco para o emissor."
          />
        )}
      </div>

      {problemas.length > 0 ? (
        <ul className="grid gap-1 text-xs text-[var(--aviso)]">
          {problemas.map((problema) => (
            <li key={problema}>{problema}</li>
          ))}
        </ul>
      ) : null}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancelar}>
          Cancelar
        </Button>
        <Button type="submit" disabled={faltaIdentificacao}>
          Salvar oferta
        </Button>
      </DialogFooter>
    </form>
  );
}

export function DialogoOferta({
  oferta,
  dataBase,
  onSalvar,
  onFechar,
}: {
  /** Oferta em edição; null mantém o diálogo fechado. */
  oferta: Oferta | null;
  dataBase: string;
  onSalvar: (oferta: Oferta) => void;
  onFechar: () => void;
}) {
  return (
    <Dialog open={oferta !== null} onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{oferta?.nome ? "Editar oferta" : "Nova oferta"}</DialogTitle>
          <DialogDescription>
            Informe os dados da oferta como aparecem na corretora ou no banco.
          </DialogDescription>
        </DialogHeader>
        {oferta ? (
          <Formulario
            key={oferta.id}
            inicial={oferta}
            dataBase={dataBase}
            onSalvar={onSalvar}
            onCancelar={onFechar}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

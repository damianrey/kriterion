"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import QRCode from "qrcode";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { codigoPix, dadosPixConfigurados } from "@/lib/pix";

function BotaoCopiar({ rotulo, texto }: { rotulo: string; texto: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={async () => {
        await navigator.clipboard.writeText(texto);
        setCopiado(true);
        setTimeout(() => setCopiado(false), 2000);
      }}
    >
      {copiado ? <Check /> : <Copy />} {copiado ? "Copiado" : rotulo}
    </Button>
  );
}

/** Link discreto no rodapé. Sem chave Pix configurada, não aparece. */
export function Apoio() {
  const [aberto, setAberto] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const dados = dadosPixConfigurados();
  const codigo = dados ? codigoPix(dados) : null;

  useEffect(() => {
    if (!aberto || !codigo) return;
    // Preto no branco em qualquer tema: é o que os apps de banco leem melhor.
    QRCode.toDataURL(codigo, { margin: 2, width: 512, color: { dark: "#000000", light: "#ffffff" } })
      .then(setQr)
      .catch(() => setQr(null));
  }, [aberto, codigo]);

  if (!dados || !codigo) return null;

  return (
    <>
      {" "}
      <span aria-hidden className="sm:hidden">
        ·{" "}
      </span>
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="font-medium text-foreground underline underline-offset-2 hover:no-underline"
      >
        Apoie o projeto
      </button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Apoie o kriterion</DialogTitle>
            <DialogDescription>
              O kriterion é gratuito e sem anúncios. Se ele foi útil, você pode apoiar com
              qualquer valor por Pix.
            </DialogDescription>
          </DialogHeader>
          <div className="grid justify-items-center gap-3">
            {qr ? (
              // eslint-disable-next-line @next/next/no-img-element -- imagem gerada no navegador
              <img
                src={qr}
                alt="QR code do Pix para apoiar o kriterion"
                width={208}
                height={208}
                className="rounded-md"
              />
            ) : (
              <div className="size-52 animate-pulse rounded-md bg-muted" />
            )}
            <div className="flex flex-wrap justify-center gap-2">
              <BotaoCopiar rotulo="Copiar Pix copia e cola" texto={codigo} />
              <BotaoCopiar rotulo="Copiar chave" texto={dados.chave} />
            </div>
          </div>
          <div className="grid gap-1.5 text-xs text-muted-foreground">
            <p>
              No app do banco, confira o nome de quem recebe:{" "}
              <strong className="font-medium text-foreground">{dados.nome}</strong>.
            </p>
            <p>Doações não influenciam as notas nem a escolha dos dados.</p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

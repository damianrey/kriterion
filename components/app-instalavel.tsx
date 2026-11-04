"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, Share, WifiOff, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const CHAVE_AVISO_FECHADO = "kriterion:aviso-instalacao-fechado";

/** Só em produção: no desenvolvimento, o cache esconderia as mudanças do código. */
export function RegistroServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // Sem service worker, o site segue funcionando, só não abre sem internet.
    });
  }, []);
  return null;
}

function assinarConexao(avisar: () => void) {
  window.addEventListener("online", avisar);
  window.addEventListener("offline", avisar);
  return () => {
    window.removeEventListener("online", avisar);
    window.removeEventListener("offline", avisar);
  };
}

export function AvisoSemConexao() {
  const online = useSyncExternalStore(
    assinarConexao,
    () => navigator.onLine,
    () => true,
  );
  if (online) return null;
  return (
    <p
      role="status"
      className="flex items-center gap-2 rounded-lg border border-[var(--aviso)] px-3 py-2 text-sm text-[var(--aviso)]"
    >
      <WifiOff className="size-4 shrink-0" aria-hidden />
      Sem conexão: mostrando os últimos dados salvos neste aparelho.
    </p>
  );
}

/** Evento do Chrome e do Edge que permite mostrar o botão de instalar. */
interface EventoInstalacao extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function instalado(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** No iPhone não há botão de instalar: o Safari exige o menu Compartilhar. */
function ehIphoneNoSafari(): boolean {
  const agente = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(agente) || (agente.includes("Mac") && navigator.maxTouchPoints > 1);
  return ios && /Safari/.test(agente) && !/CriOS|FxiOS|EdgiOS/.test(agente);
}

function lerFechado(): boolean {
  try {
    return window.localStorage.getItem(CHAVE_AVISO_FECHADO) === "1";
  } catch {
    return false;
  }
}

export function AvisoInstalacao() {
  const [evento, setEvento] = useState<EventoInstalacao | null>(null);
  const [visivel, setVisivel] = useState<"iphone" | "botao" | null>(null);

  useEffect(() => {
    if (instalado() || lerFechado()) return;
    const tarefa = setTimeout(() => {
      if (ehIphoneNoSafari()) setVisivel("iphone");
    }, 0);
    const aoPoderInstalar = (e: Event) => {
      e.preventDefault();
      setEvento(e as EventoInstalacao);
      setVisivel("botao");
    };
    window.addEventListener("beforeinstallprompt", aoPoderInstalar);
    return () => {
      clearTimeout(tarefa);
      window.removeEventListener("beforeinstallprompt", aoPoderInstalar);
    };
  }, []);

  if (!visivel) return null;

  const fechar = () => {
    setVisivel(null);
    try {
      window.localStorage.setItem(CHAVE_AVISO_FECHADO, "1");
    } catch {
      // Sem armazenamento, o aviso volta na próxima visita.
    }
  };

  return (
    <div className="flex items-start gap-3 rounded-lg border bg-card px-3 py-2 text-sm">
      {visivel === "iphone" ? (
        <p className="flex-1">
          Use o kriterion como app: no Safari, toque em{" "}
          <Share className="inline size-4 align-text-bottom" aria-label="Compartilhar" /> e depois em{" "}
          <strong className="font-medium">Adicionar à Tela de Início</strong>.
        </p>
      ) : (
        <div className="flex flex-1 flex-wrap items-center gap-x-3 gap-y-2">
          <p>Instale o kriterion para abrir como app, inclusive sem internet.</p>
          <Button
            size="sm"
            onClick={async () => {
              if (!evento) return;
              await evento.prompt();
              const { outcome } = await evento.userChoice;
              if (outcome === "accepted") setVisivel(null);
            }}
          >
            <Download /> Instalar
          </Button>
        </div>
      )}
      <Button
        variant="ghost"
        size="icon-xs"
        className="alvo-toque"
        aria-label="Fechar aviso de instalação"
        onClick={fechar}
      >
        <X />
      </Button>
    </div>
  );
}

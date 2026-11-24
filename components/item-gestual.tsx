"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Trash2 } from "lucide-react";
import {
  comResistencia,
  decidirGesto,
  DESLIZE_REVELA_PX,
  posicaoDeDestino,
  resultadoDoDeslize,
  TEMPO_SEGURAR_MS,
  velocidadeX,
  type Gesto,
  type Ponto,
} from "@/lib/gestos";
import { cn } from "@/lib/utils";
import { vibrar } from "@/lib/vibrar";
import { MenuAcoes, type AcaoDoItem } from "./menu-acoes";

/** Largura do botão "Remover" que fica à mostra num deslize parcial. */
const LARGURA_REVELADA = 88;

export interface AcaoDeslizeDireita {
  rotulo: string;
  icone: ReactNode;
  /** Cor de fundo revelada, como `var(--aviso)`. */
  cor: string;
  executar: () => void;
}

export interface Reordenacao {
  /** Itens do mesmo grupo trocam de lugar entre si. */
  grupo: string;
  indice: number;
  onSoltar: (de: number, para: number) => void;
}

const reduzirMovimento = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Item de lista com gestos de app: deslizar para a esquerda remove (com o botão à mostra num
 * deslize parcial), deslizar para a direita faz a ação secundária, segurar abre o menu e segurar
 * e arrastar muda a ordem. Os botões de dentro continuam funcionando para mouse, teclado e
 * leitores de tela; com o mouse, o botão direito abre o mesmo menu.
 *
 * Usa eventos de toque, e não de ponteiro: só eles deixam cancelar a rolagem da página depois de
 * o gesto começar, o que o arraste para reordenar precisa.
 */
export function ItemGestual({
  children,
  titulo,
  onRemover,
  rotuloRemover = "Remover",
  acaoDireita,
  acoes,
  reordenar,
  className,
}: {
  children: ReactNode;
  /** Nome do item, no título do menu. */
  titulo: string;
  onRemover: () => void;
  rotuloRemover?: string;
  acaoDireita?: AcaoDeslizeDireita;
  /** Ações do menu, além de remover. */
  acoes: readonly AcaoDoItem[];
  reordenar?: Reordenacao;
  className?: string;
}) {
  const raiz = useRef<HTMLDivElement>(null);
  const conteudo = useRef<HTMLDivElement>(null);
  const [menuAberto, setMenuAberto] = useState(false);
  const [revelado, setRevelado] = useState(false);
  const [direcao, setDirecao] = useState<"esquerda" | "direita" | null>(null);
  // As funções mais recentes, lidas pelos ouvintes nativos sem recriá-los a cada renderização.
  const atuais = useRef({ onRemover, acaoDireita, reordenar, revelado });
  useEffect(() => {
    atuais.current = { onRemover, acaoDireita, reordenar, revelado };
  });

  useEffect(() => {
    const elemento = raiz.current;
    const caixa = conteudo.current;
    if (!elemento || !caixa) return;

    let inicio: Ponto | null = null;
    let ultimo: Ponto | null = null;
    let anterior: Ponto | null = null;
    let gesto: Gesto = "nenhum";
    let levantado = false;
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    let base = 0;
    let caixasIrmaos: { el: HTMLElement; topo: number; altura: number }[] = [];
    let destino = -1;
    /** Depois de um gesto, o clique que o navegador dispara ao soltar não deve acionar botões. */
    let engolirClique = false;

    const mover = (x: number, animar: boolean) => {
      caixa.style.transition = animar && !reduzirMovimento() ? "transform 260ms var(--ease-ios)" : "none";
      caixa.style.transform = x === 0 ? "" : `translateX(${x}px)`;
    };

    const soltarLevantado = () => {
      levantado = false;
      elemento.removeAttribute("data-levantado");
    };

    const limparIrmaos = () => {
      for (const { el } of caixasIrmaos) {
        el.style.transition = "";
        el.style.transform = "";
      }
      caixasIrmaos = [];
    };

    const aoTocar = (evento: TouchEvent) => {
      if (evento.touches.length !== 1) return;
      const toque = evento.touches[0];
      inicio = ultimo = anterior = { x: toque.clientX, y: toque.clientY, t: evento.timeStamp };
      gesto = "nenhum";
      base = atuais.current.revelado ? -LARGURA_REVELADA : 0;
      engolirClique = false;
      clearTimeout(temporizador);
      temporizador = setTimeout(() => {
        if (gesto !== "nenhum" || !inicio) return;
        levantado = true;
        elemento.setAttribute("data-levantado", "");
        vibrar("armar");
      }, TEMPO_SEGURAR_MS);
    };

    const aoMover = (evento: TouchEvent) => {
      if (!inicio || evento.touches.length !== 1) return;
      const toque = evento.touches[0];
      anterior = ultimo;
      ultimo = { x: toque.clientX, y: toque.clientY, t: evento.timeStamp };
      if (gesto === "nenhum") {
        gesto = decidirGesto(inicio, ultimo, levantado);
        if (gesto === "nenhum") return;
        clearTimeout(temporizador);
        if (gesto === "rolagem") {
          inicio = null;
          return;
        }
        if (gesto === "arraste") {
          const { reordenar: ordem } = atuais.current;
          const lista = elemento.parentElement?.parentElement;
          if (!ordem || !lista) {
            // Sem reordenação, o item levantado só serve para abrir o menu ao soltar.
            gesto = "nenhum";
            inicio = null;
            soltarLevantado();
            return;
          }
          caixasIrmaos = [
            ...lista.querySelectorAll<HTMLElement>(`[data-item-gestual="${CSS.escape(ordem.grupo)}"]`),
          ].map((el) => {
            const { top, height } = el.getBoundingClientRect();
            return { el, topo: top, altura: height };
          });
          destino = ordem.indice;
          // Em grade ou em linha (dois itens na mesma altura), arrastar na vertical não faz
          // sentido: o item levantado só abre o menu ao soltar.
          const lado = caixasIrmaos.some((c, i) => caixasIrmaos.some((d, j) => i !== j && Math.abs(c.topo - d.topo) < 4));
          if (lado) {
            caixasIrmaos = [];
            gesto = "nenhum";
            inicio = null;
            soltarLevantado();
            setMenuAberto(true);
            return;
          }
        }
      }
      // Daqui em diante o gesto é do item: a página não rola nem troca de aba.
      if (evento.cancelable) evento.preventDefault();
      engolirClique = true;
      const dx = ultimo.x - inicio.x;
      const dy = ultimo.y - inicio.y;

      if (gesto === "deslize") {
        const semDireita = !atuais.current.acaoDireita;
        const x = comResistencia(semDireita ? Math.min(0, base + dx) : base + dx, elemento.clientWidth * 0.6);
        setDirecao(x < 0 ? "esquerda" : x > 0 ? "direita" : null);
        mover(x, false);
        return;
      }

      if (gesto === "arraste") {
        const { reordenar: ordem } = atuais.current;
        if (!ordem) return;
        elemento.style.transition = "none";
        elemento.style.transform = `translateY(${dy}px) scale(1.02)`;
        const novo = posicaoDeDestino(caixasIrmaos, ordem.indice, dy);
        if (novo !== destino) {
          destino = novo;
          vibrar("leve");
          // Os vizinhos entre a origem e o destino abrem espaço.
          const altura = caixasIrmaos[ordem.indice]?.altura ?? 0;
          const espaco = altura + 8;
          caixasIrmaos.forEach(({ el }, i) => {
            if (el === elemento) return;
            const desloca =
              i > ordem.indice && i <= destino ? -espaco : i < ordem.indice && i >= destino ? espaco : 0;
            el.style.transition = "transform 200ms var(--ease-ios)";
            el.style.transform = desloca ? `translateY(${desloca}px)` : "";
          });
        }
      }
    };

    const aoSoltar = (evento: TouchEvent) => {
      clearTimeout(temporizador);
      const estavaLevantado = levantado;
      if (gesto === "nenhum" && estavaLevantado) {
        // Segurou e soltou parado: abre o menu, como no iOS.
        evento.preventDefault();
        engolirClique = true;
        soltarLevantado();
        setMenuAberto(true);
      } else if (gesto === "deslize" && inicio && ultimo) {
        const dx = base + (ultimo.x - inicio.x);
        const velocidade = anterior ? velocidadeX(anterior, ultimo) : 0;
        const resultado = resultadoDoDeslize(dx, elemento.clientWidth, velocidade);
        const { acaoDireita: direita, onRemover: remover } = atuais.current;
        if (dx < 0 && resultado === "executa") {
          mover(-elemento.clientWidth, true);
          setTimeout(remover, reduzirMovimento() ? 0 : 200);
        } else if (dx < 0 && resultado === "revela") {
          setRevelado(true);
          mover(-LARGURA_REVELADA, true);
        } else if (dx > 0 && direita && dx >= DESLIZE_REVELA_PX) {
          direita.executar();
          vibrar("confirmar");
          setRevelado(false);
          mover(0, true);
        } else {
          setRevelado(false);
          mover(0, true);
        }
      } else if (gesto === "arraste") {
        const { reordenar: ordem } = atuais.current;
        elemento.style.transition = "";
        elemento.style.transform = "";
        limparIrmaos();
        if (ordem && destino !== ordem.indice && destino >= 0) ordem.onSoltar(ordem.indice, destino);
      }
      soltarLevantado();
      inicio = null;
      gesto = "nenhum";
    };

    const aoCancelar = () => {
      clearTimeout(temporizador);
      soltarLevantado();
      elemento.style.transform = "";
      limparIrmaos();
      if (gesto === "deslize") mover(atuais.current.revelado ? -LARGURA_REVELADA : 0, true);
      inicio = null;
      gesto = "nenhum";
    };

    const aoClicar = (evento: MouseEvent) => {
      if (!engolirClique) return;
      engolirClique = false;
      evento.stopPropagation();
      evento.preventDefault();
    };

    // O menu de contexto do navegador (copiar, compartilhar) atrapalharia o segurar.
    const aoMenuDoNavegador = (evento: Event) => {
      if (inicio || levantado) evento.preventDefault();
    };

    elemento.addEventListener("touchstart", aoTocar, { passive: true });
    elemento.addEventListener("touchmove", aoMover, { passive: false });
    elemento.addEventListener("touchend", aoSoltar);
    elemento.addEventListener("touchcancel", aoCancelar);
    elemento.addEventListener("click", aoClicar, true);
    elemento.addEventListener("contextmenu", aoMenuDoNavegador);
    return () => {
      clearTimeout(temporizador);
      elemento.removeEventListener("touchstart", aoTocar);
      elemento.removeEventListener("touchmove", aoMover);
      elemento.removeEventListener("touchend", aoSoltar);
      elemento.removeEventListener("touchcancel", aoCancelar);
      elemento.removeEventListener("click", aoClicar, true);
      elemento.removeEventListener("contextmenu", aoMenuDoNavegador);
    };
  }, []);

  // Com o botão à mostra, tocar em qualquer outro lugar fecha, como no Mail.
  useEffect(() => {
    if (!revelado) return;
    const fechar = (evento: PointerEvent) => {
      if (raiz.current?.contains(evento.target as Node)) return;
      setRevelado(false);
      const caixa = conteudo.current;
      if (caixa) {
        caixa.style.transition = "transform 260ms var(--ease-ios)";
        caixa.style.transform = "";
      }
    };
    document.addEventListener("pointerdown", fechar);
    return () => document.removeEventListener("pointerdown", fechar);
  }, [revelado]);

  const todasAsAcoes: AcaoDoItem[] = [
    ...acoes,
    { rotulo: rotuloRemover, icone: <Trash2 />, onSelecionar: onRemover, destrutiva: true },
  ];

  return (
    <div
      ref={raiz}
      data-item-gestual={reordenar?.grupo ?? ""}
      data-sem-deslize
      className={cn(
        "relative touch-pan-y overflow-hidden rounded-lg select-none [-webkit-touch-callout:none]",
        "transition-[transform,box-shadow] duration-200 ease-ios data-levantado:z-10 data-levantado:scale-[1.02] data-levantado:shadow-lg",
        className,
      )}
      onContextMenu={(evento) => {
        // Com o mouse, o botão direito abre o menu do item no lugar do menu do navegador.
        if ((evento.nativeEvent as PointerEvent).pointerType === "touch") return;
        evento.preventDefault();
        setMenuAberto(true);
      }}
      onKeyDown={(evento) => {
        if (evento.key === "ContextMenu" || (evento.shiftKey && evento.key === "F10")) {
          evento.preventDefault();
          setMenuAberto(true);
        }
      }}
    >
      {/* Fundos revelados pelo deslize: só um aparece por vez, conforme a direção. */}
      <div
        aria-hidden={!revelado}
        className={cn(
          "absolute inset-y-0 right-0 flex w-full items-center justify-end bg-[var(--negativo)] text-white",
          direcao !== "esquerda" && !revelado && "invisible",
        )}
      >
        <button
          type="button"
          tabIndex={revelado ? 0 : -1}
          onClick={onRemover}
          className="flex h-full items-center gap-1.5 px-4 text-sm font-semibold"
          style={{ width: LARGURA_REVELADA }}
        >
          <Trash2 className="size-4" aria-hidden />
          {rotuloRemover}
        </button>
      </div>
      {acaoDireita ? (
        <div
          aria-hidden
          className={cn(
            "absolute inset-y-0 left-0 flex w-full items-center gap-1.5 px-4 text-sm font-semibold text-white",
            direcao !== "direita" && "invisible",
          )}
          style={{ backgroundColor: acaoDireita.cor }}
        >
          {acaoDireita.icone}
          {acaoDireita.rotulo}
        </div>
      ) : null}
      <div ref={conteudo} className="relative bg-card">
        {children}
      </div>
      <MenuAcoes
        aberto={menuAberto}
        titulo={titulo}
        acoes={todasAsAcoes}
        onFechar={() => setMenuAberto(false)}
      />
    </div>
  );
}

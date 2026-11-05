"use client"

import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { cn } from "@/lib/utils"

import { Button } from "@/components/ui/button"
import { XIcon } from "lucide-react"

function Dialog({ ...props }: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 isolate z-50 bg-black/10 duration-100 sm:supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className
      )}
      {...props}
    />
  )
}

/** Arraste para baixo, em pixels, que fecha a folha no celular. */
const ARRASTE_PARA_FECHAR = 90

/**
 * Alça da folha no celular: a janela acompanha o dedo e fecha se for puxada o bastante.
 * Fica fora do conteúdo rolável para não brigar com a rolagem.
 */
function AlcaDaFolha({ onFechar }: { onFechar: () => void }) {
  const inicio = React.useRef<number | null>(null)
  const folha = (alvo: Element) => alvo.closest<HTMLElement>("[data-slot=dialog-content]")

  return (
    <div
      aria-hidden
      className="absolute inset-x-12 top-0 z-10 grid h-6 touch-none place-items-center sm:hidden"
      onPointerDown={(evento) => {
        inicio.current = evento.clientY
        evento.currentTarget.setPointerCapture(evento.pointerId)
        const alvo = folha(evento.currentTarget)
        if (alvo) alvo.style.transition = "none"
      }}
      onPointerMove={(evento) => {
        if (inicio.current === null) return
        const alvo = folha(evento.currentTarget)
        const distancia = Math.max(0, evento.clientY - inicio.current)
        if (alvo) alvo.style.transform = `translateY(${distancia}px)`
      }}
      onPointerUp={(evento) => {
        const distancia = inicio.current === null ? 0 : evento.clientY - inicio.current
        inicio.current = null
        const alvo = folha(evento.currentTarget)
        if (!alvo) return
        if (distancia >= ARRASTE_PARA_FECHAR) {
          alvo.style.transition = ""
          onFechar()
          return
        }
        // Volta para o lugar com a mesma curva da entrada.
        alvo.style.transition = "transform 300ms var(--ease-ios)"
        alvo.style.transform = ""
      }}
      onPointerCancel={(evento) => {
        inicio.current = null
        const alvo = folha(evento.currentTarget)
        if (alvo) alvo.style.transform = ""
      }}
    >
      <span className="h-1.5 w-10 rounded-full bg-foreground/25" />
    </div>
  )
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean
}) {
  const fechar = React.useRef<HTMLButtonElement>(null)
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          "fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl bg-popover p-4 text-sm text-popover-foreground ring-1 ring-foreground/10 duration-100 outline-none sm:max-w-sm data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
          // No celular, folha presa à base da tela; a animação de entrada e saída está no globals.css.
          "max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:pt-6 max-sm:pb-[calc(1rem+env(safe-area-inset-bottom))]",
          className
        )}
        {...props}
      >
        {showCloseButton && <AlcaDaFolha onFechar={() => fechar.current?.click()} />}
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            ref={fechar}
            data-slot="dialog-close"
            render={
              <Button
                variant="ghost"
                className="absolute top-2 right-2"
                size="icon-sm"
              />
            }
          >
            <XIcon
            />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "-mx-4 -mb-4 flex flex-col-reverse gap-2 rounded-b-xl border-t bg-muted/50 p-4 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close render={<Button variant="outline" />}>
          Close
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        "font-heading text-base leading-none font-medium",
        className
      )}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-sm text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}

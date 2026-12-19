"use client"

import { createContext, useContext, useRef, useId, useState } from "react"
import { IconX as XIcon } from "@tabler/icons-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const CloseContext = createContext<(() => void) | null>(null)

/** Closes the surrounding <Modal>, or null outside one (lets forms dismiss their popup after a successful save). */
export const useModalClose = () => useContext(CloseContext)

/** Scrolls but never shows a scrollbar. */
const hideScrollbar = "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden"

/** The popup itself (native <dialog>): backdrop, close button and Escape come from the browser. */
function Dialog({
  dialogRef,
  title,
  className,
  children,
}: {
  dialogRef: React.RefObject<HTMLDialogElement | null>
  title: React.ReactNode
  className?: string
  children: React.ReactNode
}) {
  const titleId = useId()
  const [revision, setRevision] = useState(0)
  const close = () => dialogRef.current?.close()
  return (
    <dialog
      ref={dialogRef}
      onClose={() => setRevision(value => value + 1)}
      aria-labelledby={titleId}
      // A click on the backdrop lands on the <dialog> itself, never on its padded content wrapper.
      onClick={(e) => {
        e.stopPropagation()
        if (e.target === e.currentTarget) close()
      }}
      className={cn(
        "m-auto max-h-[85vh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-2xl bg-background p-0 text-left text-foreground shadow-lg ring-1 ring-foreground/10 backdrop:bg-black/50 [&_*]:[scrollbar-width:none] [&_*::-webkit-scrollbar]:hidden",
        hideScrollbar,
        className
      )}
    >
      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-2">
          <h2 id={titleId} className="text-base font-medium">{title}</h2>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Close" onClick={close}>
            <XIcon />
          </Button>
        </div>
        <CloseContext.Provider key={revision} value={close}>{children}</CloseContext.Provider>
      </div>
    </dialog>
  )
}

/** A button that opens a popup. */
export function Modal({
  title,
  trigger,
  triggerVariant = "outline",
  triggerSize = "sm",
  triggerClassName,
  triggerLabel,
  className,
  children,
}: {
  title: string
  trigger: React.ReactNode
  triggerVariant?: "default" | "outline" | "secondary" | "ghost" | "link"
  triggerSize?: "default" | "xs" | "sm" | "icon-xs" | "icon-sm"
  triggerClassName?: string
  /** Accessible name when the trigger is only an icon. */
  triggerLabel?: string
  className?: string
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  return (
    <>
      <Button
        type="button"
        variant={triggerVariant}
        size={triggerSize}
        className={triggerClassName}
        aria-label={triggerLabel}
        title={triggerLabel}
        onClick={() => ref.current?.showModal()}
      >
        {trigger}
      </Button>
      <Dialog dialogRef={ref} title={title} className={className}>
        {children}
      </Dialog>
    </>
  )
}

/** A table row that opens a popup when clicked (or Enter/Space when focused). */
export function RowModal({
  title,
  cells,
  className,
  dialogClassName,
  children,
}: {
  title: React.ReactNode
  cells: React.ReactNode
  className?: string
  dialogClassName?: string
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const open = () => ref.current?.showModal()
  return (
    <tr
      aria-haspopup="dialog"
      tabIndex={0}
      onClick={open}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault()
          open()
        }
      }}
      className={cn("cursor-pointer transition-colors outline-none hover:bg-muted/50 focus-visible:bg-muted/50", className)}
    >
      {cells}
      <td className="!p-0">
        <Dialog dialogRef={ref} title={title} className={dialogClassName}>
          {children}
        </Dialog>
      </td>
    </tr>
  )
}

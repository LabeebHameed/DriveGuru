"use client"

import { useModalClose } from "@/features/admin/ui/modal"

/** A plain server-action form inside a <Modal>: the popup closes on submit, the action redirects back with its message. */
export function ModalForm({ action, className, children }: { action: (formData: FormData) => void | Promise<void>; className?: string; children: React.ReactNode }) {
  const close = useModalClose()
  return (
    <form action={action} onSubmit={() => close?.()} className={className}>
      {children}
    </form>
  )
}

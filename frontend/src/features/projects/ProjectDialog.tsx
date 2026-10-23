import { useEffect, useId, useRef, type ReactNode } from 'react'

export function ProjectDialog({ title, children, onCancel, busy = false, focusReturn }: { title: string; children: ReactNode; onCancel: () => void; busy?: boolean; focusReturn?: () => HTMLElement | null }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useEffect(() => {
    const element = dialog.current!
    const previousFocus = document.activeElement as HTMLElement | null
    element.showModal()
    element.querySelector<HTMLElement>('[data-dialog-cancel]')?.focus()
    return () => {
      element.close()
      const target = focusReturn?.() ?? previousFocus
      if (target?.isConnected) target.focus()
    }
  }, [focusReturn])
  return <dialog ref={dialog} className="project-dialog" aria-labelledby={heading} onCancel={event => { event.preventDefault(); if (!busy) onCancel() }}>
    <h2 id={heading}>{title}</h2>{children}
  </dialog>
}

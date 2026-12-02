'use client'
import { useEffect, useRef } from 'react'
export function Dialog({
  label,
  close,
  children,
  className = '',
}: {
  label: string
  close: () => void
  children: React.ReactNode
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null),
    cb = useRef(close)
  cb.current = close
  useEffect(() => {
    const d = ref.current,
      prior = document.activeElement
    d?.showModal()
    return () => {
      d?.close()
      if (prior instanceof HTMLElement) prior.focus()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={className}
      onCancel={(e) => {
        e.preventDefault()
        cb.current()
      }}
      onClick={(e) => {
        if (e.target === ref.current) cb.current()
      }}
    >
      {children}
    </dialog>
  )
}

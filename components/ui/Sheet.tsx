'use client'

import { useEffect, useRef } from 'react'

/**
 * A dialog that rises from the bottom on a phone and sits in the middle on a
 * larger screen. The browser's own `<dialog>` keeps the focus inside, closes on
 * Escape and gives the focus back.
 */
export function Sheet({
  label,
  onClose,
  children,
}: {
  label: string
  onClose: () => void
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => event.target === ref.current && onClose()}
      className="sheet m-0 mt-auto w-full max-w-none rounded-t-card bg-page p-0 text-body backdrop:bg-plum/70 sm:m-auto sm:max-w-md sm:rounded-card"
    >
      <div className="relative max-h-[85svh] overflow-y-auto p-5 pb-7">
        <button
          type="button"
          onClick={onClose}
          aria-label="بستن"
          className="absolute end-3 top-3 z-10 grid size-11 place-items-center rounded-full text-strong hover:bg-strong/8"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
        {children}
      </div>
    </dialog>
  )
}

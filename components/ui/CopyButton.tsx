'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/Button'

/** Copies `text`, and says so. */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle')

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setState('done')
      setTimeout(() => setState('idle'), 2500)
    } catch {
      setState('failed')
    }
  }

  return (
    <>
      <Button type="button" variant="secondary" onClick={() => void copy()} aria-label={label}>
        {state === 'done' ? 'کپی شد' : 'کپی'}
      </Button>
      <span role="status" className={state === 'failed' ? 'text-2xs text-danger' : 'sr-only'}>
        {state === 'done' && 'کپی شد'}
        {state === 'failed' && 'کپی نشد. انگشتت رو روش نگه دار و دستی کپی کن.'}
      </span>
    </>
  )
}

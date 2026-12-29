import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

/** Without this, `text-2xs` reads as a colour and is dropped beside a real one. */
const twMerge = extendTailwindMerge({
  extend: { theme: { text: ['2xs'], radius: ['tile', 'card'] } },
})

/** Merge conditional classes, with later Tailwind utilities winning. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}

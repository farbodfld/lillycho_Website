'use client'

import Link from 'next/link'
import { cn } from '@/lib/cn'

/**
 * The site's only button. Every variant carries hover, focus, active, disabled
 * and loading states — a control that only changes on hover is unusable on the
 * phones most of this audience arrives on.
 *
 * Touch targets are never below 44px.
 */

type Variant = 'primary' | 'secondary' | 'ghost' | 'quiet'
type Size = 'md' | 'lg'

const BASE =
  'relative inline-flex items-center justify-center gap-2 font-medium select-none ' +
  'transition-[background-color,color,border-color,transform,opacity] duration-200 ease-out ' +
  'active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 ' +
  'aria-disabled:pointer-events-none aria-disabled:opacity-45'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-violet text-cream hover:bg-[#6d3397] active:bg-[#4d2270]',
  secondary:
    'border border-lilac/45 text-blush hover:border-lilac hover:bg-lilac/10 active:bg-lilac/20',
  ghost: 'text-mauve hover:text-cream hover:bg-blush/10 active:bg-blush/15',
  quiet: 'text-lilac underline underline-offset-4 hover:text-cream decoration-lilac/40',
}

const SIZES: Record<Size, string> = {
  md: 'min-h-11 px-5 text-sm',
  lg: 'min-h-13 px-7 text-base',
}

interface CommonProps {
  variant?: Variant
  size?: Size
  loading?: boolean
  className?: string
  children: React.ReactNode
}

type ButtonProps = CommonProps &
  Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'>

type LinkProps = CommonProps &
  Omit<React.ComponentProps<typeof Link>, 'className' | 'children'>

function Spinner() {
  return (
    <span
      aria-hidden
      className="absolute inset-0 grid place-items-center"
    >
      <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
    </span>
  )
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  className,
  children,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(BASE, VARIANTS[variant], SIZES[size], variant !== 'quiet' && 'facet', className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <Spinner />}
      {/* A flex row of its own, so an icon stays beside the words. */}
      <span className={cn('inline-flex items-center justify-center gap-2', loading && 'invisible')}>
        {children}
      </span>
    </button>
  )
}

export function ButtonLink({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...props
}: LinkProps) {
  return (
    <Link
      className={cn(BASE, VARIANTS[variant], SIZES[size], variant !== 'quiet' && 'facet', className)}
      {...props}
    >
      {children}
    </Link>
  )
}

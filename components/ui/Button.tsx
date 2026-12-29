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

/** `buy` is the only gold one: it is for putting things in the cart and paying. */
type Variant = 'buy' | 'primary' | 'secondary' | 'ghost' | 'quiet'
type Size = 'md' | 'lg'

const BASE =
  'relative inline-flex items-center justify-center gap-2 rounded-full font-bold select-none ' +
  'transition-[background-color,color,border-color,transform,opacity] duration-200 ease-out ' +
  'active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 ' +
  'aria-disabled:pointer-events-none aria-disabled:opacity-45'

const VARIANTS: Record<Variant, string> = {
  buy: 'bg-gold text-plum hover:bg-gold-bright',
  primary: 'bg-violet text-white hover:bg-[#6d3397] active:bg-[#4d2270]',
  secondary: 'border-[1.5px] border-strong text-strong hover:bg-strong/8 active:bg-strong/15',
  ghost: 'text-body hover:bg-strong/8 hover:text-strong active:bg-strong/15',
  quiet: 'font-medium text-brand underline underline-offset-4 decoration-edge hover:text-strong',
}

const SIZES: Record<Size, string> = {
  md: 'min-h-11 px-5 text-sm',
  lg: 'min-h-13 px-8 text-base',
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
      className={cn(BASE, VARIANTS[variant], SIZES[size], className)}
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
      className={cn(BASE, VARIANTS[variant], SIZES[size], className)}
      {...props}
    >
      {children}
    </Link>
  )
}

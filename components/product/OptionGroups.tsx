'use client'

import type { OptionGroup, Variant } from '@/lib/catalog-types'
import { choose, isAvailable, type Choice } from '@/lib/options'

/** The kinds of chocolate, shown beside their names. */
const DOTS: Record<string, string> = { تلخ: '#2b1610', شیری: '#7a4a2b', سفید: '#f4e6cc', رنگی: '#9a54c6' }

/** Radio buttons drawn as chips. What cannot be had is crossed out and off. */
export function OptionGroups({
  groups,
  variants,
  choice,
  onChange,
  name,
}: {
  groups: OptionGroup[]
  variants: Variant[]
  choice: Choice
  onChange: (choice: Choice) => void
  /** Keeps two sets on one page apart. */
  name: string
}) {
  return groups.map((group) => (
    <fieldset key={group.label} className="mt-5">
      <legend className="text-sm font-bold text-strong">{group.label}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {group.values.map((value) => {
          const available = isAvailable(variants, groups, choice, group.label, value)
          return (
            <label
              key={value}
              className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-full border-[1.5px] border-line bg-surface px-4 text-sm font-semibold text-strong transition-colors hover:border-edge has-checked:border-violet has-checked:bg-violet has-checked:text-white has-disabled:cursor-not-allowed has-disabled:font-normal has-disabled:text-soft has-disabled:line-through has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-[var(--ring)]"
            >
              <input
                type="radio"
                className="sr-only"
                name={`${name}-${group.label}`}
                value={value}
                checked={choice[group.label] === value}
                disabled={!available}
                onChange={() => onChange(choose(variants, groups, choice, group.label, value))}
              />
              {DOTS[value] && (
                <span aria-hidden className="size-4.5 rounded-full border border-[#b98fc4]" style={{ backgroundColor: DOTS[value] }} />
              )}
              {value}
              {!available && <span className="sr-only"> (ناموجود)</span>}
            </label>
          )
        })}
      </div>
    </fieldset>
  ))
}

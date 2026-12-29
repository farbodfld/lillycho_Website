/** Radio buttons drawn as a column of cards, for a choice that needs a line of explanation. */
export function ChoiceCards({
  name,
  label,
  value,
  onChange,
  options,
}: {
  name: string
  /** What is being chosen, for screen readers. */
  label: string
  value: string
  onChange: (value: string) => void
  options: { value: string; titleFa: string; textFa?: string | null; endFa?: string }[]
}) {
  return (
    <div role="radiogroup" aria-label={label} className="mt-5 grid max-w-md gap-3">
      {options.map((option) => (
        <label
          key={option.value}
          className="flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border-[1.5px] border-line bg-surface px-4 py-3 transition-colors hover:border-edge has-checked:border-violet has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-[var(--ring)]"
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            className="size-5 shrink-0 accent-violet outline-none"
          />
          <span className="flex-1">
            <span className="block text-sm font-semibold text-strong">{option.titleFa}</span>
            {option.textFa && <span className="mt-0.5 block text-2xs leading-relaxed text-soft">{option.textFa}</span>}
          </span>
          {option.endFa && <span className="shrink-0 text-sm text-brand">{option.endFa}</span>}
        </label>
      ))}
    </div>
  )
}

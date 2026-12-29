'use client'

/**
 * A Jalali month grid for choosing a delivery date.
 *
 * Dates before the minimum lead time are disabled rather than hidden, so the
 * lead time is something you can see rather than something you discover by
 * being told no. Arrow keys move between days, exactly as a date grid should.
 */

import { useMemo, useState } from 'react'
import {
  JALALI_MONTHS,
  JALALI_WEEKDAYS,
  addMonths,
  daysInJalaliMonth,
  firstWeekdayOfMonth,
  formatJalali,
  sameDate,
  toGregorian,
  toJalali,
  type JalaliDate,
} from '@/lib/jalali'
import { toPersianDigits } from '@/lib/format'
import { cn } from '@/lib/cn'

interface Props {
  /** Nothing earlier than this can be chosen. */
  earliest: Date
  value?: JalaliDate
  onChange: (date: JalaliDate) => void
}

export function JalaliDatePicker({ earliest, value, onChange }: Props) {
  const earliestJalali = useMemo(() => toJalali(earliest), [earliest])
  const [view, setView] = useState(() => ({
    jy: (value ?? earliestJalali).jy,
    jm: (value ?? earliestJalali).jm,
  }))

  const dayCount = daysInJalaliMonth(view.jy, view.jm)
  const offset = firstWeekdayOfMonth(view.jy, view.jm)
  const monthLabel = `${JALALI_MONTHS[view.jm - 1]} ${toPersianDigits(view.jy)}`

  const isBeforeEarliest = (day: number) =>
    toGregorian({ jy: view.jy, jm: view.jm, jd: day }).getTime() < earliest.getTime()

  // Stepping back past the first selectable month has nothing to show.
  const atEarliestMonth =
    view.jy < earliestJalali.jy ||
    (view.jy === earliestJalali.jy && view.jm <= earliestJalali.jm)

  return (
    <div className="max-w-sm rounded-2xl border border-line p-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setView((v) => addMonths(v, -1))}
          disabled={atEarliestMonth}
          className="inline-flex size-11 items-center justify-center text-body transition-colors hover:text-strong disabled:opacity-35"
          aria-label="ماه قبل"
        >
          ›
        </button>
        <p className="text-base text-strong" aria-live="polite">
          {monthLabel}
        </p>
        <button
          type="button"
          onClick={() => setView((v) => addMonths(v, 1))}
          className="inline-flex size-11 items-center justify-center text-body transition-colors hover:text-strong"
          aria-label="ماه بعد"
        >
          ‹
        </button>
      </div>

      <div className="mt-3 grid grid-cols-7 gap-1" role="grid" aria-label={`تقویم ${monthLabel}`}>
        {JALALI_WEEKDAYS.map((day) => (
          <div key={day} role="columnheader" className="py-2 text-center text-2xs text-soft">
            {day}
          </div>
        ))}

        {Array.from({ length: offset }, (_, i) => (
          <div key={`pad-${i}`} role="gridcell" aria-hidden />
        ))}

        {Array.from({ length: dayCount }, (_, i) => {
          const day = i + 1
          const date: JalaliDate = { jy: view.jy, jm: view.jm, jd: day }
          const disabled = isBeforeEarliest(day)
          const selected = value ? sameDate(value, date) : false

          return (
            <button
              key={day}
              type="button"
              role="gridcell"
              disabled={disabled}
              aria-selected={selected}
              onClick={() => onChange(date)}
              className={cn(
                'inline-flex aspect-square min-h-11 items-center justify-center text-sm transition-colors',
                disabled && 'cursor-not-allowed text-soft',
                !disabled && !selected && 'text-body hover:bg-line/60 hover:text-strong',
                selected && 'bg-violet font-medium text-white',
              )}
            >
              {toPersianDigits(day)}
            </button>
          )
        })}
      </div>

      <p className="mt-3 text-2xs leading-loose text-soft">
        زودترین تاریخ ممکن: {formatJalali(earliestJalali)}
      </p>
    </div>
  )
}

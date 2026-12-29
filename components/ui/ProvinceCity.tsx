'use client'

import { useState } from 'react'
import { isProvince, PROVINCES } from '@/data/iran'
import { Field, SelectField } from '@/components/ui/Field'

const OTHER = 'شهر دیگه'

/** Posts `province` and `city`. A city that is not on the list is typed in. */
export function ProvinceCity({
  defaultProvince = '',
  defaultCity = '',
  errors = {},
}: {
  defaultProvince?: string
  defaultCity?: string
  errors?: { province?: string; city?: string }
}) {
  const known = isProvince(defaultProvince)
  const [province, setProvince] = useState(known ? defaultProvince : '')
  const [city, setCity] = useState(() =>
    !known || !defaultCity || PROVINCES[defaultProvince].includes(defaultCity) ? (known ? defaultCity : '') : OTHER,
  )

  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          label="استان"
          name="province"
          value={province}
          onChange={(next) => {
            setProvince(next)
            setCity('')
          }}
          placeholder="انتخاب استان"
          options={Object.keys(PROVINCES)}
          error={errors.province}
          autoComplete="address-level1"
          required
        />
        <SelectField
          label="شهر"
          name={city === OTHER ? undefined : 'city'}
          value={city}
          onChange={setCity}
          placeholder={province ? 'انتخاب شهر' : 'اول استان رو انتخاب کن'}
          options={province ? [...PROVINCES[province], OTHER] : []}
          error={city === OTHER ? undefined : errors.city}
          autoComplete="address-level2"
          disabled={!province}
          required
        />
      </div>
      {city === OTHER && (
        <Field
          label="اسم شهر یا روستا"
          name="city"
          defaultValue={known && !PROVINCES[defaultProvince].includes(defaultCity) ? defaultCity : ''}
          error={errors.city}
          required
        />
      )}
    </>
  )
}

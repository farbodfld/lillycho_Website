import { toLatinDigits } from '@/lib/format'

/**
 * Persian text, reduced to what it sounds like when typed: ي and ی, ك and ک,
 * half-spaces, vowel marks and Persian digits all stop mattering.
 */
export const normalise = (text: string) =>
  toLatinDigits(text)
    .toLowerCase()
    .replace(/[يىئ]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/[ةۀ]/g, 'ه')
    .replace(/[\u064b-\u065f\u0670\u0640\u200b-\u200f\u202a-\u202e]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/**
 * What a product can be found by: each different word of its name and its
 * description once, and the name again without spaces, because the same name is
 * written joined, with a half-space or with a space.
 */
export function searchIndex(nameFa: string, descriptionFa: string): string {
  const name = normalise(nameFa)
  const words = new Set([...name.split(' '), ...normalise(descriptionFa).split(' ')])
  return `${name.replaceAll(' ', '')} ${[...words].join(' ')}`
}

/** Every word asked for has to be there. */
export const found = (index: string, query: string) => {
  const wanted = normalise(query)
  return wanted.split(' ').every((word) => index.includes(word)) || index.includes(wanted.replaceAll(' ', ''))
}

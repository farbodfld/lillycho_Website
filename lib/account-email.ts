/**
 * Accounts without an email of their own.
 *
 * Better Auth wants one on every user. Staff and people who signed up with a
 * phone number get an address on `.invalid`, a domain reserved for never
 * existing. It is not shown to anybody and nothing is ever sent to it.
 */
export const isPlaceholderEmail = (email: string) => /\.invalid$/i.test(email.trim())

/** The person's real address, or an empty string. */
export const realEmail = (email: string | null | undefined) =>
  email && !isPlaceholderEmail(email) ? email : ''

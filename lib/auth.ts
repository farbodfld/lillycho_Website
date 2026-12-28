import 'server-only'
import { randomUUID } from 'node:crypto'
import { betterAuth } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { phoneNumber, username } from 'better-auth/plugins'
import { nextCookies } from 'better-auth/next-js'
import { db } from '@/lib/db'
import { isPlaceholderEmail } from '@/lib/account-email'
import { googleEnabled } from '@/lib/google'
import { mergeGuestCart } from '@/lib/shop/cart'
import { attachGuestOrders } from '@/lib/shop/guest-orders'
import { textCode } from '@/lib/sms'

/**
 * Authentication — two doors, deliberately separate.
 *
 * **Customers** sign in with a code sent to their phone (app/actions/sign-in.ts)
 * or with Google, and signing in for the first time *is* creating the account.
 * Accounts are never merged by themselves, not even when an email matches: a
 * signed-in customer connects the other way in from their account page.
 *
 * **Staff** sign in at /admin/login with a username and password. There is no
 * way to sign *up* as staff: the first owner is created by the one-time setup
 * on /admin/login, and every other admin is created by an owner inside the
 * panel (lib/staff.ts). Email/password sign-up is never enabled, so the only
 * password accounts that exist are ones the shop made.
 *
 * The `role` field is `input: false`, so no sign-in or profile update can set
 * it. A customer sign-in always lands as "user"; only lib/staff.ts writes the
 * staff roles, and the hooks below refuse a staff account at the customers'
 * doors. `/admin` is gated on that role in lib/auth/dal.ts.
 */
/** A user who is still being created is not found here, and is not staff. */
const isStaff = async (userId: string) =>
  (await db.user.count({ where: { id: userId, role: { in: ['owner', 'admin'] } } })) > 0

/** Somebody who signed up by phone has no email or name until they connect Google. */
async function adoptGoogleProfile(userId: string, idToken?: string | null) {
  const user = await db.user.findUnique({ where: { id: userId } })
  if (!user || !idToken || !isPlaceholderEmail(user.email)) return
  // Received straight from Google over TLS, and already accepted by Better Auth.
  const profile = JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString())
  if (!profile.email || profile.email_verified !== true) return
  const email = String(profile.email).toLowerCase()
  if (await db.user.findUnique({ where: { email } })) return
  await db.user.update({
    where: { id: userId },
    data: { email, emailVerified: true, name: user.name || String(profile.name ?? '') },
  })
  await attachGuestOrders(userId)
}

export const auth = betterAuth({
  database: prismaAdapter(db, { provider: 'postgresql' }),

  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,

  socialProviders: googleEnabled()
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID ?? '',
          clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
        },
      }
    : {},
  account: {
    accountLinking: { disableImplicitLinking: true, allowDifferentEmails: true },
  },
  // Where Google's failures end up when nothing better is known.
  onAPIError: { errorURL: '/sign-in' },

  // Only our own actions may use the phone plugin; they keep the limits.
  disabledPaths: [
    '/phone-number/send-otp',
    '/phone-number/verify',
    '/phone-number/request-password-reset',
    '/phone-number/reset-password',
    '/sign-in/phone-number',
  ],

  user: {
    additionalFields: {
      role: { type: 'string', required: false, input: false, defaultValue: 'user' },
      phone: { type: 'string', required: false, input: true },
    },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: true, maxAge: 60 * 5 },
  },

  // In the database, not in memory: on serverless every instance has its own
  // memory, which would let a password guesser spread attempts across them.
  // Sign-in endpoints get Better Auth's stricter built-in limit.
  rateLimit: {
    enabled: true,
    storage: 'database',
    customRules: {
      '/sign-in/username': { window: 60, max: 5 },
      // The header asks "who is signed in?" on every page view. That checks no
      // password, so there is nothing to guess — and customers on Iranian
      // mobile networks share IPs behind carrier NAT, so limiting it would
      // throttle ordinary browsing for everyone on the same carrier.
      '/get-session': false,
    },
  },

  databaseHooks: {
    account: {
      create: {
        /** Nothing but a password may ever open a staff account. */
        before: async (account) => {
          if (account.providerId === 'credential') return
          if (await isStaff(account.userId)) return false
        },
        /** Google was connected: its verified email becomes the account's own. */
        after: async (account) => {
          if (account.providerId !== 'google') return
          await adoptGoogleProfile(account.userId, account.idToken).catch((cause) =>
            console.error('[auth] could not take over the Google profile', cause),
          )
        },
      },
    },
    session: {
      create: {
        before: async (session, context) => {
          if (context?.path !== '/sign-in/username' && (await isStaff(session.userId))) return false
        },
        after: async (session, context) => {
          // The visitor's cart moves into the account here, once per sign-in,
          // and not while pages read the cart. Failing to must not undo a
          // sign-in; the guest cart is then simply still there.
          const token = context?.getCookie('lillycho.cart')
          if (token) {
            await mergeGuestCart(session.userId, token).catch((cause) =>
              console.error('[auth] could not merge the guest cart', cause),
            )
          }
          try {
            await attachGuestOrders(session.userId)
          } catch (cause) {
            console.error('[auth] could not attach guest orders', cause)
          }
        },
      },
    },
  },

  plugins: [
    username({ minUsernameLength: 3, maxUsernameLength: 30 }),
    phoneNumber({
      otpLength: 5,
      expiresIn: 120,
      allowedAttempts: 5,
      phoneNumberValidator: (value) => /^09\d{9}$/.test(value),
      sendOTP: ({ phoneNumber: to }) => textCode(to),
      signUpOnVerification: {
        // Not made from the number: that may move to another account later.
        getTempEmail: () => `${randomUUID()}@phone.lillycho.invalid`,
        getTempName: () => '',
      },
      callbackOnVerification: async ({ phoneNumber: phone, user }) => {
        await db.user.updateMany({ where: { id: user.id, phone: null }, data: { phone } })
      },
    }),
    // Must stay last: it lets Server Actions set auth cookies.
    nextCookies(),
  ],
})

export type Session = typeof auth.$Infer.Session

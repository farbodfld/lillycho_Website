import 'server-only'
import { betterAuth } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { username } from 'better-auth/plugins'
import { nextCookies } from 'better-auth/next-js'
import { db } from '@/lib/db'
import { mergeGuestCart } from '@/lib/shop/cart'

/**
 * Authentication — two doors, deliberately separate.
 *
 * **Customers** sign in with Google, and signing in for the first time *is*
 * creating the account. It gets someone from "interested" to "has an account"
 * in two taps. Google does not hand over a phone number, so checkout collects
 * one and stores it on the profile.
 *
 * **Staff** sign in at /admin/login with a username and password. There is no
 * way to sign *up* as staff: the first owner is created by the one-time setup
 * on /admin/login, and every other admin is created by an owner inside the
 * panel (lib/staff.ts). Email/password sign-up is never enabled, so the only
 * password accounts that exist are ones the shop made.
 *
 * The `role` field is `input: false`, so no sign-in or profile update can set
 * it. A Google sign-in always lands as "user"; only lib/staff.ts writes the
 * staff roles. `/admin` is gated on that role in lib/auth/dal.ts.
 */
export const auth = betterAuth({
  database: prismaAdapter(db, { provider: 'postgresql' }),

  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,

  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID ?? '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
    },
  },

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
    session: {
      create: {
        /**
         * Orders placed as a guest with the same email become visible in the
         * account. Only for verified emails (Google's are), so typing someone
         * else's address at checkout never hands their orders to you.
         */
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
            const user = await db.user.findUnique({ where: { id: session.userId } })
            if (!user || user.role !== 'user' || !user.emailVerified) return
            await db.order.updateMany({
              where: { userId: null, customerEmail: { equals: user.email, mode: 'insensitive' } },
              data: { userId: user.id },
            })
          } catch (cause) {
            console.error('[auth] could not attach guest orders', cause)
          }
        },
      },
    },
  },

  plugins: [
    username({ minUsernameLength: 3, maxUsernameLength: 30 }),
    // Must stay last: it lets Server Actions set auth cookies.
    nextCookies(),
  ],
})

export type Session = typeof auth.$Infer.Session

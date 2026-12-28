/**
 * Which kind of site this is: `APP_ENV=demo` or `production`.
 *
 * The demo may take pretend payments, show sign-in codes, and is kept out of search engines. Anything
 * other than exactly "demo", a missing value included, counts as production, so
 * forgetting the setting can never open the pretend gateway to real customers.
 *
 * Read by next.config.ts too, so it must not import anything of the app's.
 */
type Env = Record<string, string | undefined>

export const isDemo = (env: Env = process.env) => env.APP_ENV === 'demo'

/** Stops a build, a dev server or a start that would run demo-only parts for real. */
export function assertAppEnv(env: Env = process.env) {
  if (!isDemo(env) && env.PAYMENT_DRIVER === 'mock') {
    throw new Error(
      'PAYMENT_DRIVER=mock takes no real money and only works with APP_ENV=demo. Refusing to start.',
    )
  }
  if (!isDemo(env) && env.DEMO_PHONE_NUMBERS?.trim()) {
    throw new Error(
      'DEMO_PHONE_NUMBERS shows sign-in codes on the page and only works with APP_ENV=demo. Refusing to start.',
    )
  }
}

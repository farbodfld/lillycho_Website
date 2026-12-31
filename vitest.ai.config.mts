import { mergeConfig } from 'vitest/config'
import base from './vitest.config.mts'

/** The real model, through `npm run ai:check` only. */
const config = mergeConfig(base, { test: { testTimeout: 30 * 60_000, disableConsoleIntercept: true } })
config.test.include = ['tests/ai-check/run.ts']
export default config

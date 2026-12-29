import { randomBytes } from 'node:crypto'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { recoverOwnerPasswordAction } from '@/app/actions/staff'
import { db } from '@/lib/db'
import { createStaff, verifyStaffPassword } from '@/lib/staff'
import { as, visitor } from './context'
import { formOf } from './fixtures'

const CODE = randomBytes(12).toString('hex')
const OLD = 'old-password-1'
const NEXT = 'next-password-2'
const RUN = randomBytes(3).toString('hex')
const made: string[] = []

beforeEach(() => void vi.stubEnv('ADMIN_SETUP_CODE', CODE))
afterEach(() => void vi.unstubAllEnvs())
afterAll(async () => {
  await db.message.deleteMany({ where: { kind: 'owner.password', body: { contains: RUN } } })
  await db.user.deleteMany({ where: { id: { in: made } } })
  await db.$disconnect()
})

async function staff(role: 'owner' | 'admin') {
  const username = `t_${RUN}_${randomBytes(3).toString('hex')}`
  const id = await createStaff({ name: 'تست', username, password: OLD, role })
  made.push(id)
  await db.session.create({ data: { id: `t_${randomBytes(8).toString('hex')}`, token: randomBytes(16).toString('hex'), userId: id, expiresAt: new Date(Date.now() + 3_600_000) } })
  return { id, username }
}
const recover = (values: Record<string, string>, who = visitor()) =>
  as(who, () => recoverOwnerPasswordAction({}, formOf({ code: CODE, password: NEXT, confirm: NEXT, ...values })))
const sessions = (userId: string) => db.session.count({ where: { userId } })

describe('an owner who forgot the password', () => {
  it('sets a new one with the code, and every session ends', async () => {
    const owner = await staff('owner')
    const written = vi.spyOn(console, 'log').mockImplementation(() => {})
    const done = await recover({ username: ` ${owner.username.toUpperCase()} ` })
    const logged = JSON.stringify(written.mock.calls)
    written.mockRestore()

    expect(done.redirect).toBe('/admin/login?recovered=1')
    expect(await verifyStaffPassword(owner.id, NEXT)).toBe(true)
    expect(await sessions(owner.id)).toBe(0)
    const entry = await db.auditLog.findFirstOrThrow({ where: { action: 'staff.password.recover', entityId: owner.id } })
    const message = await db.message.findFirstOrThrow({ where: { kind: 'owner.password', body: { contains: owner.username } } })
    // Neither the code nor the password is written down anywhere.
    for (const text of [logged, JSON.stringify(entry), JSON.stringify(message)]) {
      expect(text).not.toContain(CODE)
      expect(text).not.toContain(NEXT)
    }
  })

  it('gets the same answer for a wrong code, an unknown name and a plain admin', async () => {
    const [owner, admin] = await Promise.all([staff('owner'), staff('admin')])
    const answers = await Promise.all([
      recover({ username: owner.username, code: 'wrong' }),
      recover({ username: `nobody_${RUN}` }),
      recover({ username: `nobody2_${RUN}`, code: 'wrong' }),
      recover({ username: admin.username }),
    ])
    expect(answers[0].value?.error).toBeTruthy()
    expect(new Set(answers.map((answer) => JSON.stringify(answer))).size).toBe(1)
    for (const { id } of [owner, admin]) {
      expect(await verifyStaffPassword(id, OLD)).toBe(true)
      expect(await sessions(id)).toBe(1)
    }
  })

  it('is stopped after five tries for one name, even with the right code', async () => {
    const owner = await staff('owner')
    for (let i = 0; i < 5; i++) await recover({ username: owner.username, code: `wrong-${i}` })
    const blocked = await recover({ username: owner.username })
    expect(blocked.value?.error).toContain('تعداد تلاش‌ها')
    expect(await verifyStaffPassword(owner.id, OLD)).toBe(true)

    // A name that does not exist is stopped in the same way.
    for (let i = 0; i < 5; i++) await recover({ username: `ghost_${RUN}`, code: 'wrong' })
    expect(await recover({ username: `ghost_${RUN}`, code: 'wrong' })).toEqual(blocked)
  })

  it('is stopped after ten tries from one address', async () => {
    const owner = await staff('owner')
    const guesser = visitor()
    for (let i = 0; i < 10; i++) await recover({ username: `n${i}_${RUN}`, code: 'wrong' }, guesser)
    expect((await recover({ username: owner.username }, guesser)).value?.error).toContain('تعداد تلاش‌ها')
    expect((await recover({ username: owner.username })).redirect).toBeTruthy()
  })

  it('cannot do it when the server has no code', async () => {
    const owner = await staff('owner')
    vi.stubEnv('ADMIN_SETUP_CODE', '')
    for (const code of ['', ' ', 'anything']) expect((await recover({ username: owner.username, code })).value?.error).toBeTruthy()
    expect(await verifyStaffPassword(owner.id, OLD)).toBe(true)
  })

  it('is told about a short or mistyped password before anything is counted', async () => {
    const owner = await staff('owner')
    for (let i = 0; i < 6; i++) await recover({ username: owner.username, confirm: 'something else' })
    expect((await recover({ username: owner.username, password: 'x', confirm: 'x' })).value?.error).toBeTruthy()
    expect((await recover({ username: owner.username })).redirect).toBeTruthy()
  })
})

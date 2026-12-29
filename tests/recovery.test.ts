import { randomBytes } from 'node:crypto'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { recoverOwnerPasswordAction } from '@/app/actions/staff'
import { db } from '@/lib/db'
import { createStaff, verifyStaffPassword } from '@/lib/staff'
import { as, visitor } from './context'
import { formOf } from './fixtures'

const OLD = 'old-password-1'
const RUN = randomBytes(3).toString('hex')
const made: string[] = []

afterEach(() => void vi.unstubAllEnvs())
afterAll(async () => {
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
const recover = async (username: string, who = visitor()) =>
  (await as(who, () => recoverOwnerPasswordAction({}, formOf({ username })))).value!
const sessions = (userId: string) => db.session.count({ where: { userId } })
const unchanged = async (id: string) => (await verifyStaffPassword(id, OLD)) && (await sessions(id)) === 1

describe('an owner who forgot the password', () => {
  it('gets a new random one, and every session ends', async () => {
    const owner = await staff('owner')
    const spies = (['log', 'info', 'warn', 'error'] as const).map((name) => vi.spyOn(console, name).mockImplementation(() => {}))
    const { password } = await recover(` ${owner.username.toUpperCase()} `)
    const again = await recover(owner.username)
    const logged = JSON.stringify(spies.map((spy) => spy.mock.calls))
    spies.forEach((spy) => spy.mockRestore())

    expect(password).toMatch(/^\w{16}$/)
    expect(again.password).not.toBe(password)
    expect(await verifyStaffPassword(owner.id, again.password!)).toBe(true)
    expect(await verifyStaffPassword(owner.id, OLD)).toBe(false)
    expect(await sessions(owner.id)).toBe(0)
    const entries = await db.auditLog.findMany({ where: { action: 'staff.password.recover', entityId: owner.id } })
    expect(entries).toHaveLength(2)
    for (const secret of [password!, again.password!]) {
      expect(logged).not.toContain(secret)
      expect(JSON.stringify(entries)).not.toContain(secret)
    }
  })

  it('is refused outside the demo, whatever the environment is called', async () => {
    const owner = await staff('owner')
    for (const name of ['production', '', 'Demo']) {
      vi.stubEnv('APP_ENV', name)
      expect(await recover(owner.username)).toEqual({ error: expect.any(String) })
    }
    expect(await unchanged(owner.id)).toBe(true)
  })

  it('is refused for a plain admin, an unknown name and an empty one', async () => {
    const admin = await staff('admin')
    const plain = await recover(admin.username)
    expect(plain.error).toBeTruthy()
    expect(await recover(`nobody_${RUN}`)).toEqual(plain)
    expect((await recover('  ')).error).toBeTruthy()
    expect(await unchanged(admin.id)).toBe(true)
  })

  it('is stopped after five tries for one name and ten from one address', async () => {
    const owner = await staff('owner')
    for (let i = 0; i < 5; i++) expect((await recover(owner.username)).password).toBeTruthy()
    expect((await recover(owner.username)).error).toContain('تعداد تلاش‌ها')

    const other = await staff('owner')
    const guesser = visitor()
    for (let i = 0; i < 10; i++) await recover(`n${i}_${RUN}`, guesser)
    expect((await recover(other.username, guesser)).error).toContain('تعداد تلاش‌ها')
    expect(await unchanged(other.id)).toBe(true)
  })
})

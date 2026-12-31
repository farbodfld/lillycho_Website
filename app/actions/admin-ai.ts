'use server'

import { revalidatePath } from 'next/cache'
import type { AdminActionState } from '@/lib/admin/attempt'
import { AI } from '@/lib/ai/limits'
import { askModel } from '@/lib/ai/model'
import { endPause } from '@/lib/ai/quota'
import { audit } from '@/lib/audit'
import { requireOwner } from '@/lib/auth/dal'
import { formatNumber } from '@/lib/format'
import { allow } from '@/lib/rate-limit'
import { AI_CHECK_KEY, AI_SWITCH_KEY, saveSetting } from '@/lib/settings'

/** The owner's switch for the AI, and a button that shows whether it answers. */

export async function switchAiAction(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const owner = await requireOwner()
  const on = formData.get('on') === 'on'
  await saveSetting(AI_SWITCH_KEY, { on })
  await audit(owner, 'ai.switch', AI_SWITCH_KEY, { on })
  revalidatePath('/admin/settings')
  return { ok: on ? 'روشن شد.' : 'خاموش شد. بقیه‌ی فروشگاه مثل قبل کار می‌کنه.' }
}

function reasonFa(why: string, detail: string): string {
  if (why === 'off') return 'اتصال تنظیم نشده.'
  if (why === 'quota') return 'ظرفیت رایگان امروز تموم شده.'
  if (why === 'busy') return 'الان شلوغه؛ یه دقیقه دیگه دوباره بزن.'
  if (why === 'slow') return 'توی زمان مجاز جوابی نیومد.'
  if (/HTTP 40[13]/.test(detail)) return 'کلید قبول نشد.'
  if (/HTTP 404/.test(detail)) return 'این مدل یا آدرس پیدا نشد.'
  if (detail.startsWith('HTTP')) return `سرویس جواب درستی نداد (${detail}).`
  return `به سرویس وصل نشد (${detail}).`
}

/** One tiny request. It counts, like any other. */
export async function testAiAction(): Promise<AdminActionState> {
  const owner = await requireOwner()
  if (!(await allow({ 'ai.staff': owner.id }))) return { error: 'زیاد امتحان کردی. یه کم دیگه دوباره بزن.' }

  // Whoever presses this wants to know how it is now, not half an hour ago.
  await endPause()
  const from = Date.now()
  const reply = await askModel({
    messages: [{ role: 'user', content: 'فقط بنویس: سلام' }],
    side: 'owner',
    until: from + AI.messageMs,
    tokens: 10,
  })
  const ms = reply.ok ? reply.ms : Date.now() - from
  const reason = reply.ok ? '' : reasonFa(reply.why, reply.detail)
  await saveSetting(AI_CHECK_KEY, { at: new Date(from).toISOString(), ok: reply.ok, ms, reason })
  revalidatePath('/admin/settings')
  return reply.ok ? { ok: `جواب داد، توی ${formatNumber(Math.round(ms / 100) / 10)} ثانیه.` } : { error: reason }
}

import 'server-only'
import { activeProvider, isGateway } from '@/lib/payment'
import { getBankCard } from '@/lib/settings'

/** What a buyer chooses between at checkout. */
export type PayBy = 'online' | 'card'

/**
 * The ways to pay on offer now, the main one first. A bank transfer needs a card
 * number to send money to, so beside a gateway it is offered only when there is
 * one. Without a gateway it is all there is.
 */
export async function waysToPay(): Promise<PayBy[]> {
  if (!isGateway(activeProvider())) return ['card']
  return (await getBankCard()).cardNumber ? ['online', 'card'] : ['online']
}

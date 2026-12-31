/**
 * Every number that limits the AI, in one place.
 *
 * The free model answers about 220 requests a day and 10 a minute for the whole
 * shop, whatever its headers say. One message of a customer takes 2 or 3.
 */
const SECOND = 1000

export const AI = {
  /** One request usually takes 1 to 3 seconds; the slowest whole answer took 23. */
  callMs: 25 * SECOND,
  messageMs: 50 * SECOND,
  callsPerMessage: 4,
  /** The longest pause before the one retry after 429 or 503. */
  retryWaitMs: 8 * SECOND,
  answerTokens: 700,

  shopPerMinute: 10,
  shopPerDay: 220,
  /** The part of the day only staff can use. */
  keptForOwner: 60,
  /** How long a message waits for room in a full minute. */
  minuteWaitMs: 8 * SECOND,
  /** After the host says the day is used up, it is left alone this long. */
  pauseMs: 30 * 60 * SECOND,

  visitorPerHour: 20,
  visitorPerDay: 40,
  ipPerHour: 60,
  staffPerHour: 80,

  messageLength: 500,
  /** Earlier messages the model gets to see. */
  history: 8,
  /** A proposal nobody answered is not valid for longer. */
  proposalMs: 24 * 60 * 60 * SECOND,
  keepDays: 90,
} as const

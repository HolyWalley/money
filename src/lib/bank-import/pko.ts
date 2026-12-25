import type { BankNotificationDocument } from '../../../shared/bank-notifications'
import { hashParts } from '../import/types'
import type { BankOperation, ParsedBankDocument } from './types'

const AMOUNT = String.raw`([+-]?\d[\d ]*,\d{2}) ([A-Z]{3})`

const DEBIT_HEADER = /Twoje konto (\S+) zostało obciążone kwotą/
const CREDIT_HEADER = /na Twoje konto (\S+) wpłynęła kwota/
const HOLD_HEADER = /na koncie (\S+) została utworzona blokada kwoty/
const OPERATION_LINE = new RegExp(
  String.raw`^${AMOUNT} (.+?), (?:odbiorca|nadawca): (.*?)(?: ?, tytuł: (.*))?$`,
  'm'
)
const HOLD_LINES = new RegExp(String.raw`^Kwota: ${AMOUNT}(?:\n(?!Stan konta)(.+))?$`, 'm')
const BALANCE = new RegExp(String.raw`Stan konta po (?:operacji|transakcji): ${AMOUNT}`)
const AFTER_BREAKDOWN = /w tym:\n(.+)/
const CLOSING = /\n(?:Stan konta po |Więcej informacji|Z pozdrowieniami|E-mail został wygenerowany)[\s\S]*$/
const GREETING = /^Dzień dobry,\n/

const EXCHANGE = /^Wymiana w kantorze/
const EXCHANGE_ID = /^(FX\d+)/
const CARD_PAYMENT = /^Przelew z karty/

/** Card payments that are really top-ups of the person's other accounts. */
const OWN_ACCOUNT_MERCHANTS = /^REVOLUT\b/i

const UNREADABLE_MAX_LENGTH = 300

function parseAmount(value: string): number {
  return Number(value.replace(/[\s+]/g, '').replace(',', '.'))
}

/** The email as lines of text: breaks kept, every other run of whitespace collapsed. */
function textLines(html: string): string {
  const document = new DOMParser().parseFromString(html.replace(/<br\s*\/?>/gi, '\n'), 'text/html')
  return (document.body.textContent ?? '')
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
}

/** What to show of an email no template read: its operation row, or else what it says. */
function unreadableText(text: string): string {
  const row = text.match(AFTER_BREAKDOWN)?.[1]
  const said = row ?? text.replace(CLOSING, '').replace(GREETING, '').replace(/\n/g, ' ')
  return said.slice(0, UNREADABLE_MAX_LENGTH) || 'A PKO BP email with no text'
}

/**
 * Reads one of PKO BP's per-operation emails: "Obciążenie konta", "Uznanie
 * konta" and the BLIK "Blokada kwoty na koncie", which is the only word the
 * bank sends of a BLIK payment. The email names no time of its own, so the
 * operation is dated by when the email arrived.
 */
export function parsePkoNotification(html: string, document: Pick<BankNotificationDocument, 'receivedAt'>): ParsedBankDocument {
  const text = textLines(html)
  const balance = text.match(BALANCE)

  const operation = (
    account: string,
    reading: Pick<BankOperation, 'direction' | 'amount' | 'currency' | 'counterparty' | 'title' | 'description' | 'suggestTransfer'>,
    idParts: string[] = []
  ): BankOperation => ({
    externalId: `pko:${hashParts([document.receivedAt, account, reading.description, ...idParts])}`,
    bank: 'pko',
    account: `pko:${account}`,
    date: document.receivedAt,
    direction: reading.direction,
    amount: reading.amount,
    currency: reading.currency,
    counterparty: reading.counterparty,
    title: reading.title,
    description: reading.description,
    balanceAfter: balance ? parseAmount(balance[1]) : undefined,
    suggestTransfer: reading.suggestTransfer,
    linkedExternalIds: [],
  })

  const debit = text.match(DEBIT_HEADER)
  const header = debit ?? text.match(CREDIT_HEADER)
  const line = text.match(OPERATION_LINE)

  if (header && line) {
    const [description, amount, currency, kind, counterparty, title = ''] = line
    const exchange = EXCHANGE.test(kind)
    const read = operation(header[1], {
      direction: debit ? 'expense' : 'income',
      amount: Math.abs(parseAmount(amount)),
      currency,
      counterparty: counterparty.trim(),
      title: title.trim(),
      description,
      suggestTransfer: exchange || (CARD_PAYMENT.test(kind) && OWN_ACCOUNT_MERCHANTS.test(counterparty.trim())),
    })

    const exchangeId = exchange ? title.match(EXCHANGE_ID)?.[1] : undefined
    if (exchangeId) read.exchangeId = `pko:${exchangeId}`

    return { operations: [read], unreadable: [] }
  }

  const hold = text.match(HOLD_HEADER)
  const held = text.match(HOLD_LINES)

  if (hold && held) {
    const [, amount, currency, kind = ''] = held
    // Holds of one amount can arrive within the same second; the balance left tells them apart.
    const idParts = balance ? [balance[1]] : []
    const read = operation(
      hold[1],
      {
        direction: 'expense',
        amount: Math.abs(parseAmount(amount)),
        currency,
        counterparty: kind,
        title: '',
        description: held[0].replace('\n', ' '),
        suggestTransfer: false,
      },
      idParts
    )
    return { operations: [read], unreadable: [] }
  }

  return { operations: [], unreadable: [unreadableText(text)] }
}

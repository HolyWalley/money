import { describe, it, expect } from 'vitest'
import { parsePkoNotification } from './pko'

const RECEIVED = { receivedAt: '2026-10-08T04:33:09Z' }

function email(heading: string, intro: string, line: string, balance: string): string {
  return `<html><head><meta charset="utf-8"></head><body><table><tr><td>
    <span><strong>${heading}</strong></span></td></tr><tr><td><span>
      Dzień dobry,<br>
 <br>
 ${intro}<br>
 <br>
 ${line}<br>
 <br>
 <br>
 Stan            konta po operacji: ${balance}<br>
 <br>
 Więcej informacji o tej transakcji znajdziesz w aplikacji mobilnej.<br>
 Z pozdrowieniami<br>
 PKO Bank Polski</span></td></tr></table></body></html>`
}

/** The card layout PKO BP moved to in December 2026: a greeting heading, then one paragraph. */
function cardEmail(lines: string[]): string {
  return `<div class="__body-layout"><table cellpadding="0" cellspacing="0" border="0" bgcolor="#f5f5f5" class="dark-mail" style="width:100%;"><tbody><tr><td align="center" style="padding:24px 12px;"><table cellpadding="0" cellspacing="0" border="0" width="600" class="fluid">
<tbody><tr><td><table cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" class="fluid card first-card" style="width: 600px;">
<tbody><tr><td class="logo-white" style="padding:0;"></td></tr>
<tr><td class="hero-surface"><table cellpadding="0" cellspacing="0" border="0" class="hero-gradient" width="100%"><tbody><tr><td class="hero-pad" style="padding: 32px;">
<h2 class="hero-title dark-text" style="margin:0 0 10px; font-size:40px;">
\t\t\t\t\tDzień dobry,
                </h2>
<p class="dark-text" style="margin:0; font-size:16px;"><br>${lines.join('<br><br>')}<br><br>Więcej informacji o tej transakcji znajdziesz w aplikacji mobilnej i serwisie internetowym PKO lub w naszych oddziałach.<br><br>Z pozdrowieniami<br><br>PKO Bank Polski</p>
</td></tr></tbody></table></td></tr>
</tbody></table></td></tr>
<tr><td style="padding-top:16px;"><table cellpadding="0" cellspacing="0" border="0" class="hero-fluid" style="width: 600px;">
<tbody><tr><td class="pad dark-text" style="padding:32px;">
<p class="dark-muted">E-mail został wygenerowany automatycznie, prosimy na niego nie odpowiadać.</p>
<p class="dark-text">Infolinia 24h na dobę, 7 dni w tygodniu</p>
<p><a href="tel:800302302" class="dark-text">800 302 302</a></p>
<p class="dark-muted">Opłata zgodna ze stawką operatora.</p>
</td></tr>
</tbody></table></td></tr>
<tr><td align="center" style="padding:24px 0;">
                                PKO Bank Polski
                            </td></tr>
</tbody></table></td></tr></tbody></table>
</div>`
}

/** A BLIK hold in the table layout the bank used until December 2026. */
function holdEmail(amount: string, kind: string, balance: string): string {
  return `<figure class="table" style="width:600px;">  <table align="center" border="0" cellpadding="0" cellspacing="0">    <tbody>      <tr>        <td colspan="6">          <span style="font-size:29px;">            <strong>Blokada kwoty na koncie – transakcja BLIK</strong>             &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;          </span>        </td>      </tr>      <tr>        <td colspan="6">&nbsp;</td>      </tr>      <tr>        <td colspan="6">          <span style="font-size:15px;">            Dzień dobry,<br>
 <br>
 na koncie 12..3456 została utworzona blokada kwoty pod transakcję.<br>
 <br>
 Kwota:             <strong>${amount}</strong>             <br>
 <br>
 <br>
 ${kind}<br>
 <br>
 Stan konta po transakcji: ${balance}<br>
 <br>
Więcej informacji o tej transakcji znajdziesz w naszej aplikacji mobilnej, serwisie internetowym lub w oddziałach PKO Banku Polskiego.<br>
 <br>
 Z pozdrowieniami<br>
 PKO Bank Polski          </span>           <br>
 <br>
           <span style="font-size:10px;">E-mail został wygenerowany automatycznie, prosimy na niego nie odpowiadać.</span>        </td>      </tr>      <tr>        <td colspan="6">          <div>            <span style="font-size:12px;">              <strong>Kontakt z nami</strong>               <br>
 Nasza infolinia jest dostępna 24/7 pod numerem 800&nbsp;302&nbsp;302.            </span>          </div>        </td>      </tr>    </tbody>  </table></figure>`
}

const DEBIT = email(
  'Obciążenie konta',
  'Twoje konto 73..7365 zostało obciążone kwotą             <strong>-1300,00 PLN</strong>,            w tym:',
  '-1300,00 PLN Przelew z konta, odbiorca: POKOJ&nbsp;, tytuł: ANNA NOWAK / CZYNSZ / PAZDZIERNIK 2026',
  '+19,13 PLN'
)

const EXCHANGE_OUT = email(
  'Obciążenie konta',
  'Twoje konto 31..0034 zostało obciążone kwotą <strong>-298,34 EUR</strong>, w tym:',
  '-298,34 EUR Wymiana w kantorze - obciążenie, odbiorca: JAN KOWALSKI&nbsp;, tytuł: FX101039173 EUR/PLN 4.3575&nbsp;&nbsp;1&nbsp;300,00 PLN -298,34 EUR',
  '+4819,21 EUR'
)

const EXCHANGE_IN = email(
  'Uznanie konta',
  'na Twoje konto 73..7365 wpłynęła kwota <strong>+1300,00 PLN</strong>, w tym:',
  '+1300,00 PLN Wymiana w kantorze - uznanie, nadawca: JAN KOWALSKI, tytuł: FX101039173 EUR/PLN 4.3575&nbsp;&nbsp;1&nbsp;300,00 PLN -298,34 EUR',
  '+1319,13 PLN'
)

const CARD_TOP_UP = cardEmail([
  'Twoje konto 12..3456 zostało obciążone kwotą <strong>-250,00 PLN</strong>, w tym:',
  '-250,00 PLN Przelew z karty, odbiorca: Revolut**1234* ',
  'Stan konta po transakcji: +1 049,50 PLN',
])

const CARD_CREDIT = cardEmail([
  'na Twoje konto 12..3456 wpłynęła kwota <strong>+35,50 PLN</strong>, w tym:',
  '+35,50 PLN Przelew na telefon - odebrany, nadawca: EWA WISNIEWSKA , tytuł: ZA KINO',
  'Stan konta po transakcji: +85,50 PLN',
])

const BLIK_PAYMENT = cardEmail([
  'na koncie 12..3456 została utworzona blokada kwoty pod transakcję.',
  'Kwota: <strong>74,20 PLN</strong>',
  'Płatność BLIK - internet',
  'Stan konta po transakcji: +310,05 PLN',
])

const BLIK_WITHDRAWAL = holdEmail('150,00 PLN', 'Wypłata BLIK', '+410,00 PLN')
const BLIK_WITHDRAWAL_AGAIN = holdEmail('150,00 PLN', 'Wypłata BLIK', '+260,00 PLN')

const UNKNOWN_ROW = cardEmail([
  'Twoje konto 12..3456 zostało obciążone kwotą <strong>-12,00 PLN</strong>, w tym:',
  '-12,00 PLN Opłata za kartę',
  'Stan konta po transakcji: +73,50 PLN',
])

const UNKNOWN_EMAIL = cardEmail(['Saldo Twojego konta 12..3456 jest ujemne.', 'Stan konta po transakcji: -4,10 PLN'])

describe('parsePkoNotification', () => {
  it('reads an outgoing transfer, dated by the email', () => {
    const { operations, unreadable } = parsePkoNotification(DEBIT, RECEIVED)

    expect(unreadable).toEqual([])
    expect(operations).toEqual([
      {
        externalId: expect.stringMatching(/^pko:[0-9a-f]{16}$/),
        bank: 'pko',
        account: 'pko:73..7365',
        date: '2026-10-08T04:33:09Z',
        direction: 'expense',
        amount: 1300,
        currency: 'PLN',
        counterparty: 'POKOJ',
        title: 'ANNA NOWAK / CZYNSZ / PAZDZIERNIK 2026',
        description: '-1300,00 PLN Przelew z konta, odbiorca: POKOJ , tytuł: ANNA NOWAK / CZYNSZ / PAZDZIERNIK 2026',
        balanceAfter: 19.13,
        suggestTransfer: false,
        linkedExternalIds: [],
      },
    ])
  })

  it('reads the outgoing side of an exchange as a transfer with its exchange id', () => {
    const [operation] = parsePkoNotification(EXCHANGE_OUT, RECEIVED).operations

    expect(operation).toMatchObject({
      account: 'pko:31..0034',
      direction: 'expense',
      amount: 298.34,
      currency: 'EUR',
      balanceAfter: 4819.21,
      suggestTransfer: true,
      exchangeId: 'pko:FX101039173',
    })
  })

  it('reads the incoming side of an exchange', () => {
    const [operation] = parsePkoNotification(EXCHANGE_IN, RECEIVED).operations

    expect(operation).toMatchObject({
      account: 'pko:73..7365',
      direction: 'income',
      amount: 1300,
      currency: 'PLN',
      exchangeId: 'pko:FX101039173',
    })
  })

  it('gives the same email the same id on every read', () => {
    expect(parsePkoNotification(DEBIT, RECEIVED).operations[0].externalId).toBe(
      parsePkoNotification(DEBIT, RECEIVED).operations[0].externalId
    )
  })

  it('reads a card top-up of an own account as a transfer with no title', () => {
    const { operations, unreadable } = parsePkoNotification(CARD_TOP_UP, RECEIVED)

    expect(unreadable).toEqual([])
    expect(operations).toEqual([
      {
        externalId: expect.stringMatching(/^pko:[0-9a-f]{16}$/),
        bank: 'pko',
        account: 'pko:12..3456',
        date: '2026-10-08T04:33:09Z',
        direction: 'expense',
        amount: 250,
        currency: 'PLN',
        counterparty: 'Revolut**1234*',
        title: '',
        description: '-250,00 PLN Przelew z karty, odbiorca: Revolut**1234*',
        balanceAfter: 1049.5,
        suggestTransfer: true,
        linkedExternalIds: [],
      },
    ])
  })

  it('reads the balance under its newer wording', () => {
    const [operation] = parsePkoNotification(CARD_CREDIT, RECEIVED).operations

    expect(operation).toMatchObject({
      direction: 'income',
      amount: 35.5,
      counterparty: 'EWA WISNIEWSKA',
      title: 'ZA KINO',
      balanceAfter: 85.5,
      suggestTransfer: false,
    })
  })

  it('reads a BLIK hold as an expense named by its kind', () => {
    const { operations, unreadable } = parsePkoNotification(BLIK_PAYMENT, RECEIVED)

    expect(unreadable).toEqual([])
    expect(operations).toEqual([
      {
        externalId: expect.stringMatching(/^pko:[0-9a-f]{16}$/),
        bank: 'pko',
        account: 'pko:12..3456',
        date: '2026-10-08T04:33:09Z',
        direction: 'expense',
        amount: 74.2,
        currency: 'PLN',
        counterparty: 'Płatność BLIK - internet',
        title: '',
        description: 'Kwota: 74,20 PLN Płatność BLIK - internet',
        balanceAfter: 310.05,
        suggestTransfer: false,
        linkedExternalIds: [],
      },
    ])
  })

  it('reads a BLIK hold in the older table layout', () => {
    const [operation] = parsePkoNotification(BLIK_WITHDRAWAL, RECEIVED).operations

    expect(operation).toMatchObject({
      account: 'pko:12..3456',
      direction: 'expense',
      amount: 150,
      currency: 'PLN',
      counterparty: 'Wypłata BLIK',
      balanceAfter: 410,
    })
  })

  it('tells apart two holds of one amount that arrive in the same second', () => {
    expect(parsePkoNotification(BLIK_WITHDRAWAL, RECEIVED).operations[0].externalId).not.toBe(
      parsePkoNotification(BLIK_WITHDRAWAL_AGAIN, RECEIVED).operations[0].externalId
    )
  })

  it('shows the row of an operation it cannot read', () => {
    expect(parsePkoNotification(UNKNOWN_ROW, RECEIVED)).toEqual({
      operations: [],
      unreadable: ['-12,00 PLN Opłata za kartę'],
    })
  })

  it('shows what an email of an unknown kind says', () => {
    expect(parsePkoNotification(UNKNOWN_EMAIL, RECEIVED)).toEqual({
      operations: [],
      unreadable: ['Saldo Twojego konta 12..3456 jest ujemne.'],
    })
  })

  it('shows an email with no text rather than dropping it', () => {
    expect(parsePkoNotification('<p></p>', RECEIVED)).toEqual({
      operations: [],
      unreadable: ['A PKO BP email with no text'],
    })
  })
})

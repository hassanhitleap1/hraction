import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildPushText } from '../shared/business/pushText.ts'

const load = (code: string) => JSON.parse(readFileSync(new URL(`../i18n/locales/${code}.json`, import.meta.url), 'utf8'))
const messages = { ar: load('ar'), en: load('en') }

test('buildPushText writes the text in the user\'s language, with the request kind translated', () => {
  assert.deepEqual(buildPushText('request_approved', { kind: 'VACATION' }, 'en', messages), {
    title: 'HR Action',
    body: 'Your Vacation request was approved',
  })
  assert.equal(buildPushText('request_approved', { kind: 'VACATION' }, 'ar', messages)?.body, 'تمت الموافقة على طلب إجازة')
})

test('buildPushText fills in names and titles', () => {
  assert.equal(
    buildPushText('announcement', { title: 'Eid holiday', by: 'Sara' }, 'en', messages)?.body,
    'New announcement from Sara: Eid holiday',
  )
})

test('maintenance ticket push notification does not expose employee details', () => {
  for (const locale of ['ar', 'en']) {
    const text = buildPushText('ticket_maintenance', { ticketNumber: 'TKT-000123', name: 'Omar' }, locale, messages)
    assert.ok(text)
    assert.match(text.body, /TKT-000123/)
    assert.doesNotMatch(text.body, /Omar|[{}]/)
  }
})

test('buildPushText falls back to Arabic for an unknown language', () => {
  assert.equal(
    buildPushText('request_rejected', { kind: 'ADVANCE' }, 'fr', messages)?.body,
    buildPushText('request_rejected', { kind: 'ADVANCE' }, 'ar', messages)?.body,
  )
})

test('buildPushText leaves no braces behind when a value is missing', () => {
  assert.doesNotMatch(buildPushText('request_submitted', null, 'en', messages)!.body, /[{}]/)
})

test('deduction notifications never show amounts or names on the lock screen', () => {
  for (const type of ['deduction_pending', 'deduction_applied', 'deduction_rejected']) {
    for (const locale of ['ar', 'en']) {
      const text = buildPushText(type, { amount: 125.5, name: 'Omar', by: 'Sara' }, locale, messages)
      assert.ok(text, `${type} ${locale} has a text`)
      assert.doesNotMatch(text.body, /125|Omar|Sara|[{}]/)
    }
  }
})

test('buildPushText returns null for a type without a translation', () => {
  assert.equal(buildPushText('something_new', {}, 'en', messages), null)
})

test('every notification type sent by the server has a push text in both languages', () => {
  const source = readFileSync(new URL('../server/utils/notify.ts', import.meta.url), 'utf8')
  const union = source.slice(source.indexOf('export type NotificationType'), source.indexOf('export async function notify'))
  const types = [...union.matchAll(/\|\s*'([a-z_]+)'/g)].map(m => m[1]!)
  assert.equal(types.length, 17)
  for (const type of types) {
    for (const locale of ['ar', 'en']) assert.ok(buildPushText(type, {}, locale, messages), `${type} ${locale}`)
  }
})

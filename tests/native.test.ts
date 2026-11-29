import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cachedFileName, fitWithin, isNativeUserAgent, needsLightStatusIcons, safeAppLink } from '../shared/business/native.ts'
import { NATIVE_UA_TAG } from '../shared/business/native.ts'
import { chunk, isDeadTokenError, oldestActiveTokenDate } from '../shared/business/push.ts'

test('isNativeUserAgent recognises only the app\'s user agent suffix', () => {
  assert.equal(isNativeUserAgent('Mozilla/5.0 (Linux; Android 15) Mobile Safari/537.36 HRActionApp'), true)
  assert.equal(isNativeUserAgent('Mozilla/5.0 (Linux; Android 15) Mobile Safari/537.36'), false)
  assert.equal(isNativeUserAgent(undefined), false)
})

test('safeAppLink only allows paths inside the app', () => {
  assert.equal(safeAppLink('/request/12'), '/request/12')
  assert.equal(safeAppLink('/documents#d3'), '/documents#d3')
  assert.equal(safeAppLink('https://evil.example/x'), null)
  assert.equal(safeAppLink('//evil.example/x'), null)
  assert.equal(safeAppLink('/\\evil.example'), null)
  assert.equal(safeAppLink(undefined), null)
  assert.equal(safeAppLink(7), null)
})

test('cachedFileName keeps Arabic names and the extension, and removes path characters', () => {
  assert.equal(cachedFileName('تعميم العيد.pdf'), 'تعميم العيد.pdf')
  assert.equal(cachedFileName('../../etc/pass:wd?.pdf'), '_.._etc_pass_wd_.pdf')
  assert.equal(cachedFileName(''), 'file')
  assert.equal(cachedFileName('...'), 'file')
})

test('cachedFileName shortens very long names without losing the extension', () => {
  const name = cachedFileName(`${'a'.repeat(300)}.docx`)
  assert.equal(name.length, 80)
  assert.ok(name.endsWith('.docx'))
})

test('fitWithin shrinks large photos and keeps the proportions', () => {
  assert.deepEqual(fitWithin(4000, 3000, 1024), { width: 1024, height: 768 })
  assert.deepEqual(fitWithin(3000, 4000, 1024), { width: 768, height: 1024 })
})

test('fitWithin never enlarges a small photo', () => {
  assert.deepEqual(fitWithin(300, 200, 1024), { width: 300, height: 200 })
})

test('chunk splits a list into batches', () => {
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]])
  assert.deepEqual(chunk([], 500), [])
})

test('isDeadTokenError is true only when Firebase says the token is gone', () => {
  assert.equal(isDeadTokenError('messaging/registration-token-not-registered'), true)
  assert.equal(isDeadTokenError('messaging/invalid-registration-token'), true)
  assert.equal(isDeadTokenError('messaging/internal-error'), false)
  assert.equal(isDeadTokenError('messaging/invalid-argument'), false) // can be our payload, not the token
  assert.equal(isDeadTokenError(undefined), false)
})

test('oldestActiveTokenDate is one session lifetime ago', () => {
  const now = new Date('2026-11-26T12:00:00Z')
  assert.equal(oldestActiveTokenDate(now, 60 * 60 * 24 * 30).toISOString(), '2026-10-27T12:00:00.000Z')
})

test('needsLightStatusIcons only when a dark screen reaches under the status bar', () => {
  assert.equal(needsLightStatusIcons(true, 47), true)
  assert.equal(needsLightStatusIcons(true, 0), false) // padded by Android: the strip behind the icons is white
  assert.equal(needsLightStatusIcons(false, 47), false)
  assert.equal(needsLightStatusIcons(false, 0), false)
})

test('the app config adds the same user agent suffix the server looks for', () => {
  const config = readFileSync(new URL('../capacitor.config.ts', import.meta.url), 'utf8')
  assert.ok(config.includes(`appendUserAgent: '${NATIVE_UA_TAG}'`))
})

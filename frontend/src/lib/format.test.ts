import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addDays, formatDay, isIsoDate, readQueryDate } from './format.ts'

test('a missing date uses the default without showing a warning', () => {
  assert.deepEqual(readQueryDate(null), { date: null, invalidDate: false })
})

test('invalid date parameters are rejected, including dates JavaScript would roll over', () => {
  for (const date of ['', 'not-a-date', '2026-2-03', '2026-02-30', '1900-02-29', '2026-13-01', '0000-01-01']) {
    assert.deepEqual(readQueryDate(date), { date: null, invalidDate: true }, date)
  }
})

test('valid leap days and four-digit years are accepted', () => {
  for (const date of ['2024-02-29', '2000-02-29', '0001-01-01', '9999-12-31']) {
    assert.deepEqual(readQueryDate(date), { date, invalidDate: false })
  }
})

test('date stepping and formatting keep the same calendar day', () => {
  assert.equal(addDays('2024-02-29', 1), '2024-03-01')
  assert.equal(addDays('2024-03-01', -1), '2024-02-29')
  assert.equal(formatDay('2024-02-29'), 'Thu 29 Feb')
  assert.equal(isIsoDate(addDays('0001-01-01', -1)), false)
  assert.equal(isIsoDate(addDays('9999-12-31', 1)), false)
})

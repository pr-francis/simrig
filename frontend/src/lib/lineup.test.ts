import assert from 'node:assert/strict'
import { test } from 'node:test'
import { leadWith, startingOrder } from './lineup.ts'

test('the grid starts in the order of the cars table', () => {
  assert.deepEqual(startingOrder(4), [0, 1, 2, 3])
})

test('the car that takes the lead pushes the old leader to second and the rest back', () => {
  assert.deepEqual(leadWith([0, 1, 2, 3, 4], 3), [3, 0, 1, 2, 4])
})

test('taking the lead twice in a row, the first leader stays second', () => {
  assert.deepEqual(leadWith(leadWith([0, 1, 2, 3], 2), 3), [3, 2, 0, 1])
})

test('the leader leading again changes nothing, and an unknown car is ignored', () => {
  assert.deepEqual(leadWith([2, 0, 1], 2), [2, 0, 1])
  assert.deepEqual(leadWith([2, 0, 1], 9), [2, 0, 1])
})

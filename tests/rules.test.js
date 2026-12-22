import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { beatError, overlap, makeGround, rowForDate } from '../src/rules.js'

const market = JSON.parse(readFileSync(new URL('../public/data/market.json', import.meta.url)))
const bytes = new Uint8Array(readFileSync(new URL('../public/data/terrain.bin', import.meta.url)))

test('an early press is measured to the next beat', () => {
  assert.equal(beatError(950, 1000), 50)
  assert.equal(beatError(50, 1000), 50)
  assert.equal(beatError(500, 1000), 500)
})
test('overlap is shared over total', () => {
  assert.equal(overlap([1, 1, 0], [0, 1, 1]), 1 / 3)
  assert.equal(overlap([0], [0]), 0)
})
test('terrain covers every lane and date', () => {
  assert.equal(bytes.length, market.lanes.length * market.dates.length)
  assert.equal(market.lanes.length, 102)
  const g = makeGround(bytes, 102, market.vmax)
  for (let z = 0; z > -g.length; z -= 37) for (let x = -560; x < 560; x += 23) assert.ok(g.height(x, z) >= 0)
})
test('ground is sea before a company lists', () => {
  const l = market.lanes.indexOf('META'), g = makeGround(bytes, 102, market.vmax)
  assert.equal(bytes[l], 0)
  assert.ok(bytes[rowForDate(market.dates, '2015-01-01') * g.lanes + l] > 0)
})
test('answers in the guessing game are not lopsided', () => {
  assert.equal(market.games.filter(q => q.stock > q.avg).length, market.games.length / 2)
})

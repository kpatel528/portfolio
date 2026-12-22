import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ADVERTS, reached, beatError, beatScore, guessScore, overlap } from '../src/rules.js'
const json = p => JSON.parse(readFileSync(new URL('../public/' + p, import.meta.url)))
const market = json('data/market.json'), places = json('aspiring/places.json')

test('an early press is measured to the next beat', () => {
  assert.equal(beatError(950, 1000), 50); assert.equal(beatError(50, 1000), 50); assert.equal(beatError(500, 1000), 500)
})
test('overlap is shared over total', () => {
  assert.equal(overlap([1, 1, 0], [0, 1, 1]), 1 / 3); assert.equal(overlap([0], [0]), 0)
})
test('the market chart has one value for every date', () => {
  assert.equal(market.dates.length, market.swing.length)
  assert.ok(market.swing.every(v => v > 0 && v < 300))
})
test('answers in the guessing game are not lopsided', () => {
  assert.equal(market.games.filter(q => q.stock > q.avg).length, market.games.length / 2)
})
test('named peaks are at their real heights', () => {
  const h = n => places.find(p => p.name === n).h
  assert.ok(Math.abs(h('Mount Aspiring') - 3033) < 60); assert.ok(Math.abs(h('Popes Nose') - 2700) < 60); assert.ok(Math.abs(h('Mount Avalanche') - 2606) < 60)
})
test('a place counts once you are within 500 metres', () => {
  assert.ok(reached({ x: 0, z: 0 }, 3, 3)); assert.ok(!reached({ x: 0, z: 0 }, 4, 4))
})
test('half the adverts are worth keeping', () => {
  assert.equal(ADVERTS.length, 10); assert.equal(ADVERTS.filter(a => a.keep).length, 5)
})
test('scores run from 0 to 100, and mashing the button does not win', () => {
  assert.equal(beatScore(10, 10, 10), 100); assert.equal(beatScore(5, 5, 10), 50); assert.equal(beatScore(10, 40, 10), 25)
  assert.equal(guessScore(3, 5), 60); assert.equal(guessScore(0, 5), 0)
})

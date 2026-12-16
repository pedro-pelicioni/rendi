import assert from 'node:assert/strict'
import { test } from 'node:test'

import { explored, nextRegion, REGIONS, regionStatus } from '../src/features/map/data-access/map-logic'

const region = (id: string) => REGIONS.find((item) => item.id === id)!

test('a new player sees the home regions open and the risky ones shut until later levels', () => {
  const start = { level: 1, profile: 'steady' as const }
  assert.equal(regionStatus(region('keep'), start).playable, true)
  assert.equal(regionStatus(region('shore'), start).playable, true)
  assert.equal(regionStatus(region('radar'), start).playable, true)
  assert.equal(regionStatus(region('highlands'), start).locked, true)
  assert.equal(regionStatus(region('peaks'), start).note, 'Opens at level 4.')
  assert.deepEqual(explored(1, 'steady'), { open: 5, total: 7 })
  assert.equal(nextRegion(1)?.id, 'highlands')
  assert.equal(nextRegion(9), null)
})

test('a class skips the risks it does not take, and says so instead of locking', () => {
  const steady = regionStatus(region('highlands'), { level: 6, profile: 'steady' })
  assert.equal(steady.locked, false)
  assert.equal(steady.playable, false)
  assert.match(steady.note ?? '', /^Steady explorers skip this region/)
  assert.equal(regionStatus(region('highlands'), { level: 6, profile: 'balanced' }).playable, true)
  assert.equal(regionStatus(region('peaks'), { level: 6, profile: 'balanced' }).playable, false)
  assert.equal(regionStatus(region('peaks'), { level: 6, profile: 'bold' }).playable, true)
  assert.deepEqual(explored(6, 'bold'), { open: 7, total: 7 })
  // With no profile yet, the regions open by level and the panel asks for the profile.
  assert.equal(regionStatus(region('peaks'), { level: 6, profile: null }).playable, true)
})

test('every landmark sits on the map art', () => {
  for (const item of REGIONS) {
    assert.ok(item.x > 0 && item.x < 1 && item.y > 0 && item.y < 1, item.id)
  }
  assert.equal(new Set(REGIONS.map((item) => item.id)).size, REGIONS.length)
})

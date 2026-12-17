import assert from 'node:assert/strict'
import { test } from 'node:test'

import { unjoined } from '../src/features/shared/ui/theme'
import { checkSvg, chestSvg, flameSvg, pixelSvg } from '../src/features/widgets/pixel-art'

test('a sprite becomes one rectangle per run of blocks, and dots stay empty', () => {
  const svg = pixelSvg(['AAB.', '.BBB'], { A: '#111111', B: '#222222' })
  assert.match(svg, /viewBox="0 0 4 2"/)
  assert.match(svg, /shape-rendering="crispEdges"/)
  const rects = svg.match(/<rect /g) ?? []
  assert.equal(rects.length, 3)
  assert.match(svg, /<rect x="0" y="0" width="2" height="1" fill="#111111"\/>/)
  assert.match(svg, /<rect x="1" y="1" width="3" height="1" fill="#222222"\/>/)
})

test('every widget sprite is a whole picture with its own colors', () => {
  for (const svg of [
    chestSvg('ready'),
    chestSvg('open'),
    chestSvg('locked'),
    flameSvg(true),
    flameSvg(false),
    checkSvg(),
  ]) {
    assert.match(svg, /^<svg [^>]+>(<rect [^>]+\/>)+<\/svg>$/)
    assert.doesNotMatch(svg, /undefined/)
  }
  // A cold streak's flame is grey, a lit one is the accent.
  assert.match(flameSvg(true), /#FF8A1F/)
  assert.doesNotMatch(flameSvg(false), /#FF8A1F/)
  // The ready chest is the one with the gold lock.
  assert.match(chestSvg('ready'), /#FFD25A/)
  assert.doesNotMatch(chestSvg('locked'), /#FFD25A/)
})

test('"fi" and "fl" are kept apart for the pixel face, and nothing else changes', () => {
  assert.equal(unjoined('Sign your first buy'), 'Sign your f\u200Cirst buy')
  assert.equal(unjoined('Profile flame'), 'Prof\u200Cile f\u200Clame')
  assert.equal(unjoined('Forge Hills'), 'Forge Hills')
  assert.equal(unjoined('Sign your first buy').replace(/\u200C/g, ''), 'Sign your first buy')
})

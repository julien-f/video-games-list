import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

import { parseList, readLists } from './played-games.mjs'
import { addLinks, updateReadme } from './update-readme.mjs'

test('les ancres suivent celles de GitHub', () => {
  const content = "# 2026\n\n## Piece by Piece\n\n## Piece by Piece\n\n## Bō: No I'm - 1+2\n"
  assert.deepEqual(addLinks(parseList('2026.md', content)).map(e => e.link), [
    '2026.md#piece-by-piece',
    '2026.md#piece-by-piece-1',
    '2026.md#bō-no-im---12',
  ])
})

test('le README est à jour', () => {
  const readme = readFileSync(join(import.meta.dirname, '..', 'README.md'), 'utf8')
  assert.equal(readme, updateReadme(readme, readLists()), 'lancer node outil/update-readme.mjs')
})

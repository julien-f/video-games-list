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

test('remplace la partie générée, sans les sections vides', () => {
  const lists = [...parseList('2023.md', '- Tunic (20h) ⭐'), ...parseList('2026.md', '# 2026\n\n## Hades\n\n⭐ _deuxième fois_\n')]
  const [start, end] = ['<!-- Généré par `node outil/update-readme.mjs`, ne pas modifier -->', '<!-- Fin de la partie générée -->']
  assert.equal(updateReadme(`[2026](2026.md) (9 jeux)\n${start}\nvieux\n${end}\naprès`, lists), `[2026](2026.md) (1 jeu)
${start}

## Coups de cœur

- **2026** : [Hades](2026.md#hades)
- **2023** : [Tunic](2023.md)
- [Favoris d'avant 2022](avant-2022.md)

${end}
après`)
})

test('le README est à jour', () => {
  const readme = readFileSync(join(import.meta.dirname, '..', 'README.md'), 'utf8')
  assert.equal(readme, updateReadme(readme, readLists()), 'lancer node outil/update-readme.mjs')
})

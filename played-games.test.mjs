import assert from 'node:assert/strict'
import { test } from 'node:test'

import { compare, hints, parseIgnored, parseList, playedGames, playshelfGames, steamGames } from './played-games.mjs'

const compareNames = (content, games) => {
  const { missing, unsure } = compare(
    games.map(g => ({ ...g, lastPlayed: new Date(2026, 5) })),
    parseList('2026.md', content),
  )
  return { missing: missing.map(g => g.name), unsure: unsure.map(g => g.name) }
}

test('reconnaît un jeu par lien Steam, titre ou titre Wikipédia', () => {
  const content = `1. [Marsupilami : Le Secret](https://store.steampowered.com/app/1586700/X/) (en cours)
   - [Absent](https://store.steampowered.com/app/3/) cité dans une note
1. [God of War: Ragnarock](https://en.wikipedia.org/wiki/God_of_War_Ragnar%C3%B6k)
1. [The Hex](https://en.wikipedia.org/wiki/The_Hex_(video_game))
- Death's Door (2022-06-06) (20h51)`
  const games = [
    { appid: 1586700, name: 'MARSUPILAMI - HOOBADVENTURE' },
    { appid: 1, name: 'God of War Ragnarök' },
    { appid: 2, name: 'The Hex' },
    { appid: 4, name: 'Death’s Door™' },
    { appid: 3, name: 'Absent' },
  ]
  assert.deepEqual(compareNames(content, games), { missing: ['Absent'], unsure: [] })
})

test('met à part les éditions et les suites', () => {
  const games = [
    { appid: 1, name: 'Sea of Stars: Sunset Edition' },
    { appid: 2, name: 'Seasons' },
  ]
  assert.deepEqual(compareNames('- Sea of Stars\n- Sea', games), {
    missing: ['Seasons'],
    unsure: ['Sea of Stars: Sunset Edition'],
  })
})

test("signale un jeu rejoué s'il n'est pas dans l'année de la dernière partie", () => {
  const entries = [...parseList('2024.md', '- Tunic\n- Hades'), ...parseList('2026.md', '- Hades')]
  const lastPlayed = new Date(2026, 5)
  const games = [{ appid: 1, name: 'TUNIC', lastPlayed }, { appid: 2, name: 'Hades', lastPlayed }]
  const { missing, unsure, replayed } = compare(games, entries)
  assert.deepEqual([missing, unsure], [[], []])
  assert.deepEqual(replayed.map(g => [g.name, g.files]), [['TUNIC', ['2024.md']]])
})

test('ignore les envies des archives', () => {
  const content = '# Top games\n\n- Celeste\n\n# Wanted\n\n- Prey'
  const games = [{ appid: 1, name: 'Celeste' }, { appid: 2, name: 'Prey' }]
  assert.deepEqual(compareNames(content, games), { missing: ['Prey'], unsure: [] })
})

test('lit les jeux ignorés, avec ou sans raison', () => {
  const content = '# commentaire\n\n1 Jeu A (démo)\n2 Jeu B\n'
  assert.deepEqual([...parseIgnored(content)], [[1, 'Jeu A'], [2, 'Jeu B']])
  assert.throws(() => parseIgnored('Jeu sans numéro'), /ligne invalide/)
})

test('filtre par date et temps de jeu, du plus ancien au plus récent', () => {
  const games = [
    { appid: 1, hours: 2, lastPlayed: new Date('2026-06-01') },
    { appid: 2, hours: 1, lastPlayed: new Date('2026-03-01') },
    { appid: 3, hours: 0.9, lastPlayed: new Date('2026-06-01') },
    { appid: 4, hours: 10, lastPlayed: new Date('2025-06-01') },
    { appid: 5, hours: 10, lastPlayed: undefined },
  ]
  const options = { since: new Date('2026-01-01'), minHours: 1 }
  assert.deepEqual(playedGames(games, options).map(g => g.appid), [2, 1])
})

test('lit les parties Steam, jeux empruntés compris', () => {
  const sessions = {
    games: [
      { appid: 1, playtime_forever: 90, first_playtime: 1000, last_playtime: 2000 },
      { appid: 2, playtime_forever: 60, first_playtime: 0, last_playtime: 3000 },
    ],
  }
  assert.deepEqual(steamGames(sessions, { games: [{ appid: 1, name: 'A' }, { appid: 3, name: 'C' }] }), [
    { appid: 1, name: 'A', hours: 1.5, firstPlayed: new Date(1e6), lastPlayed: new Date(2e6) },
    { appid: 2, name: undefined, hours: 1, firstPlayed: undefined, lastPlayed: new Date(3e6) },
  ])
})

test('donne des indices sur le début, la sortie et la fin', () => {
  const game = { hours: 6, firstPlayed: new Date(2025, 5), lastPlayed: new Date(2026, 5) }
  const details = { meta: { type: 'game', releaseDate: 'Oct 22, 2019' }, hltb: { main: 5.5 } }
  assert.equal(hints(game, details), 'commencé en 2025 ; sortie : Oct 22, 2019 ; histoire : 5.5 h, peut-être terminé')
  assert.equal(hints({ ...game, hours: 5, firstPlayed: game.lastPlayed }, details), 'sortie : Oct 22, 2019 ; histoire : 5.5 h')
  assert.equal(hints({ ...game, firstPlayed: undefined }, { meta: { type: 'demo' }, hltb: null }), 'demo')
  assert.equal(hints({ ...game, firstPlayed: undefined }, undefined), '')
})

test('échoue si une réponse est vide ou a changé de forme', () => {
  assert.throws(() => playshelfGames({ games: [], playtime: {}, lastPlayed: {} }, 'me'), /inattendue/)
  assert.throws(() => playshelfGames({ games: [{ appid: 1, name: 'A' }], playtime: {}, lastPlayed: {} }, 'me'), /jeu 1/)
  assert.throws(() => steamGames({}, { games: [] }), /inattendue/)
  assert.throws(() => steamGames({ games: [{ appid: 1 }] }, { games: [] }), /jeu 1/)
})

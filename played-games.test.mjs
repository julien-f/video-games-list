import assert from 'node:assert/strict'
import { test } from 'node:test'

import { compare, parseList, playedGames } from './played-games.mjs'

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

test('filtre par date et temps de jeu, du plus ancien au plus récent', () => {
  const at = day => Date.parse(`${day}T12:00Z`) / 1000
  const data = {
    games: [1, 2, 3, 4].map(appid => ({ appid, name: `Jeu ${appid}` })),
    playtime: { 1: { me: 120 }, 2: { me: 60 }, 3: { me: 59 }, 4: { me: 600 } },
    lastPlayed: { 1: { me: at('2026-06-01') }, 2: { me: at('2026-03-01') }, 3: { me: at('2026-06-01') }, 4: { me: at('2025-06-01') } },
  }
  const options = { since: new Date('2026-01-01'), minHours: 1 }
  assert.deepEqual(playedGames(data, 'me', options).map(g => g.appid), [2, 1])
})

test('échoue si la réponse est vide ou a changé de forme', () => {
  const options = { since: new Date(0), minHours: 0 }
  assert.throws(() => playedGames({ games: [], playtime: {}, lastPlayed: {} }, 'me', options), /inattendue/)
  assert.throws(() => playedGames({ games: [{ appid: 1, name: 'A' }], playtime: {}, lastPlayed: {} }, 'me', options), /jeu 1/)
})

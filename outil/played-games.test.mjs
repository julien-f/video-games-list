import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  compare,
  format,
  hints,
  isIgnored,
  parseIgnored,
  parseList,
  playedGames,
  playstationGames,
  playshelfGames,
  setEnv,
  steamGames,
  switchGames,
  xboxGames,
  xboxHours,
} from './played-games.mjs'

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

test('lit un jeu par titre, sans prendre les impressions pour des jeux', () => {
  const content = `# 2026

## [The Hex](https://en.wikipedia.org/wiki/The_Hex_(video_game)), Chapter 1

⭐ ([Origami](https://youtu.be/x)) _en cours, Xbox_

- [Absent](https://store.steampowered.com/app/3/) en pause

## Tunic

1. pas _en cours_
`
  const pick = e => [e.title, e.heading, e.playing, e.paused, e.starred]
  assert.deepEqual(parseList('2026.md', content).map(pick), [
    ['The Hex', 'The Hex, Chapter 1', true, false, true],
    ['Tunic', 'Tunic', false, false, false],
  ])
  assert.throws(() => parseList('2026.md', content.slice(1)), /doit commencer/)
  assert.deepEqual(parseList('avant-2022.md', '# Avant\n\n## NDS\n\n- Zelda (en pause)').map(e => [e.title, e.paused]), [['Zelda', true]])
})

test('compare par titre un jeu sans appid', () => {
  const games = [
    { id: 'xbox:1', name: 'CloverPit' },
    { id: 'xbox:2', name: 'Halo' },
    { id: 'xbox:3', name: 'Hellblade II: Senua’s Saga' },
  ]
  assert.deepEqual(compareNames("1. Clover Pit (en cours, Xbox)\n1. Senua's Saga: Hellblade II", games), { missing: ['Halo'], unsure: [] })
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

test('lit les jeux ignorés, avec ou sans raison', () => {
  const content = '# commentaire\n\nsteam:1 Jeu A (démo)\nsteam:2 Jeu B\nswitch:01AB 2026-06-01 Jeu C\n'
  assert.deepEqual([...parseIgnored(content)], [
    ['steam:1', { name: 'Jeu A', until: undefined }],
    ['steam:2', { name: 'Jeu B', until: undefined }],
    ['switch:01ab', { name: 'Jeu C', until: '2026-06-01' }],
  ])
  assert.throws(() => parseIgnored('Jeu sans numéro'), /ligne invalide/)
})

test('un jeu ignoré avec une date revient s\'il est rejoué', () => {
  const ignored = parseIgnored('steam:1 Jeu A\nsteam:2 2026-06-01 Jeu B')
  const on = (appid, day) => isIgnored(ignored, { appid, lastPlayed: new Date(2026, 5, day, 20) })
  assert.deepEqual([on(1, 2), on(2, 1), on(2, 2), on(3, 1)], [true, true, false, false])
})

test('filtre par date et temps de jeu, du plus ancien au plus récent', () => {
  const games = [
    { appid: 1, hours: 2, lastPlayed: new Date('2026-06-01') },
    { appid: 2, hours: 1, lastPlayed: new Date('2026-03-01') },
    { appid: 3, hours: 0.9, lastPlayed: new Date('2026-06-01') },
    { appid: 4, hours: 10, lastPlayed: new Date('2025-06-01') },
    { appid: 5, hours: 10, lastPlayed: undefined },
    { appid: 6, hours: undefined, lastPlayed: new Date('2026-07-01') },
  ]
  const options = { since: new Date('2026-01-01'), minHours: 1 }
  assert.deepEqual(playedGames(games, options).map(g => g.appid), [2, 1, 6])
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

test('lit les jeux Xbox sans les jeux PC quelconques', () => {
  const title = (titleId, devices, titleHistory = { lastTimePlayed: '2026-12-18T18:36:53.2005124Z' }) => ({
    titleId, name: `Jeu ${titleId}`, type: 'Game', devices, titleHistory,
  })
  const titles = [title('1', ['XboxSeries']), title('2', ['PC']), title('3', ['Win32']), title('4', ['XboxOne'], null)]
  const { games, pcOnly } = xboxGames(titles)
  assert.deepEqual([games.map(g => g.id), pcOnly.map(g => g.id)], [['xbox:1', 'xbox:2'], ['xbox:3']])
  assert.throws(() => xboxGames([title('1', ['PC'], { lastTimePlayed: 'hier' })]), /date inattendue/)
  assert.throws(() => xboxGames([]), /inattendue/)

  const stats = [{ titleid: '1', name: 'MinutesPlayed', value: '90' }, { titleid: '2', name: 'MinutesPlayed' }]
  assert.deepEqual([...xboxHours({ statlistscollection: [{ stats }] })], [['1', 1.5]])
})

test('lit et affiche les jeux Switch', () => {
  const history = {
    titleId: '0100AB', titleName: 'Jeu', totalPlayedMinutes: 90,
    firstPlayedAt: '2025-06-01T12:00:00Z', lastPlayedAt: '2026-06-01T12:00:00Z',
  }
  const [game] = switchGames({ playHistories: [history] })
  assert.equal(format(game), '2026-06-01    1.5 h  ## Jeu  — Switch ; commencé en 2025 ; switch:0100ab')
  assert.match(format({ ...game, hours: undefined }), / {5}\? h/)
  assert.throws(() => switchGames({ playHistories: [{ ...history, lastPlayedAt: 1780000000 }] }), /date inattendue/)
  assert.throws(() => switchGames({}), /inattendue/)
})

test('lit les jeux PlayStation sans les jeux PC', () => {
  const title = (titleId, playDuration, category = 'ps4_game') => ({
    titleId, name: 'Jeu', category, playDuration,
    firstPlayedDateTime: '2020-06-01T12:00:00Z', lastPlayedDateTime: '2021-06-01T12:00:00.5Z',
  })
  const games = playstationGames([
    title('CUSA1_00', 'PT228H30M'), title('PPSA2_00', 'PT45M', 'unknown'), title('CUSA3_00', 'PT36S'), title('X', 'PT1H', 'pspc_game'),
  ])
  assert.deepEqual(games.map(g => [g.id, g.hours]), [['psn:cusa1_00', 228.5], ['psn:ppsa2_00', 0.75], ['psn:cusa3_00', 0.01]])
  assert.ok(isIgnored(parseIgnored('psn:CUSA1_00 Jeu'), games[0]))
  assert.throws(() => playstationGames([title('CUSA1_00', '12 h')]), /durée inattendue/)
  assert.throws(() => playstationGames([]), /inattendue/)
})

test('écrit le jeton sans toucher aux autres lignes', () => {
  assert.equal(setEnv('A=1', 'T', 'x'), 'A=1\nT=x\n')
  assert.equal(setEnv('T=vieux\nA=1\n\nB=2\n', 'T', 'x'), 'A=1\n\nB=2\nT=x\n')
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

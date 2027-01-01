#!/usr/bin/env node
// Liste les jeux Steam joués récemment et absents des listes, d'après Playshelf. Ne modifie aucun fichier.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'

const API = 'https://steam.isonoe.net/api/common-games?refresh=1'
const NOT_PLAYED_FILES = new Set(['CLAUDE.md', 'README.md', 'wishlist.md'])
const NOT_PLAYED_SECTION = /^#+ *(wanted|todo)\b/i

const words = title =>
  title
    .replace(/[™®©]/g, '')
    .normalize('NFKD')
    .replace(/[\p{M}'’]/gu, '')
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? []

// Les entrées de premier niveau d'un fichier : leurs titres possibles et leur appid Steam éventuel.
export function parseList(file, content) {
  const entries = []
  let played = true
  for (const line of content.split('\n')) {
    if (line.startsWith('#')) played = !NOT_PLAYED_SECTION.test(line)
    const text = line.match(/^(?:-|\d+\.)\s+(.+)/)?.[1]
    if (!played || text === undefined) continue

    const title = text.match(/^\[([^\]]+)\]/)?.[1] ?? text.replace(/ \(.*/, '')
    const titles = [title]
    // Le titre Wikipédia rattrape les titres traduits ou mal orthographiés.
    const slug = text.match(/wikipedia\.org\/wiki\/([^\s#]+)\)/)?.[1]
    if (slug !== undefined) titles.push(decodeURIComponent(slug).replace(/_\(.*/, '').replaceAll('_', ' '))

    const appid = text.match(/store\.steampowered\.com\/app\/(\d+)/)?.[1]
    entries.push({ file, title, appid: appid && Number(appid), keys: titles.map(t => words(t).join(' ')) })
  }
  return entries
}

// `missing` : rien de ressemblant dans les listes ; `unsure` : un titre commence par l'autre (édition, suite, DLC) ;
// `replayed` : listé, mais pas dans le fichier de l'année de la dernière partie.
export function compare(games, entries) {
  const missing = []
  const unsure = []
  const replayed = []
  for (const game of games) {
    const key = words(game.name).join(' ')
    const listed = entries.filter(e => e.appid === game.appid || e.keys.includes(key))
    if (listed.length > 0) {
      const files = [...new Set(listed.map(e => e.file))]
      if (!files.includes(`${game.lastPlayed.getFullYear()}.md`)) replayed.push({ ...game, files })
      continue
    }
    const similar = entries.find(e => e.keys.some(k => k && (key.startsWith(k + ' ') || k.startsWith(key + ' '))))
    if (similar) unsure.push({ ...game, similar })
    else missing.push(game)
  }
  return { missing, unsure, replayed }
}

// L'API n'a pas de contrat stable : mieux vaut échouer que de conclure « rien à ajouter ».
export function playedGames(data, steamId, { since, minHours }) {
  if (!Array.isArray(data?.games) || data.games.length === 0 || !data.playtime || !data.lastPlayed) {
    throw new Error('réponse inattendue de Playshelf : bibliothèque vide ou format changé')
  }
  return data.games
    .map(({ appid, name }) => {
      const minutes = data.playtime[appid]?.[steamId]
      const last = data.lastPlayed[appid]?.[steamId]
      if (typeof name !== 'string' || typeof minutes !== 'number' || typeof last !== 'number') {
        throw new Error(`réponse inattendue de Playshelf pour le jeu ${appid}`)
      }
      return { appid, name, hours: minutes / 60, lastPlayed: new Date(last * 1000) }
    })
    .filter(g => g.hours > 0 && g.hours >= minHours && g.lastPlayed >= since)
    .sort((a, b) => a.lastPlayed - b.lastPlayed)
}

async function fetchLibrary(steamId) {
  const res = await fetch(API, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ members: [steamId] }),
    signal: AbortSignal.timeout(60_000),
  })
  if (!res.ok) throw new Error(`Playshelf a répondu ${res.status} : ${(await res.text()).slice(0, 300)}`)
  return res.json()
}

const isoDate = date => date.toLocaleDateString('sv')

function oneYearAgo() {
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  date.setFullYear(date.getFullYear() - 1)
  return date
}

const format = ({ appid, name, hours, lastPlayed }) =>
  `${isoDate(lastPlayed)} ${hours.toFixed(1).padStart(6)} h  1. [${name}](https://store.steampowered.com/app/${appid}/)`

async function main() {
  const { values } = parseArgs({
    options: { since: { type: 'string' }, 'min-hours': { type: 'string', default: '1' } },
  })
  const since = values.since === undefined ? oneYearAgo() : new Date(`${values.since}T00:00`)
  const minHours = Number(values['min-hours'])
  if (Number.isNaN(since.getTime())) throw new Error('--since attend une date AAAA-MM-JJ')
  if (Number.isNaN(minHours)) throw new Error('--min-hours attend un nombre')

  const dir = import.meta.dirname
  const envFile = join(dir, '.env')
  if (existsSync(envFile)) process.loadEnvFile(envFile)
  const steamId = process.env.STEAM_ID
  if (!/^\d{17}$/.test(steamId ?? '')) throw new Error('STEAM_ID (17 chiffres) manque : le définir dans .env')

  const entries = readdirSync(dir)
    .filter(f => f.endsWith('.md') && !NOT_PLAYED_FILES.has(f))
    .flatMap(f => parseList(f, readFileSync(join(dir, f), 'utf8')))
  const games = playedGames(await fetchLibrary(steamId), steamId, { since, minHours })
  const { missing, unsure, replayed } = compare(games, entries)

  console.log(`${games.length} jeux joués depuis le ${isoDate(since)}, ${minHours} h ou plus au total`)
  console.log(`\nAbsents des listes : ${missing.length}`)
  for (const game of missing) console.log(format(game))
  console.log(`\nPeut-être déjà listés : ${unsure.length}`)
  for (const game of unsure) console.log(`${format(game)}  ≈ ${game.similar.title} (${game.similar.file})`)
  console.log(`\nRejoués, listés ailleurs que dans l'année de la dernière partie : ${replayed.length}`)
  for (const game of replayed) console.log(`${format(game)}  (${game.files.join(', ')})`)
}

if (import.meta.main) {
  main().catch(error => {
    console.error(`Erreur : ${error.message}`)
    process.exitCode = 1
  })
}

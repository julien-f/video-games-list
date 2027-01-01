#!/usr/bin/env node
// Liste les jeux Steam joués récemment et absents des listes, d'après Steam et Playshelf. Ne modifie aucun fichier.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'

const PLAYSHELF = 'https://steam.isonoe.net/api'
const STEAM = 'https://api.steampowered.com/IPlayerService'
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

// Une ligne par jeu, `<appid> <nom> (<raison>)` ; une ligne mal formée échoue plutôt que d'être sautée.
export function parseIgnored(content) {
  const ignored = new Map()
  for (const line of content.split('\n')) {
    if (line.trim() === '' || line.startsWith('#')) continue
    const [, appid, name] = line.match(/^(\d+)\s+(.+?)(?:\s+\([^()]*\))?\s*$/) ?? []
    if (appid === undefined) throw new Error(`ligne invalide dans ignored-games.txt : ${line}`)
    ignored.set(Number(appid), name)
  }
  return ignored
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

const toDate = seconds => (seconds > 0 ? new Date(seconds * 1000) : undefined)

// Aucune des deux API n'a de contrat stable : mieux vaut échouer que de conclure « rien à ajouter ».
export function playshelfGames(data, steamId) {
  if (!Array.isArray(data?.games) || data.games.length === 0 || !data.playtime || !data.lastPlayed) {
    throw new Error('réponse inattendue de Playshelf : bibliothèque vide ou format changé')
  }
  return data.games.map(({ appid, name }) => {
    const minutes = data.playtime[appid]?.[steamId]
    const last = data.lastPlayed[appid]?.[steamId]
    if (typeof name !== 'string' || typeof minutes !== 'number' || typeof last !== 'number') {
      throw new Error(`réponse inattendue de Playshelf pour le jeu ${appid}`)
    }
    return { appid, name, hours: minutes / 60, lastPlayed: toDate(last) }
  })
}

// Les parties couvrent aussi les jeux empruntés, absents de la bibliothèque : ceux-là n'ont pas de nom.
export function steamGames(sessions, owned) {
  if (!Array.isArray(sessions?.games) || sessions.games.length === 0 || !Array.isArray(owned?.games)) {
    throw new Error('réponse inattendue de Steam : aucune partie ou format changé')
  }
  const names = new Map(owned.games.map(g => [g.appid, g.name]))
  return sessions.games.map(({ appid, playtime_forever: minutes, first_playtime: first, last_playtime: last }) => {
    if (typeof minutes !== 'number' || typeof last !== 'number') {
      throw new Error(`réponse inattendue de Steam pour le jeu ${appid}`)
    }
    return { appid, name: names.get(appid), hours: minutes / 60, firstPlayed: toDate(first), lastPlayed: toDate(last) }
  })
}

export const playedGames = (games, { since, minHours }) =>
  games
    .filter(g => g.hours > 0 && g.hours >= minHours && g.lastPlayed >= since)
    .sort((a, b) => a.lastPlayed - b.lastPlayed)

// Des indices pour rédiger l'entrée, jamais des certitudes.
export function hints({ hours, firstPlayed, lastPlayed }, details) {
  const { type, releaseDate } = details?.meta ?? {}
  const story = details?.hltb?.main
  const list = []
  if (type && type !== 'game') list.push(type)
  if (firstPlayed && firstPlayed.getFullYear() !== lastPlayed.getFullYear()) {
    list.push(`commencé en ${firstPlayed.getFullYear()}`)
  }
  if (releaseDate) list.push(`sortie : ${releaseDate}`)
  if (story > 0) list.push(`histoire : ${story} h${hours >= story ? ', peut-être terminé' : ''}`)
  return list.join(' ; ')
}

// Les messages d'erreur ne citent pas l'URL : elle peut contenir la clé Steam.
async function fetchJson(source, url, options) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(60_000) })
  if (!res.ok) throw new Error(`${source} a répondu ${res.status}`)
  return res.json()
}

async function fetchSteam(key, steamId) {
  const call = async (method, params) =>
    (await fetchJson('Steam', `${STEAM}/${method}/v1/?${new URLSearchParams({ key, ...params })}`)).response
  const [sessions, owned] = await Promise.all([
    call('ClientGetLastPlayedTimes', { min_last_played: 0 }),
    // Sans skip_unvetted_apps=0, Steam masque certains jeux possédés.
    call('GetOwnedGames', { steamid: steamId, include_appinfo: 1, include_played_free_games: 1, skip_unvetted_apps: 0 }),
  ])
  return steamGames(sessions, owned)
}

const fetchPlayshelf = async steamId =>
  playshelfGames(
    await fetchJson('Playshelf', `${PLAYSHELF}/common-games?refresh=1`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ members: [steamId] }),
    }),
    steamId,
  )

// ClientGetLastPlayedTimes n'est pas documenté : Playshelf prend le relais, sans dates de première partie.
async function fetchGames(key, steamId) {
  if (!key) {
    console.error('STEAM_API_KEY manque : ni premières parties, ni jeux empruntés')
    return fetchPlayshelf(steamId)
  }
  try {
    return await fetchSteam(key, steamId)
  } catch (error) {
    console.error(`${error.message} ; repli sur Playshelf : ni premières parties, ni jeux empruntés`)
    return fetchPlayshelf(steamId)
  }
}

// Ajoute les détails Playshelf, et le nom s'il manque ; un échec ne prive que des indices.
async function addDetails(games) {
  for (const game of games) {
    if (game.details) continue
    try {
      game.details = await fetchJson('Playshelf', `${PLAYSHELF}/game-details/${game.appid}`)
      // Une source en échec laisse des champs vides, à ne pas prendre pour une absence d'information.
      const { failed, refused, limited, meta } = game.details
      if (failed || refused || limited || !meta) console.error(`Détails incomplets pour le jeu ${game.appid}`)
    } catch (error) {
      console.error(`Pas de détails pour le jeu ${game.appid} : ${error.message}`)
    }
    game.name ??= game.details?.meta?.name ?? `Jeu ${game.appid}`
  }
}

const isoDate = date => date.toLocaleDateString('sv')

function oneYearAgo() {
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  date.setFullYear(date.getFullYear() - 1)
  return date
}

function format(game) {
  const { appid, name, hours, lastPlayed, details } = game
  const line = `${isoDate(lastPlayed)} ${hours.toFixed(1).padStart(6)} h  1. [${name}](https://store.steampowered.com/app/${appid}/)`
  const hint = hints(game, details)
  return hint ? `${line}  — ${hint}` : line
}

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
  const ignored = parseIgnored(readFileSync(join(dir, 'ignored-games.txt'), 'utf8'))
  const played = playedGames(await fetchGames(process.env.STEAM_API_KEY, steamId), { since, minHours })
  const games = played.filter(g => !ignored.has(g.appid))
  const skipped = played.filter(g => ignored.has(g.appid))
  await addDetails(games.filter(g => g.name === undefined))
  const { missing, unsure, replayed } = compare(games, entries)
  await addDetails([...missing, ...unsure, ...replayed])

  console.log(`${games.length} jeux joués depuis le ${isoDate(since)}, ${minHours} h ou plus au total`)
  console.log(`\nAbsents des listes : ${missing.length}`)
  for (const game of missing) console.log(format(game))
  console.log(`\nPeut-être déjà listés : ${unsure.length}`)
  for (const game of unsure) console.log(`${format(game)}  ≈ ${game.similar.title} (${game.similar.file})`)
  console.log(`\nRejoués, listés ailleurs que dans l'année de la dernière partie : ${replayed.length}`)
  for (const game of replayed) console.log(`${format(game)}  (${game.files.join(', ')})`)
  if (skipped.length > 0) {
    console.log(`\nIgnorés : ${skipped.length} (${skipped.map(g => ignored.get(g.appid)).join(', ')})`)
  }
}

if (import.meta.main) {
  main().catch(error => {
    console.error(`Erreur : ${error.message}`)
    process.exitCode = 1
  })
}

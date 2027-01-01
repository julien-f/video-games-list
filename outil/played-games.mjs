#!/usr/bin/env node
// Liste les jeux Steam, Xbox, Switch et PlayStation joués récemment et absents des listes. Ne modifie aucune liste.

import { createHash, randomBytes } from 'node:crypto'
import { chmodSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { parseArgs } from 'node:util'

const PLAYSHELF = 'https://steam.isonoe.net/api'
const STEAM = 'https://api.steampowered.com/IPlayerService'
const OPENXBL = 'https://xbl.io/api/v2/player'
const NINTENDO_ACCOUNTS = 'https://accounts.nintendo.com/connect/1.0.0'
const NINTENDO_HISTORY = 'https://app-api.znej.nintendo.com/api/v2.0/users/me/play_histories'
// L'identifiant de l'appli Nintendo Store, seule à lire l'historique de jeu.
const NINTENDO_CLIENT = '5c38e31cd085304b'
const NINTENDO_REDIRECT = `npf${NINTENDO_CLIENT}://auth`
const PLAYSTATION_AUTH = 'https://ca.account.sony.com/api/authz/v3/oauth'
const PLAYSTATION_GAMES = 'https://m.np.playstation.com/api/gamelist/v2/users/me/titles'
// L'identifiant public de l'appli PlayStation, le même pour tous.
const PLAYSTATION_CLIENT = '09515159-7237-4370-9b40-3806e67c0891'
const PLAYSTATION_BASIC = 'MDk1MTUxNTktNzIzNy00MzcwLTliNDAtMzgwNmU2N2MwODkxOnVjUGprYTV0bnRCMktxc1A='
const PLAYSTATION_REDIRECT = 'com.scee.psxandroid.scecompcall://redirect'
const ROOT = join(import.meta.dirname, '..')
const ENV_FILE = join(ROOT, '.env')
const NOT_PLAYED_FILES = new Set(['CLAUDE.md', 'README.md', 'wishlist.md'])

const words = title =>
  title
    .replace(/[™®©]/g, '')
    .normalize('NFKD')
    .replace(/[\p{M}'’]/gu, '')
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? []

// Les jeux de console portent un `id` ; ceux de Steam ont un `appid`.
const idOf = game => game.id ?? `steam:${game.appid}`

// Les boutiques collent parfois les mots (CloverPit) ou les inversent (Hellblade II: Senua's Saga).
const sortWords = key => key.split(' ').sort().join(' ')
const sameTitle = (a, b) => a.replaceAll(' ', '') === b.replaceAll(' ', '') || sortWords(a) === sortWords(b)

// Les jeux d'un fichier : un par titre `## ` sous un `# <année>`, sinon un par élément de liste de premier niveau.
export function parseList(file, content) {
  const byHeading = /^# \d{4}\s*\n/.test(content)
  if (!byHeading && /^## \[/m.test(content)) throw new Error(`${file} doit commencer par « # <année> »`)
  const entries = []
  const lines = content.split('\n')
  for (const [i, line] of lines.entries()) {
    const text = line.match(byHeading ? /^## (.+)/ : /^(?:-|\d+\.)\s+(.+)/)?.[1]
    if (text === undefined) continue

    const title = text.match(/^\[([^\]]+)\]/)?.[1] ?? text.replace(/ [(⭐].*/, '')
    const titles = [title]
    // Le titre Wikipédia rattrape les titres traduits ou mal orthographiés.
    const slug = text.match(/wikipedia\.org\/wiki\/([^\s#]+)\)/)?.[1]
    if (slug !== undefined) titles.push(decodeURIComponent(slug).replace(/_\(.*/, '').replaceAll('_', ' '))

    const appid = text.match(/store\.steampowered\.com\/app\/(\d+)/)?.[1]
    // La ligne d'infos suit le titre, sauf si c'est déjà une impression ou le jeu suivant.
    const info = byHeading ? (lines.slice(i + 1).find(l => l.trim() !== '')?.match(/^(?![-*] |\d+\. |#).*/)?.[0] ?? '') : text
    const notes = (info.replace(/\]\([^)]*\)/g, ']').match(byHeading ? /_[^_]+_/g : /\([^()]*\)/g) ?? []).join(' ')
    entries.push({
      file,
      title,
      heading: byHeading ? text.replace(/^\[([^\]]+)\]\((?:[^()]|\([^()]*\))*\)/, '$1') : undefined,
      playing: notes.includes('en cours'),
      paused: notes.includes('en pause'),
      starred: info.includes('⭐'),
      appid: appid && Number(appid),
      keys: titles.map(t => words(t).join(' ')),
    })
  }
  return entries
}

export const readLists = () =>
  readdirSync(ROOT)
    .filter(f => f.endsWith('.md') && !NOT_PLAYED_FILES.has(f))
    .flatMap(f => parseList(f, readFileSync(join(ROOT, f), 'utf8')))

// Une ligne par jeu, `<identifiant> [<dernière partie>] <nom> (<raison>)` ; une ligne mal formée échoue plutôt que d'être sautée.
export function parseIgnored(content) {
  const ignored = new Map()
  for (const line of content.split('\n')) {
    if (line.trim() === '' || line.startsWith('#')) continue
    const [, id, until, name] = line.match(/^((?:steam|xbox|switch|psn):\w+)\s+(?:(\d{4}-\d\d-\d\d)\s+)?(.+?)(?:\s+\([^()]*\))?\s*$/i) ?? []
    if (id === undefined) throw new Error(`ligne invalide dans ignored-games.txt : ${line}`)
    ignored.set(id.toLowerCase(), { name, until })
  }
  return ignored
}

// Un jeu ignoré avec une date revient s'il a été rejoué depuis ; sans date, il reste ignoré.
export function isIgnored(ignored, game) {
  const entry = ignored.get(idOf(game))
  return entry !== undefined && (entry.until === undefined || isoDate(game.lastPlayed) <= entry.until)
}

const isListedAs = (game, entry) => {
  const key = words(game.name ?? '').join(' ')
  return (entry.appid !== undefined && entry.appid === game.appid) || entry.keys.some(k => sameTitle(k, key))
}

// Les entrées _en cours_ sans partie depuis `before`, avec la dernière connue.
export const idleEntries = (entries, games, before) =>
  entries
    .filter(e => e.playing)
    .map(e => {
      const dates = games.filter(g => isListedAs(g, e)).map(g => g.lastPlayed)
      return { ...e, lastPlayed: dates.sort((a, b) => b - a)[0] }
    })
    .filter(e => e.lastPlayed === undefined || e.lastPlayed < before)

// `missing` : rien de ressemblant dans les listes ; `unsure` : un titre commence par l'autre (édition, suite, DLC) ;
// `replayed` : listé, mais pas dans le fichier de l'année de la dernière partie.
export function compare(games, entries) {
  const missing = []
  const unsure = []
  const replayed = []
  for (const game of games) {
    const key = words(game.name).join(' ')
    const listed = entries.filter(e => isListedAs(game, e))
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

// Aucune de ces API n'a de contrat stable : mieux vaut échouer que de conclure « rien à ajouter ».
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

// Une date illisible écarterait le jeu sans bruit.
function parseDate(source, value) {
  const date = new Date(value)
  if (typeof value !== 'string' || Number.isNaN(date.getTime())) throw new Error(`date inattendue de ${source} : ${value}`)
  return date
}

// `pcOnly` : des jeux PC quelconques vus par l'appli Xbox, le plus souvent des jeux Steam.
export function xboxGames(titles) {
  if (!Array.isArray(titles) || titles.length === 0) {
    throw new Error("réponse inattendue d'OpenXBL : aucun jeu ou format changé")
  }
  const games = []
  const pcOnly = []
  for (const { titleId, name, type, devices, titleHistory } of titles) {
    if (typeof titleId !== 'string' || typeof name !== 'string' || !Array.isArray(devices)) {
      throw new Error(`réponse inattendue d'OpenXBL pour le jeu ${titleId}`)
    }
    if (type !== 'Game' || !titleHistory) continue
    const game = { id: `xbox:${titleId}`, titleId, platform: 'Xbox', name, lastPlayed: parseDate('OpenXBL', titleHistory.lastTimePlayed) }
    if (devices.some(d => d === 'PC' || d.startsWith('Xbox'))) games.push(game)
    else if (devices.includes('Win32')) pcOnly.push(game)
  }
  return { games, pcOnly }
}

// Certains jeux ne publient pas leur temps de jeu : ils sont absents du résultat.
export function xboxHours(stats) {
  if (!Array.isArray(stats?.statlistscollection)) throw new Error("temps de jeu inattendus d'OpenXBL")
  return new Map(
    stats.statlistscollection
      .flatMap(list => list.stats ?? [])
      .filter(s => s.name === 'MinutesPlayed' && /^\d+$/.test(s.value ?? ''))
      .map(s => [s.titleid, Number(s.value) / 60]),
  )
}

export function switchGames(data) {
  if (!Array.isArray(data?.playHistories) || data.playHistories.length === 0) {
    throw new Error('réponse inattendue de Nintendo : aucune partie ou format changé')
  }
  return data.playHistories.map(({ titleId, titleName, totalPlayedMinutes: minutes, firstPlayedAt, lastPlayedAt }) => {
    if (typeof titleId !== 'string' || typeof titleName !== 'string' || typeof minutes !== 'number') {
      throw new Error(`réponse inattendue de Nintendo pour le jeu ${titleId}`)
    }
    return {
      id: `switch:${titleId.toLowerCase()}`,
      platform: 'Switch',
      name: titleName,
      hours: minutes / 60,
      firstPlayed: firstPlayedAt ? parseDate('Nintendo', firstPlayedAt) : undefined,
      lastPlayed: parseDate('Nintendo', lastPlayedAt),
    }
  })
}

// Une durée ISO 8601, comme PT228H56M33S.
function parseHours(value) {
  const parts = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?)?$/.exec(value)
  if (!parts) throw new Error(`durée inattendue de PlayStation : ${value}`)
  const [days, hours, minutes, seconds] = parts.slice(1).map(n => Number(n ?? 0))
  return days * 24 + hours + minutes / 60 + seconds / 3600
}

export function playstationGames(titles) {
  if (!Array.isArray(titles) || titles.length === 0) {
    throw new Error('réponse inattendue de PlayStation : aucun jeu ou format changé')
  }
  // Les jeux PC sont déjà donnés par Steam.
  return titles.filter(t => t.category !== 'pspc_game').map(({ titleId, name, playDuration, firstPlayedDateTime, lastPlayedDateTime }) => {
    if (typeof titleId !== 'string' || typeof name !== 'string') {
      throw new Error(`réponse inattendue de PlayStation pour le jeu ${titleId}`)
    }
    return {
      id: `psn:${titleId.toLowerCase()}`,
      platform: 'PlayStation',
      name,
      hours: parseHours(playDuration),
      firstPlayed: firstPlayedDateTime ? parseDate('PlayStation', firstPlayedDateTime) : undefined,
      lastPlayed: parseDate('PlayStation', lastPlayedDateTime),
    }
  })
}

// Un temps de jeu inconnu n'écarte pas le jeu.
export const playedGames = (games, { since, minHours }) =>
  games
    .filter(g => (g.hours === undefined || (g.hours > 0 && g.hours >= minHours)) && g.lastPlayed >= since)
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
// `refused` : quoi faire si l'identifiant est refusé.
async function fetchJson(source, url, { refused, ...options } = {}) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(60_000) })
  if (!res.ok) {
    const advice = refused && [400, 401, 403].includes(res.status) ? ` : ${refused}` : ''
    throw new Error(`${source} a répondu ${res.status}${advice}`)
  }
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
  if (!/^\d{17}$/.test(steamId)) throw new Error('STEAM_ID doit avoir 17 chiffres')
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

async function fetchXbox(key, since) {
  const call = async (path, options) => {
    const data = await fetchJson('OpenXBL', `${OPENXBL}/${path}`, {
      refused: 'vérifier OPENXBL_API_KEY',
      ...options,
      headers: {
        accept: 'application/json',
        // Xbox refuse le « * » que fetch envoie par défaut.
        'accept-language': 'en-US',
        'content-type': 'application/json',
        'x-authorization': key,
      },
    })
    // OpenXBL relaie les erreurs de Xbox dans une réponse 200.
    if (data.code !== undefined && data.code !== 200) throw new Error(`Xbox a répondu ${data.code} : ${data.content}`)
    return data.content ?? data
  }
  const { xuid, titles } = await call('titleHistory')
  const { games, pcOnly } = xboxGames(titles)
  const recent = games.filter(g => g.lastPlayed >= since)
  const recentPcOnly = pcOnly.filter(g => g.lastPlayed >= since)
  if (recent.length === 0) return { games: [], pcOnly: recentPcOnly }
  let hours = new Map()
  try {
    const stats = recent.map(({ titleId }) => ({ name: 'MinutesPlayed', titleId }))
    hours = xboxHours(await call('stats', { method: 'POST', body: JSON.stringify({ xuids: [xuid], stats }) }))
  } catch (error) {
    console.error(`Temps de jeu Xbox inconnus : ${error.message}`)
  }
  return { games: recent.map(g => ({ ...g, hours: hours.get(g.titleId) })), pcOnly: recentPcOnly }
}

async function fetchSwitch(sessionToken) {
  const refused = 'relancer node outil/played-games.mjs --nintendo-login'
  const { access_token: token } = await fetchJson('Nintendo', `${NINTENDO_ACCOUNTS}/api/token`, {
    refused,
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      client_id: NINTENDO_CLIENT,
      session_token: sessionToken,
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer-session-token',
    }),
  })
  // Des titres en anglais, comme la plupart de ceux des listes.
  const headers = { accept: 'application/json', authorization: `Bearer ${token}`, 'gentry-locale': 'en-US' }
  return switchGames(await fetchJson('Nintendo', NINTENDO_HISTORY, { refused, headers }))
}

async function fetchPlaystation(npsso) {
  const refused = 'PSN_NPSSO périmé ou invalide, en recoller un dans .env'
  // fetch citerait la valeur entière en refusant un en-tête mal formé.
  if (!/^[\w-]+$/.test(npsso)) throw new Error(refused)
  const query = new URLSearchParams({
    access_type: 'offline',
    client_id: PLAYSTATION_CLIENT,
    redirect_uri: PLAYSTATION_REDIRECT,
    response_type: 'code',
    scope: 'psn:mobile.v2.core psn:clientapp',
  })
  // Sony redirige dans tous les cas : sans `code`, c'est vers la page de connexion.
  const res = await fetch(`${PLAYSTATION_AUTH}/authorize?${query}`, {
    headers: { cookie: `npsso=${npsso}` },
    redirect: 'manual',
    signal: AbortSignal.timeout(60_000),
  })
  if (res.status >= 400) throw new Error(`PlayStation a répondu ${res.status}`)
  const location = res.headers.get('location') ?? ''
  const code = location.startsWith(PLAYSTATION_REDIRECT) && new URLSearchParams(location.split('?')[1]).get('code')
  if (!code) throw new Error(refused)
  const { access_token: token } = await fetchJson('PlayStation', `${PLAYSTATION_AUTH}/token`, {
    refused,
    method: 'POST',
    headers: { authorization: `Basic ${PLAYSTATION_BASIC}` },
    body: new URLSearchParams({
      code,
      redirect_uri: PLAYSTATION_REDIRECT,
      grant_type: 'authorization_code',
      token_format: 'jwt',
    }),
  })
  // Des titres en anglais, comme la plupart de ceux des listes.
  const headers = { authorization: `Bearer ${token}`, 'accept-language': 'en-US' }
  const titles = []
  let total
  for (let offset = 0, next; offset !== undefined; offset = next > offset ? next : undefined) {
    const page = await fetchJson('PlayStation', `${PLAYSTATION_GAMES}?limit=200&offset=${offset}`, { refused, headers })
    titles.push(...(page.titles ?? []))
    total = page.totalItemCount
    next = page.nextOffset
  }
  if (titles.length !== total) throw new Error(`liste PlayStation incomplète : ${titles.length} jeux sur ${total}`)
  return playstationGames(titles)
}

export function setEnv(content, name, value) {
  const lines = content.split('\n').filter(line => !line.startsWith(`${name}=`))
  if (lines.at(-1) === '') lines.pop()
  return [...lines, `${name}=${value}`, ''].join('\n')
}

async function askHidden() {
  const output = new Writable({ write: (chunk, encoding, done) => done() })
  const rl = createInterface({ input: process.stdin, output, terminal: true })
  rl.on('SIGINT', () => process.exit(130))
  try {
    return (await rl.question('')).trim()
  } finally {
    rl.close()
  }
}

async function nintendoLogin() {
  if (!process.stdin.isTTY) throw new Error('--nintendo-login est à lancer dans un terminal')
  const state = randomBytes(36).toString('base64url')
  const verifier = randomBytes(32).toString('base64url')
  const url = `${NINTENDO_ACCOUNTS}/authorize?${new URLSearchParams({
    state,
    redirect_uri: NINTENDO_REDIRECT,
    client_id: NINTENDO_CLIENT,
    scope: 'openid user user.mii user.email user.links[].id',
    response_type: 'session_token_code',
    session_token_code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    session_token_code_challenge_method: 'S256',
  })}`
  console.log(`1. Ouvrir ce lien et se connecter :

${url}

2. Sur la page de choix du compte, ne pas cliquer sur le bouton rouge : clic droit, puis copier l'adresse du lien.
3. Coller cette adresse ici (rien ne s'affiche), puis Entrée :`)
  const link = await askHidden()
  const answer = new URLSearchParams(link.slice(NINTENDO_REDIRECT.length + 1))
  const code = answer.get('session_token_code')
  if (!link.startsWith(`${NINTENDO_REDIRECT}#`) || !code) {
    throw new Error(`mauvais lien : il doit commencer par ${NINTENDO_REDIRECT}#`)
  }
  if (answer.get('state') !== state) throw new Error("ce lien vient d'une autre connexion : recommencer")
  const { session_token: token } = await fetchJson('Nintendo', `${NINTENDO_ACCOUNTS}/api/session_token`, {
    refused: 'lien expiré ou déjà utilisé, recommencer',
    method: 'POST',
    body: new URLSearchParams({
      client_id: NINTENDO_CLIENT,
      session_token_code: code,
      session_token_code_verifier: verifier,
    }),
  })
  if (typeof token !== 'string') throw new Error('réponse inattendue de Nintendo : pas de jeton')
  let content = ''
  if (existsSync(ENV_FILE)) {
    chmodSync(ENV_FILE, 0o600)
    content = readFileSync(ENV_FILE, 'utf8')
  }
  writeFileSync(ENV_FILE, setEnv(content, 'NINTENDO_SESSION_TOKEN', token), { mode: 0o600 })
  console.log('Connexion enregistrée dans .env, valable environ 2 ans.')
}

// Ajoute les détails Playshelf, et le nom s'il manque ; un échec ne prive que des indices.
async function addDetails(games) {
  for (const game of games) {
    if (game.details || game.appid === undefined) continue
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

function monthsAgo(months) {
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  date.setMonth(date.getMonth() - months)
  return date
}

export function format(game) {
  const { id, appid, platform, name, hours, lastPlayed, ignoredUntil, details } = game
  const title = platform ? name : `[${name}](https://store.steampowered.com/app/${appid}/)`
  const line = `${isoDate(lastPlayed)} ${(hours?.toFixed(1) ?? '?').padStart(6)} h  ## ${title}`
  const hint = [platform, ignoredUntil && `rejoué, ignoré jusqu'au ${ignoredUntil}`, hints(game, details), id].filter(Boolean).join(' ; ')
  return hint ? `${line}  — ${hint}` : line
}

// Une source en échec ou non configurée ne prive pas des autres.
async function fetchSources(since) {
  const { STEAM_API_KEY, STEAM_ID, OPENXBL_API_KEY, NINTENDO_SESSION_TOKEN, PSN_NPSSO } = process.env
  const sources = [
    ['Steam', 'STEAM_ID', STEAM_ID, () => fetchGames(STEAM_API_KEY, STEAM_ID)],
    ['Xbox', 'OPENXBL_API_KEY', OPENXBL_API_KEY, () => fetchXbox(OPENXBL_API_KEY, since)],
    ['Switch', 'NINTENDO_SESSION_TOKEN', NINTENDO_SESSION_TOKEN, () => fetchSwitch(NINTENDO_SESSION_TOKEN)],
    ['PlayStation', 'PSN_NPSSO', PSN_NPSSO, () => fetchPlaystation(PSN_NPSSO)],
  ]
  if (sources.every(([, , value]) => !value)) throw new Error('aucune source configurée dans .env : voir outil/README.md')
  const [steam, xbox, nintendo, playstation] = await Promise.all(
    sources.map(async ([name, variable, value, fetchSource]) => {
      if (!value) {
        console.error(`${name} non configuré : ${variable} manque dans .env`)
        return undefined
      }
      try {
        return await fetchSource()
      } catch (error) {
        console.error(`${name} ignoré : ${error.message}`)
        process.exitCode = 1
        return undefined
      }
    }),
  )
  return { games: [...(steam ?? []), ...(xbox?.games ?? []), ...(nintendo ?? []), ...(playstation ?? [])], pcOnly: xbox?.pcOnly ?? [] }
}

async function main() {
  const { values } = parseArgs({
    options: {
      since: { type: 'string' },
      'min-hours': { type: 'string', default: '1' },
      'nintendo-login': { type: 'boolean' },
    },
  })
  if (values['nintendo-login']) return nintendoLogin()
  const since = values.since === undefined ? monthsAgo(12) : new Date(`${values.since}T00:00`)
  const minHours = Number(values['min-hours'])
  if (Number.isNaN(since.getTime())) throw new Error('--since attend une date AAAA-MM-JJ')
  if (Number.isNaN(minHours)) throw new Error('--min-hours attend un nombre')

  if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE)

  const entries = readLists()
  const ignored = parseIgnored(readFileSync(join(import.meta.dirname, 'ignored-games.txt'), 'utf8'))
  const { games: found, pcOnly } = await fetchSources(since)
  const played = playedGames(found, { since, minHours })
  const games = played
    .filter(g => !isIgnored(ignored, g))
    .map(g => ({ ...g, ignoredUntil: ignored.get(idOf(g))?.until }))
  const skipped = played.filter(g => isIgnored(ignored, g))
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
  // Avec un --since plus récent, des parties Xbox manqueraient.
  const idleSince = monthsAgo(2)
  if (since <= idleSince) {
    // `games` nomme aussi les jeux empruntés ; une partie ignorée ne compte pas.
    const counted = found.filter(g => g.lastPlayed && !isIgnored(ignored, g))
    const idle = idleEntries(entries, [...counted, ...games], idleSince)
    console.log(`\nEn cours, sans partie depuis 2 mois : ${idle.length}`)
    for (const { title, file, lastPlayed } of idle) {
      console.log(`${lastPlayed ? isoDate(lastPlayed) : 'inconnue  '}  ${title} (${file})`)
    }
  }
  if (skipped.length > 0) {
    console.log(`\nIgnorés : ${skipped.length} (${skipped.map(g => ignored.get(idOf(g)).name).join(', ')})`)
  }
  const known = [...entries, ...found.filter(g => g.name).map(g => ({ keys: [words(g.name).join(' ')] }))]
  const pc = compare(pcOnly.filter(g => !isIgnored(ignored, g)), known)
  const pcMissing = [...pc.missing, ...pc.unsure]
  if (pcMissing.length > 0) {
    console.log(`\nAutres jeux PC vus par l'appli Xbox : ${pcMissing.map(g => `${g.name} (${g.id})`).join(', ')}`)
  }
}

if (import.meta.main) {
  main().catch(error => {
    console.error(`Erreur : ${error.message}`)
    process.exitCode = 1
  })
}

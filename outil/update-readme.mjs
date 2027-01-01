#!/usr/bin/env node
// Met à jour dans le README le nombre de jeux par année, les jeux en cours, en pause et les coups de cœur, d'après les listes.

import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { readLists } from './played-games.mjs'

const README = join(import.meta.dirname, '..', 'README.md')
const START = '<!-- Généré par `node outil/update-readme.mjs`, ne pas modifier -->'
const END = '<!-- Fin de la partie générée -->'

// L'ancre que GitHub donne à un titre ; un titre déjà vu dans le fichier reçoit un numéro.
const slugify = heading => heading.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '').replaceAll(' ', '-')

export function addLinks(entries) {
  const seen = new Map()
  return entries.map(entry => {
    if (entry.heading === undefined) return { ...entry, link: entry.file }
    const slug = slugify(entry.heading)
    const key = `${entry.file}#${slug}`
    const count = seen.get(key) ?? 0
    seen.set(key, count + 1)
    return { ...entry, link: count === 0 ? key : `${key}-${count}` }
  })
}

const list = entries => entries.map(e => `- [${e.title}](${e.link})`).join('\n')

// Une ligne par fichier, le plus récent d'abord.
const byFile = entries =>
  [...Map.groupBy(entries, e => e.file)]
    .sort(([a], [b]) => a.startsWith('avant') - b.startsWith('avant') || b.localeCompare(a))
    .map(([file, group]) => `- **${file.replace('.md', '').replace('-', ' ')}** : ${group.map(e => `[${e.title}](${e.link})`).join(', ')}`)
    .join('\n')

// Le nombre de jeux suit le lien vers chaque année.
const addCounts = (readme, lists) =>
  readme.replace(/(\[\d{4}\]\((\d{4}\.md)\))(?: \(\d+ jeux?\))?/g, (_, link, file) => {
    const count = lists.filter(e => e.file === file).length
    return `${link} (${count} ${count > 1 ? 'jeux' : 'jeu'})`
  })

export function updateReadme(content, lists) {
  const readme = addCounts(content, lists)
  const start = readme.indexOf(START)
  const end = readme.indexOf(END)
  if (start === -1 || end < start) throw new Error('commentaires de la partie générée absents du README')
  const entries = addLinks(lists)
  const [playing, paused, starred] = ['playing', 'paused', 'starred'].map(key => entries.filter(e => e[key]))
  const parts = [
    START,
    playing.length > 0 && `## En ce moment\n\n${list(playing)}`,
    paused.length > 0 && `<details>\n<summary>En pause (${paused.length})</summary>\n\n${byFile(paused)}\n\n</details>`,
    starred.length > 0 && `## Coups de cœur\n\n${byFile(starred)}\n- [Favoris d'avant 2022](avant-2022.md)`,
  ]
  return `${readme.slice(0, start)}${parts.filter(Boolean).join('\n\n')}\n\n${readme.slice(end)}`
}

if (import.meta.main) {
  writeFileSync(README, updateReadme(readFileSync(README, 'utf8'), readLists()))
}

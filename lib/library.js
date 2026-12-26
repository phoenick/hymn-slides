import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { hymnTitle, parseHymn, parsePassage, parseSession } from './parsers.js'

const stripExt = name => name.replace(/\.txt$/i, '')
// Greek accents can be stored in two ways; normalise so that both match.
const key = name => stripExt(name.trim()).normalize('NFC').toLowerCase().replace(/\s+/g, ' ')

function decode(buffer) {
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
	} catch {
		return new TextDecoder('windows-1253').decode(buffer)
	}
}

// The session file has lines that can't be understood.
export class SessionError extends Error {
	constructor(file, errors) {
		super(`sessions/${file} has errors`)
		this.problems = errors.map(error => `sessions/${file}, ${error}`)
	}
}

export class Library {
	constructor(root) {
		this.root = root
	}

	async #list(folder) {
		try {
			return (await readdir(path.join(this.root, folder))).filter(f => /\.txt$/i.test(f)).sort()
		} catch (err) {
			if (err.code === 'ENOENT') return []
			throw err
		}
	}

	// Names are only ever looked up in the folder listing, never used as paths.
	async #read(folder, name) {
		const file = (await this.#list(folder)).find(f => key(f) === key(name))
		if (!file) return null
		return { file, text: decode(await readFile(path.join(this.root, folder, file))) }
	}

	async sessionNames() {
		return (await this.#list('sessions')).map(stripExt)
	}

	// Returns null if there is no such session file, and throws a SessionError
	// if it can't be parsed.
	async loadSession(name) {
		const source = await this.#read('sessions', name)
		if (!source) return null

		const { passage, hymns, errors } = parseSession(source.text)
		if (errors.length) throw new SessionError(source.file, errors)
		const items = []
		const warnings = []

		const add = (type, file, title, slides, category = '') => {
			if (!slides.length) return warnings.push(`File is empty: ${file}`)
			// The same hymn may be sung twice in one session.
			const base = `${type}:${stripExt(file)}`
			const repeats = items.filter(i => i.id === base || i.id.startsWith(`${base}#`)).length
			items.push({ id: repeats ? `${base}#${repeats + 1}` : base, type, title, category, slides })
		}

		if (passage) {
			const found = await this.#read('passages', passage)
			if (found) {
				add('passage', found.file, 'Passage', parsePassage(found.text))
			} else {
				warnings.push(`Passage not found (first line): ${passage}`)
				// Perhaps the passage line was forgotten and this is a hymn.
				const hymn = await this.#read('hymns', passage)
				if (hymn) hymns.unshift({ name: passage, category: '' })
			}
		} else {
			warnings.push(hymns.length ? 'No passage: it must be the first line, before any category' : 'The session file is empty')
		}

		for (const { name: line, category } of hymns) {
			const found = await this.#read('hymns', line)
			if (!found) {
				warnings.push(`Hymn not found: ${line}`)
				continue
			}
			add('hymn', found.file, hymnTitle(found.file), parseHymn(found.text), category)
		}
		return { name: stripExt(source.file), items, warnings }
	}

	// Checks that everything the sessions refer to exists and has text.
	// Returns [{ name, warnings }], one per session.
	async checkSessions() {
		const results = []
		for (const name of await this.sessionNames()) {
			try {
				results.push({ name, warnings: (await this.loadSession(name)).warnings })
			} catch (err) {
				results.push({ name, warnings: err.problems ?? [`Could not be read: ${err.message}`] })
			}
		}
		return results
	}
}

// Today's session, otherwise the next one, otherwise the latest.
export function pickSession(names, today) {
	const sorted = [...names].sort()
	return sorted.find(n => n.startsWith(today)) ?? sorted.find(n => n > today) ?? sorted.at(-1) ?? null
}

// Pure text -> data functions. A "slide" is { title, body }.

const toLines = text => text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n').map(l => l.trim())

// Groups lines into blocks separated by one or more blank lines.
function toBlocks(lines) {
	const blocks = [[]]
	for (const line of lines) {
		if (line) blocks.at(-1).push(line)
		else if (blocks.at(-1).length) blocks.push([])
	}
	return blocks.filter(block => block.length)
}

// Ignores accents and case
const plain = text => text.normalize('NFD').replace(/\p{M}/gu, '').trim().toUpperCase()

// If the line is "<label>: rest" returns rest, otherwise null.
// Accents and case are ignored, so "Ανάγνωσμα:" works too.
function afterLabel(line, label) {
	const colon = line.indexOf(':')
	if (colon < 0) return null
	return plain(line.slice(0, colon)) === label ? line.slice(colon + 1).trim() : null
}

// "380", "10ΥΛ" or "10ΥΛ-35", with or without spaces around the dash
const CODE = String.raw`\d+\p{L}*(?:\s*-\s*\d+)*`
const CODE_ONLY = new RegExp(`^${CODE}$`, 'u')
// The title follows after a dash or just a space. Tried in this order:
const CODE_AND_TITLE = [
	/^(\d+\p{L}*(?:\s*-\s*\d+)+)\s+(?![\s-])(.+)$/u, // 10ΥΛ-35 Title, 380-10 Title
	new RegExp(String.raw`^(${CODE})\s*-\s*(.+)$`, 'u'), // 10ΥΛ-35-Title, 380-Title
	/^(\d+\p{L}*)\s+(.+)$/u // 380 Title
]

// Returns [code, title], or null if the name doesn't start with a code.
function splitName(name) {
	if (CODE_ONLY.test(name)) return [name, '']
	for (const pattern of CODE_AND_TITLE) {
		const match = name.match(pattern)
		if (match) return [match[1], match[2]]
	}
	return null
}

// Latin capitals that look the same as Greek ones
const LATIN = 'ABEZHIKMNOPTYX'
const GREEK = 'ΑΒΕΖΗΙΚΜΝΟΡΤΥΧ'

// The code at the start of a hymn's name, in a form that can be compared:
// no spaces, capitals, and Greek letters even if typed with a Latin keyboard.
// Returns null if there is none.
export function hymnCode(name) {
	const text = name.normalize('NFC').replace(/\.txt$/i, '').trim()
	const parts = splitName(text)
	if (!parts) return null
	return parts[0].replace(/\s+/g, '').toUpperCase().replace(/[A-Z]/g, c => GREEK[LATIN.indexOf(c)] ?? c)
}

export function hymnTitle(fileName) {
	const name = fileName.normalize('NFC').replace(/\.txt$/i, '').trim()
	const title = splitName(name)?.[1]
	if (title) return title
	return name.split(name.includes(' - ') ? ' - ' : '-').at(-1).trim()
}

// Hymn slides carry no title; the title is only used in the pick lists.
export function parseHymn(text) {
	return toBlocks(toLines(text)).map(block => ({ title: '', body: block.join('\n') }))
}

// Lines of a reading on each slide, not counting the reference above them
const READING_LINES = 5

// Readings are divided into slides by counting lines; blank lines are ignored.
export function parsePassage(text) {
	const intro = []
	const readings = []
	for (const line of toLines(text)) {
		const reference = afterLabel(line, 'ΑΝΑΓΝΩΣΜΑ')
		if (reference !== null) readings.push({ reference, lines: [] })
		else if (readings.length) {
			if (line) readings.at(-1).lines.push(line)
		} else intro.push(afterLabel(line, 'ΘΕΜΑ') ?? line)
	}

	const slides = []
	const introBody = toBlocks(intro).map(block => block.join('\n')).join('\n\n')
	if (introBody) slides.push({ title: '', body: introBody })
	for (const { reference, lines } of readings) {
		for (let i = 0; i < lines.length; i += READING_LINES) {
			slides.push({ title: reference, body: lines.slice(i, i + READING_LINES).join('\n') })
		}
	}
	return slides
}

// "ΑΝΑΓΝΩΣΜΑ: name" is the passage; without that label, the first non-empty
// line is. The rest are hymns. "ΚΑΤΗΓΟΡΙΑ: name" puts the hymns that follow it in that category.
// Lines that can't be understood are returned in `errors`. File names can't
// contain ":", so any other line with one must be a misspelled label.
export function parseSession(text) {
	let passage = null
	let labelled = false
	let category = ''
	let first = true
	const hymns = []
	const errors = []
	toLines(text).forEach((line, index) => {
		if (!line) return
		const isFirst = first
		first = false
		const reading = afterLabel(line, 'ΑΝΑΓΝΩΣΜΑ')
		if (reading !== null) {
			if (!reading) errors.push(`line ${index + 1}: the passage has no name: "${line}"`)
			else if (labelled) errors.push(`line ${index + 1}: there is already a passage: "${line}"`)
			else {
				// So the first line wasn't the passage after all
				if (passage) hymns.unshift({ name: passage, category: '' })
				passage = reading
				labelled = true
			}
			return
		}
		const label = afterLabel(line, 'ΚΑΤΗΓΟΡΙΑ')
		if (label) category = label
		else if (label === '') errors.push(`line ${index + 1}: the category has no name: "${line}"`)
		else if (line.includes(':') || /^(ΚΑΤΗΓΟΡΙΑ|ΑΝΑΓΝΩΣΜΑ)/.test(plain(line))) {
			const latin = /[a-z]/i.test(line.split(':')[0]) ? ' (the label contains Latin letters)' : ''
			errors.push(`line ${index + 1}: not understood: "${line}". Expected "ΚΑΤΗΓΟΡΙΑ: name" or "ΑΝΑΓΝΩΣΜΑ: name"${latin}`)
		} else if (isFirst) passage = line
		else hymns.push({ name: line, category })
	})
	return { passage, hymns, errors }
}

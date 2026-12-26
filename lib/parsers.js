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

// If the line is "<label>: rest" returns rest, otherwise null.
// Accents and case are ignored, so "Ανάγνωσμα:" works too.
function afterLabel(line, label) {
	const colon = line.indexOf(':')
	if (colon < 0) return null
	const found = line.slice(0, colon).normalize('NFD').replace(/\p{M}/gu, '').trim().toUpperCase()
	return found === label ? line.slice(colon + 1).trim() : null
}

export function hymnTitle(fileName) {
	const name = fileName.replace(/\.txt$/i, '')
	return name.split(name.includes(' - ') ? ' - ' : '-').at(-1).trim()
}

export function parseHymn(text, title) {
	return toBlocks(toLines(text)).map(block => ({ title, body: block.join('\n') }))
}

export function parsePassage(text) {
	const intro = []
	const readings = []
	for (const line of toLines(text)) {
		const reference = afterLabel(line, 'ΑΝΑΓΝΩΣΜΑ')
		if (reference !== null) readings.push({ reference, lines: [] })
		else if (readings.length) readings.at(-1).lines.push(line)
		else intro.push(afterLabel(line, 'ΘΕΜΑ') ?? line)
	}

	const slides = []
	const introBody = toBlocks(intro).map(block => block.join('\n')).join('\n\n')
	if (introBody) slides.push({ title: '', body: introBody })
	for (const { reference, lines } of readings) {
		for (const block of toBlocks(lines)) slides.push({ title: reference, body: block.join('\n') })
	}
	return slides
}

// First non-empty line is the passage, the rest are hymns.
export function parseSession(text) {
	const [passage = null, ...hymns] = toLines(text).filter(Boolean)
	return { passage, hymns }
}

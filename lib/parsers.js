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

export function hymnTitle(fileName) {
	const name = fileName.replace(/\.txt$/i, '')
	return name.split(name.includes(' - ') ? ' - ' : '-').at(-1).trim()
}

// Hymn slides carry no title; the title is only used in the pick lists.
export function parseHymn(text) {
	return toBlocks(toLines(text)).map(block => ({ title: '', body: block.join('\n') }))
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

// First non-empty line is the passage, the rest are hymns. A line
// "ΚΑΤΗΓΟΡΙΑ: name" puts the hymns that follow it in that category.
// Lines that can't be understood are returned in `errors`. File names can't
// contain ":", so any other line with one must be a misspelled label.
export function parseSession(text) {
	let passage = null
	let category = ''
	let first = true
	const hymns = []
	const errors = []
	toLines(text).forEach((line, index) => {
		if (!line) return
		const isFirst = first
		first = false
		const label = afterLabel(line, 'ΚΑΤΗΓΟΡΙΑ')
		if (label) category = label
		else if (label === '') errors.push(`line ${index + 1}: the category has no name: "${line}"`)
		else if (line.includes(':') || plain(line).startsWith('ΚΑΤΗΓΟΡΙΑ')) {
			const latin = /[a-z]/i.test(line.split(':')[0]) ? ' (the label contains Latin letters)' : ''
			errors.push(`line ${index + 1}: not understood: "${line}". Expected "ΚΑΤΗΓΟΡΙΑ: name"${latin}`)
		} else if (isFirst) passage = line
		else hymns.push({ name: line, category })
	})
	return { passage, hymns, errors }
}

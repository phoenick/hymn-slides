import test from 'node:test'
import assert from 'node:assert/strict'
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { hymnTitle, parseHymn, parsePassage, parseSession } from '../lib/parsers.js'
import { Library, pickSession } from '../lib/library.js'

const fixture = `ΘΕΜΑ:
" Από το σκοτάδι στο φως "

( Ησ. 9 : 1 - 6 )

ΑΝΑΓΝΩΣΜΑ: ΗΣΑΪΑΣ 40 : 1 - 11

1.«Παρηγορείτε,
2.«Βεβαιώστε

φωνάξτε της

ΑΝΑΓΝΩΣΜΑ: ΛΟΥΚΑΣ 2 : 1 - 20
19.Η Μαριάμ
`

test('hymn titles', () => {
	assert.equal(hymnTitle('12ΥΛ-35-Amazing Grace.txt'), 'Amazing Grace')
	assert.equal(hymnTitle('10ΥΛ - Η πρόνοιά Σου.txt'), 'Η πρόνοιά Σου')
	assert.equal(hymnTitle('10ΥΛ - Τίτλος-με παύλα.txt'), 'Τίτλος-με παύλα')
})

test('passage: intro slide, references repeated, labels removed', () => {
	const slides = parsePassage(fixture)
	assert.deepEqual(slides, [
		{ title: '', body: '" Από το σκοτάδι στο φως "\n\n( Ησ. 9 : 1 - 6 )' },
		{ title: 'ΗΣΑΪΑΣ 40 : 1 - 11', body: '1.«Παρηγορείτε,\n2.«Βεβαιώστε' },
		{ title: 'ΗΣΑΪΑΣ 40 : 1 - 11', body: 'φωνάξτε της' },
		{ title: 'ΛΟΥΚΑΣ 2 : 1 - 20', body: '19.Η Μαριάμ' }
	])
	assert.deepEqual(parsePassage('\uFEFF' + fixture.replaceAll('\n', '\r\n')), slides)
})

test('hymn and session', () => {
	assert.deepEqual(parseHymn('a\nb\n\n \n\nc\n'), [{ title: '', body: 'a\nb' }, { title: '', body: 'c' }])
	assert.deepEqual(parseSession('p\r\n\r\nh1\r\nh2\r\n'), { passage: 'p', hymns: [{ name: 'h1', category: '' }, { name: 'h2', category: '' }], errors: [] })
	assert.deepEqual(parseSession('p\nh0\n\nΚΑΤΗΓΟΡΙΑ: ΚΗΡΥΓΜΑ\nh1\nh2\n\nΚατηγορία : ΔΕΙΠΝΟ\nh3'), {
		passage: 'p',
		hymns: [
			{ name: 'h0', category: '' },
			{ name: 'h1', category: 'ΚΗΡΥΓΜΑ' }, { name: 'h2', category: 'ΚΗΡΥΓΜΑ' },
			{ name: 'h3', category: 'ΔΕΙΠΝΟ' }
		],
		errors: []
	})
	assert.deepEqual(parseSession('ΚΑΤΗΓΟΡΙΑ: A\nh1'), { passage: null, hymns: [{ name: 'h1', category: 'A' }], errors: [] })
})

test('session lines that cannot be understood are reported', () => {
	const errors = text => parseSession(text).errors
	assert.match(errors('p\n\nΚΑΤΗΓΟΡΑ: ΔΕΙΠΝΟ\nh')[0], /^line 3: not understood: "ΚΑΤΗΓΟΡΑ: ΔΕΙΠΝΟ"/)
	assert.match(errors('p\nΚΑΤΗΓΟΡΙΑ ΔΕΙΠΝΟ')[0], /^line 2: not understood/)
	assert.match(errors('p\nKΑΤΗΓΟΡΙΑ: ΔΕΙΠΝΟ')[0], /Latin letters/) // Latin K
	assert.match(errors('p\nΚΑΤΗΓΟΡΙΑ:')[0], /^line 2: the category has no name/)
	assert.equal(errors('ΛΑΘΟΣ: p\nΚΑΤΗΓΟΡΙΕΣ: x').length, 2)
})

test('picks today, then the next, then the latest session', () => {
	const names = ['2026-12-20', '2026-12-27', '2027-01-03']
	assert.equal(pickSession(names, '2026-12-27'), '2026-12-27')
	assert.equal(pickSession(names, '2026-12-28'), '2027-01-03')
	assert.equal(pickSession(names, '2027-02-01'), '2027-01-03')
	assert.equal(pickSession([], '2027-02-01'), null)
})

test('library: missing files, repeats, name matching and old encodings', async t => {
	const root = await mkdtemp(path.join(os.tmpdir(), 'hymns-'))
	t.after(() => rm(root, { recursive: true }))
	for (const dir of ['hymns', 'passages', 'sessions']) {
		await cp(new URL(`../${dir}`, import.meta.url), path.join(root, dir), { recursive: true })
	}
	const greek = Buffer.from([0xC1, 0xE2, 0xE3]) // "Αβγ" in windows-1253
	await writeFile(path.join(root, 'hymns', '1-Old.txt'), greek)
	await writeFile(path.join(root, 'passages', 'p.txt'), fixture)
	await writeFile(path.join(root, 'sessions', 's.txt'),
		['p.txt', '1-old', 'nope', '../../server', '1-Old', '10ΥΛ - Η πρόνοιά Σου θαυμαστή'.normalize('NFD')].join('\n'))

	const session = await new Library(root).loadSession('s')
	assert.deepEqual(session.items.map(i => i.id),
		['passage:p', 'hymn:1-Old', 'hymn:1-Old#2', 'hymn:10ΥΛ - Η πρόνοιά Σου θαυμαστή'])
	assert.deepEqual(session.warnings, ['Hymn not found: nope', 'Hymn not found: ../../server'])
	assert.equal(session.items[1].slides[0].body, 'Αβγ')
	assert.equal(await new Library(root).loadSession('missing'), null)

	await writeFile(path.join(root, 'hymns', 'empty.txt'), '\n')
	await writeFile(path.join(root, 'sessions', 't.txt'), 'no-passage\nempty')
	const checked = Object.fromEntries((await new Library(root).checkSessions()).map(c => [c.name, c.warnings]))
	assert.deepEqual(checked.s, session.warnings)
	assert.deepEqual(checked.t, ['Passage not found (first line): no-passage', 'File is empty: empty.txt'])
})

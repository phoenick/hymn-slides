import test from 'node:test'
import assert from 'node:assert/strict'
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { hymnCode, hymnTitle, parseHymn, parsePassage, parseSession } from '../lib/parsers.js'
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
	assert.equal(hymnTitle('380-Τίτλος-με παύλα.txt'), 'Τίτλος-με παύλα')
	assert.equal(hymnTitle('380-10 εντολές.txt'), 'εντολές')
	assert.equal(hymnTitle('Χωρίς κωδικό.txt'), 'Χωρίς κωδικό')
})

test('hymn codes', () => {
	assert.equal(hymnCode('10ΥΛ-35-Τίτλος.txt'), '10ΥΛ-35')
	assert.equal(hymnCode('10ΥΛ - 35 - Τίτλος.txt'), '10ΥΛ-35')
	assert.equal(hymnCode('10ΥΛ - Τίτλος.txt'), '10ΥΛ')
	assert.equal(hymnCode('380-10 εντολές.txt'), '380-10')
	assert.equal(hymnCode('380'), '380')
	assert.equal(hymnCode('ΥΛ 380'), null)
	assert.equal(hymnCode('10yλ-35'), '10ΥΛ-35') // Latin y
	assert.equal(hymnCode('Χωρίς κωδικό.txt'), null)
})

test('passage: intro slide, references repeated, labels removed', () => {
	const slides = parsePassage(fixture)
	assert.deepEqual(slides, [
		{ title: '', body: '" Από το σκοτάδι στο φως "\n\n( Ησ. 9 : 1 - 6 )' },
		{ title: 'ΗΣΑΪΑΣ 40 : 1 - 11', body: '1.«Παρηγορείτε,\n2.«Βεβαιώστε\nφωνάξτε της' },
		{ title: 'ΛΟΥΚΑΣ 2 : 1 - 20', body: '19.Η Μαριάμ' }
	])
	assert.deepEqual(parsePassage('\uFEFF' + fixture.replaceAll('\n', '\r\n')), slides)
})

test('readings are divided every 5 lines, ignoring blank lines', () => {
	const bodies = text => parsePassage(text).map(s => [s.title, s.body])
	assert.deepEqual(bodies('ΑΝΑΓΝΩΣΜΑ: r\n1\n2\n3\n\n4\n5\n6\n7\nΑΝΑΓΝΩΣΜΑ: q\n1\n2\n3\n4\n5\n'), [
		['r', '1\n2\n3\n4\n5'], ['r', '6\n7'], ['q', '1\n2\n3\n4\n5']
	])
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

test('a space may separate the code from the title', () => {
	const split = name => [hymnCode(name), hymnTitle(name)]
	assert.deepEqual(split('354ΥΛ-386 Τίτλος με λέξεις.txt'), ['354ΥΛ-386', 'Τίτλος με λέξεις'])
	assert.deepEqual(split('354ΥΛ - 386  Τίτλος - άλλο'), ['354ΥΛ-386', 'Τίτλος - άλλο'])
	assert.deepEqual(split('246Π Τίτλος'), ['246Π', 'Τίτλος'])
	assert.deepEqual(split('380 Τίτλος-με παύλα'), ['380', 'Τίτλος-με παύλα'])
	assert.deepEqual(split('10ΥΛ -Τίτλος'), ['10ΥΛ', 'Τίτλος'])
	assert.deepEqual(split('10ΥΛ-35 - Τίτλος'), ['10ΥΛ-35', 'Τίτλος'])
	assert.deepEqual(split('380-10 εντολές'), ['380-10', 'εντολές'])
	assert.deepEqual(split('380 10 εντολές'), ['380', '10 εντολές'])
})

test('labelled passage', () => {
	const expected = { passage: 'p', hymns: [{ name: '380', category: 'A' }], errors: [] }
	assert.deepEqual(parseSession('ΑΝΑΓΝΩΣΜΑ: p\n\nΚΑΤΗΓΟΡΙΑ: A\n380'), expected)
	assert.deepEqual(parseSession('ΚΑΤΗΓΟΡΙΑ: A\n380\nΑνάγνωσμα: p'), expected)
	assert.deepEqual(parseSession('380\nΑΝΑΓΝΩΣΜΑ: p').hymns, [{ name: '380', category: '' }])
	assert.match(parseSession('ΑΝΑΓΝΩΣΜΑ: p\nΑΝΑΓΝΩΣΜΑ: q').errors[0], /^line 2: there is already a passage/)
	assert.match(parseSession('ΑΝΑΓΝΩΣΜΑ:').errors[0], /^line 1: the passage has no name/)
})

test('library: hymns by code', async t => {
	const root = await mkdtemp(path.join(os.tmpdir(), 'hymns-'))
	t.after(() => rm(root, { recursive: true }))
	for (const dir of ['hymns', 'passages', 'sessions']) await mkdir(path.join(root, dir))
	for (const name of ['380-A', '10ΥΛ-35-B', '10ΥΛ - C', '7-D', '7 - E']) {
		await writeFile(path.join(root, 'hymns', `${name}.txt`), 'x')
	}
	await writeFile(path.join(root, 'passages', 'p.txt'), fixture)
	const library = new Library(root)
	const load = async text => {
		await writeFile(path.join(root, 'sessions', 's.txt'), text)
		const { items, warnings } = await library.loadSession('s')
		return { titles: items.map(i => i.title), warnings }
	}

	assert.deepEqual(await load('ΑΝΑΓΝΩΣΜΑ: p\n380\n10ΥΛ-35\n10ΥΛ\n380-Old title\n7-D'),
		{ titles: ['Passage', 'A', 'B', 'C', 'A', 'D'], warnings: [] })
	assert.deepEqual((await load('p\n7\n99\n38')).warnings, [
		'Hymn not loaded: 7. Several files have this code: 7 - E.txt, 7-D.txt',
		'Hymn not found: 99', 'Hymn not found: 38'
	])
	const noPassage = await load('380\n10ΥΛ')
	assert.deepEqual(noPassage.titles, ['A', 'C'])
	assert.match(noPassage.warnings[0], /^No passage/)
	assert.deepEqual(await library.duplicateCodes(), ['7: 7 - E.txt, 7-D.txt'])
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
	await mkdir(path.join(root, 'sessions')) // the real sessions aren't in git
	for (const dir of ['hymns', 'passages']) {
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
	assert.deepEqual(session.items.map(i => i.code), [null, '1', '1', '10ΥΛ'])
	assert.equal(await new Library(root).loadSession('missing'), null)

	await writeFile(path.join(root, 'hymns', 'empty.txt'), '\n')
	await writeFile(path.join(root, 'sessions', 't.txt'), 'no-passage\nempty')
	const checked = Object.fromEntries((await new Library(root).checkSessions()).map(c => [c.name, c.warnings]))
	assert.deepEqual(checked.s, session.warnings)
	assert.deepEqual(checked.t, ['Passage not found: no-passage', 'File is empty: empty.txt'])
})

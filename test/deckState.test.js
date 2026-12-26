import test from 'node:test'
import assert from 'node:assert/strict'
import { applyAction, currentSlide, fixPosition, itemName, listItems } from '../public/js/deckState.js'

const slides = n => Array.from({ length: n }, (_, i) => ({ title: '', body: String(i) }))
const session = { name: 's', warnings: [], items: [{ id: 'a', slides: slides(2) }, { id: 'b', slides: slides(3) }] }
const at = (itemId, slide, blank = false, size = 8) => ({ itemId, slide, blank, size })

test('next and prev stop at the ends of the item', () => {
	assert.deepEqual(applyAction(session, at('a', 0), { type: 'next' }), at('a', 1))
	assert.deepEqual(applyAction(session, at('a', 1), { type: 'next' }), at('a', 1))
	assert.deepEqual(applyAction(session, at('b', 0), { type: 'prev' }), at('b', 0))
})

test('goto, blank and unknown actions', () => {
	assert.deepEqual(applyAction(session, at('a', 1, true), { type: 'goto', itemId: 'b', slide: 2 }), at('b', 2, true))
	assert.deepEqual(applyAction(session, at('a', 1), { type: 'goto', itemId: 'zzz' }), at('a', 1))
	assert.deepEqual(applyAction(session, at('a', 1), { type: 'goto', itemId: 'b', slide: 'x' }), at('b', 0))
	assert.deepEqual(applyAction(session, at('a', 1), { type: 'blank', value: true }), at('a', 1, true))
	assert.deepEqual(applyAction(session, at('a', 1), { type: 'constructor' }), at('a', 1))
})

test('text size changes in steps, within limits, and survives navigation', () => {
	assert.equal(applyAction(session, at('a', 0), { type: 'resize', by: 0.5 }).size, 8.5)
	assert.equal(applyAction(session, at('a', 0, false, 16), { type: 'resize', by: 0.5 }).size, 16)
	assert.equal(applyAction(session, at('a', 0, false, 4), { type: 'resize', by: -0.5 }).size, 4)
	assert.equal(applyAction(session, at('a', 0), { type: 'resize' }).size, 8)
	assert.equal(applyAction(session, at('a', 0, false, 10), { type: 'next' }).size, 10)
	assert.equal(applyAction(session, at('a', 0, false, 10), { type: 'goto', itemId: 'b' }).size, 10)
	assert.equal(fixPosition(session, { itemId: 'a', slide: 0 }).size, 8)
})

test('positions survive edits, and an empty session', () => {
	assert.deepEqual(fixPosition(session, at('a', 9)), at('a', 1))
	assert.deepEqual(fixPosition(session, at('gone', 2)), at('a', 0))
	assert.deepEqual(fixPosition(null, at('gone', 2)), at(null, 0))
	assert.equal(currentSlide(null, at(null, 0)), null)
})

test('pick lists show each category once, above its hymns', () => {
	const items = [['p', ''], ['h1', 'A'], ['h2', 'A'], ['h3', 'B'], ['old']].map(([id, category]) => ({ id, category }))
	assert.deepEqual(listItems(items, c => `[${c}]`, i => i.id), ['p', '[A]', 'h1', 'h2', '[B]', 'h3', 'old'])
})

test('pick lists show the hymn code when there is one', () => {
	assert.equal(itemName({ code: '10ΥΛ-35', title: 'T' }), '10ΥΛ-35 - T')
	assert.equal(itemName({ code: null, title: 'Passage' }), 'Passage')
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { largestFitting, nextSmaller } from '../public/js/fit.js'

// Height of text whose lines wrap at the given width
const height = (lengths, width, size) =>
	lengths.reduce((sum, chars) => sum + Math.ceil(chars * size * 0.5 / width), 0) * size * 1.4

test('keeps the ideal size when the text fits', () => {
	assert.equal(largestFitting(70, () => true), 70)
})

test('otherwise uses the largest size that fits, counting wrapped lines', () => {
	const lines = Array(14).fill(30)
	const fits = size => height(lines, 940, size) <= 900
	const size = largestFitting(70, fits)
	assert.ok(size < 70 && fits(size) && !fits(size + 0.1), `size ${size}`)
})

test('ends even if nothing fits', () => {
	assert.equal(largestFitting(70, () => false), 0)
})

test('A- always makes a visible difference', () => {
	assert.equal(nextSmaller(8, 8, 0.5), 7.5)
	assert.equal(nextSmaller(8, Infinity, 0.5), 7.5) // shown size unknown
	assert.equal(nextSmaller(8, 7.4, 0.5), 7)
	assert.equal(nextSmaller(9, 7.03, 0.5), 6.5)
	assert.equal(nextSmaller(8, 7.9999, 0.5), 7.5) // rounding by the browser
})

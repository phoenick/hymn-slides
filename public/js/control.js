import { startPage } from './controls.js'
import { currentItem, itemName, listItems } from './deckState.js'

const sessionSelect = document.getElementById('sessionSelect')
const reloadBtn = document.getElementById('reloadBtn')
const warningsEl = document.getElementById('warnings')
const itemsEl = document.getElementById('items')
const slidesEl = document.getElementById('slides')

let page
let drawn = ''
let currentSession = ''

function makeButton(text, current, disabled, onClick) {
	const button = document.createElement('button')
	button.type = 'button'
	button.textContent = text
	button.disabled = disabled
	button.classList.toggle('current', current)
	if (current) button.setAttribute('aria-current', 'true')
	button.addEventListener('click', onClick)
	return button
}

function makeLabel(text) {
	const label = document.createElement('div')
	label.className = 'category'
	label.textContent = text
	return label
}

function render(conn, thisPage) {
	page = thisPage
	const { sessions, session, pos } = conn.view
	const { locked } = page
	const item = currentItem(session, pos)

	document.body.classList.toggle('is-blank', pos.blank)

	// These two need the server
	sessionSelect.disabled = reloadBtn.disabled = locked || conn.status !== 'online'
	sessionSelect.replaceChildren(...sessions.map(name => new Option(name, name)))
	currentSession = session?.name ?? ''
	sessionSelect.value = currentSession

	const problems = (conn.view.problems ?? []).map(text => `Not loaded: ${text}`)
	const warnings = [...problems, ...(session?.warnings ?? ['No session files found in the sessions folder'])]
	warningsEl.hidden = !warnings.length
	warningsEl.replaceChildren(...warnings.map(text => {
		const li = document.createElement('li')
		li.textContent = text
		return li
	}))

	itemsEl.replaceChildren(...listItems(session?.items ?? [], makeLabel, i =>
		makeButton(itemName(i), i === item, locked, () => page.send({ type: 'goto', itemId: i.id, slide: 0 }))))

	slidesEl.replaceChildren(...(item?.slides ?? []).map((slide, index) => {
		const text = slide.title ? `${slide.title}\n${slide.body}` : slide.body
		return makeButton(text, index === pos.slide, locked, () => page.send({ type: 'goto', itemId: item.id, slide: index }))
	}))

	// Scroll only when the slide changed, not when e.g. the lock did
	const place = `${session?.name}|${pos.itemId}|${pos.slide}`
	if (place !== drawn) {
		drawn = place
		itemsEl.querySelector('.current')?.scrollIntoView({ block: 'nearest' })
		slidesEl.querySelector('.current')?.scrollIntoView({ block: 'nearest' })
	}
}

sessionSelect.addEventListener('change', () => {
	page.send({ type: 'load', session: sessionSelect.value })
	sessionSelect.value = currentSession // until the server confirms the change
	sessionSelect.blur() // so that the arrow keys change slides again
})
reloadBtn.addEventListener('click', () => page.send({ type: 'reload' }))

startPage({ name: 'control', onChange: render })

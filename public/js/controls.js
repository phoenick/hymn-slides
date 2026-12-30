import { Connection } from './connection.js'
import { nextSmaller } from './fit.js'
import { currentItem, DEFAULT_SIZE, MAX_SIZE, MIN_SIZE } from './deckState.js'

const $ = id => document.getElementById(id)

const SIZE_STEP = 0.5

const KEYS = {
	ArrowRight: 'next', PageDown: 'next',
	ArrowLeft: 'prev', PageUp: 'prev',
	KeyB: 'blank' // physical key, so it also works with a Greek layout
}

// Connects a page and wires the control bar that both pages share.
// `name` keeps each kind of page's saved data separate. `shownSize` returns the
// text size actually on screen, for pages that show the slide.
export function startPage({ name, viewOnly = false, shownSize = () => Infinity, onChange }) {
	let locked = false
	const lockKey = `hymn-slides:${name}:locked`
	try {
		locked = !viewOnly && localStorage.getItem(lockKey) === '1'
	} catch { /* storage unavailable: start unlocked */ }

	const conn = new Connection({
		url: `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/ws`,
		storage: { getItem: k => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v) },
		storageKey: `hymn-slides:${name}`,
		autoRejoin: viewOnly,
		onChange: update
	})

	const page = {
		get locked() { return locked },
		send(action) {
			if (locked || (viewOnly && conn.status === 'online')) return
			conn.send(action)
		}
	}

	function update() {
		const { session, pos } = conn.view
		const count = currentItem(session, pos)?.slides.length ?? 0
		$('counter').textContent = count ? `${pos.slide + 1} / ${count}` : '–'
		$('prevBtn').disabled = locked || pos.slide <= 0
		$('nextBtn').disabled = locked || pos.slide >= count - 1
		const size = pos.size ?? DEFAULT_SIZE
		$('smallerBtn').disabled = locked || size <= MIN_SIZE
		$('biggerBtn').disabled = locked || size >= MAX_SIZE
		$('smallerBtn').title = `Smaller text (now ${size})`
		$('biggerBtn').title = `Bigger text (now ${size})`
		$('blankBtn').disabled = locked
		// Reading the files again needs the server
		const issues = [...(conn.view.problems ?? []), ...(session?.warnings ?? [])]
		$('reloadBtn').disabled = locked || conn.status !== 'online'
		$('reloadBtn').classList.toggle('problem', issues.length > 0)
		$('reloadBtn').title = issues.join('\n') || 'Read the hymn, passage and session files again'
		$('blankBtn').setAttribute('aria-pressed', pos.blank)
		$('lockBtn').setAttribute('aria-pressed', locked)
		$('lockBtn').title = locked ? 'Unlock this page' : 'Lock this page, to prevent accidental clicks'
		$('offline').hidden = conn.status !== 'offline'
		$('choice').hidden = conn.status !== 'choice'
		$('followBtn').disabled = $('bringBtn').disabled = locked
		onChange(conn, page)
	}

	const toggleBlank = () => page.send({ type: 'blank', value: !conn.view.pos.blank })

	$('prevBtn').addEventListener('click', () => page.send({ type: 'prev' }))
	$('nextBtn').addEventListener('click', () => page.send({ type: 'next' }))
	$('smallerBtn').addEventListener('click', () => {
		const size = conn.view.pos.size ?? DEFAULT_SIZE
		page.send({ type: 'resize', by: nextSmaller(size, shownSize(), SIZE_STEP) - size })
	})
	$('biggerBtn').addEventListener('click', () => page.send({ type: 'resize', by: SIZE_STEP }))
	$('reloadBtn').addEventListener('click', () => page.send({ type: 'reload' }))
	$('blankBtn').addEventListener('click', toggleBlank)
	$('followBtn').addEventListener('click', () => conn.follow())
	$('bringBtn').addEventListener('click', () => conn.bring())
	$('lockBtn').addEventListener('click', () => {
		locked = !locked
		try {
			localStorage.setItem(lockKey, locked ? '1' : '0')
		} catch { /* the lock still works until the page is refreshed */ }
		update()
	})

	document.addEventListener('keydown', e => {
		const type = KEYS[e.code] ?? KEYS[e.key]
		if (!type || e.ctrlKey || e.altKey || e.metaKey || e.target.closest?.('select, input')) return
		e.preventDefault()
		if (e.repeat) return // holding a key must not race through the slides
		if (type === 'blank') toggleBlank()
		else page.send({ type })
	})

	// Lets the page itself load without the server. Needs localhost, HTTPS or
	// the browser setting described in front-end.md.
	navigator.serviceWorker?.register('/sw.js').catch(err => console.warn('No offline copy of the page', err))

	conn.start()
	return page
}

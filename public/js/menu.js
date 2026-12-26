import { currentItem, itemName, listItems } from './deckState.js'

// Menus of the slide page:
// - right-click: pick the passage or a hymn
// - click on the counter: pick a slide of the current one
export function setupMenu(menuEl, counterEl, page, getView) {
	const close = () => { menuEl.hidden = true }

	// entries: [{ text, current, itemId, slide }], or { label } for a heading
	// place: given the menu's size, returns where its top left corner goes
	function open(entries, place) {
		if (!entries.length) return

		menuEl.replaceChildren(...entries.map(({ label, text, current, itemId, slide }) => {
			if (label) {
				const heading = document.createElement('div')
				heading.className = 'category'
				heading.textContent = label
				return heading
			}
			const button = document.createElement('button')
			button.type = 'button'
			button.setAttribute('role', 'menuitem')
			button.textContent = text
			button.disabled = page.locked
			button.classList.toggle('current', current)
			button.addEventListener('click', () => {
				close()
				page.send({ type: 'goto', itemId, slide })
			})
			return button
		}))

		// Show it first, so it can be measured and kept inside the window
		menuEl.style.left = menuEl.style.top = '0'
		menuEl.hidden = false
		const { width, height } = menuEl.getBoundingClientRect()
		const { x, y } = place(width, height)
		menuEl.style.left = `${Math.max(0, Math.min(x, innerWidth - width))}px`
		menuEl.style.top = `${Math.max(0, Math.min(y, innerHeight - height))}px`
		menuEl.querySelector('.current:enabled, button:enabled')?.focus()
	}

	document.addEventListener('contextmenu', e => {
		e.preventDefault()
		const { session, pos } = getView()
		const entries = listItems(session?.items ?? [], label => ({ label }), item => ({
			text: itemName(item), current: item.id === pos.itemId, itemId: item.id, slide: 0
		}))
		open(entries, () => ({ x: e.clientX, y: e.clientY }))
	})
	counterEl.addEventListener('click', () => {
		const { session, pos } = getView()
		const item = currentItem(session, pos)
		const box = counterEl.getBoundingClientRect()
		open((item?.slides ?? []).map(({ body }, slide) => ({
			text: `${slide + 1} / ${item.slides.length}   ${body.split('\n')[0]}`,
			current: slide === pos.slide, itemId: item.id, slide
		})), (width, height) => ({ x: box.left + (box.width - width) / 2, y: box.top - height - 4 }))
	})
	document.addEventListener('pointerdown', e => {
		if (!menuEl.contains(e.target)) close()
	})
	window.addEventListener('blur', close)
	window.addEventListener('resize', close)

	document.addEventListener('keydown', e => {
		if (menuEl.hidden) return
		if (e.key === 'Escape') return close()
		const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
		if (!step) return
		e.preventDefault()
		const buttons = [...menuEl.querySelectorAll('button:enabled')]
		if (!buttons.length) return
		const index = buttons.indexOf(document.activeElement)
		buttons[(index + step + buttons.length) % buttons.length].focus()
	})
}

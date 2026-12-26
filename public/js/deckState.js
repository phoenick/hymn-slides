// Navigation rules shared by the server and the pages, so that a page behaves
// the same when it has to work alone.
//
// session: { name, items: [{ id, type, code, title, category, slides }], warnings }
// pos:     { itemId, slide, blank, size }
//          size is the ideal text size, as a percentage of the square

export const DEFAULT_SIZE = 8
export const MIN_SIZE = 4
export const MAX_SIZE = 16

function fixSize(size) {
	return Number.isFinite(size) ? Math.max(MIN_SIZE, Math.min(size, MAX_SIZE)) : DEFAULT_SIZE
}

export function currentItem(session, pos) {
	return session?.items.find(item => item.id === pos.itemId) ?? null
}

// How an item is named in the pick lists, e.g. "380 - Amazing Grace"
export function itemName({ code, title }) {
	return code ? `${code} - ${title}` : title
}

// Builds a pick list: makeLabel(category) goes above the first item of each
// category, and makeItem(item) is called for every item.
export function listItems(items, makeLabel, makeItem) {
	return items.flatMap((item, i) => {
		const isNew = item.category && item.category !== items[i - 1]?.category
		return isNew ? [makeLabel(item.category), makeItem(item)] : [makeItem(item)]
	})
}

export function currentSlide(session, pos) {
	return currentItem(session, pos)?.slides[pos.slide] ?? null
}

// Returns the nearest valid position (e.g. after the files were edited).
export function fixPosition(session, pos) {
	const item = currentItem(session, pos)
	const size = fixSize(pos.size)
	if (!item) return { itemId: session?.items[0]?.id ?? null, slide: 0, blank: Boolean(pos.blank), size }
	const wanted = Number.isInteger(pos.slide) ? pos.slide : 0
	const slide = Math.max(0, Math.min(wanted, item.slides.length - 1))
	return { itemId: item.id, slide, blank: Boolean(pos.blank), size }
}

export function applyAction(session, pos, action) {
	switch (action.type) {
		case 'next': return fixPosition(session, { ...pos, slide: pos.slide + 1 })
		case 'prev': return fixPosition(session, { ...pos, slide: pos.slide - 1 })
		case 'blank': return { ...pos, blank: Boolean(action.value) }
		case 'resize': return { ...pos, size: fixSize(fixSize(pos.size) + action.by) }
		case 'goto': {
			const target = { itemId: action.itemId, slide: action.slide ?? 0, blank: pos.blank, size: pos.size }
			return currentItem(session, target) ? fixPosition(session, target) : pos
		}
		default: return pos
	}
}

export function samePosition(a, b) {
	return a.itemId === b.itemId && a.slide === b.slide && a.blank === b.blank
		&& fixSize(a.size) === fixSize(b.size)
}

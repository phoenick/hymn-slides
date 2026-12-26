import { applyAction, samePosition } from './deckState.js'

const LOCAL_ACTIONS = new Set(['next', 'prev', 'goto', 'blank', 'resize'])
// A position moved offline is only worth asking about during the same service.
const MOVED_WINDOW = 12 * 60 * 60 * 1000

const DEFAULT_TIMINGS = {
	answer: 1500,   // no reply to an action: assume the server is gone
	silence: 12000, // nothing heard at all (the server speaks every 5 s)
	connect: 4000,  // a connection attempt that hangs
	retry: 1000
}

// Keeps a page in step with the server, and lets it work alone without it.
//
// status: 'online'  - showing what the server says
//         'offline' - no server; actions apply to this page only
//         'choice'  - server is back but this page was moved meanwhile;
//                     still alone until follow() or bring() is called
export class Connection {
	constructor({ url, storage, storageKey, autoRejoin = false, onChange = () => {}, timings = {} }) {
		Object.assign(this, { url, storage, storageKey, autoRejoin, onChange })
		this.timings = { ...DEFAULT_TIMINGS, ...timings }
		this.status = 'offline'
		this.view = { sessions: [], session: null, pos: { itemId: null, slide: 0, blank: false } }
		this.moved = false
		this.server = null
		this.pending = []
		this.nextId = 1
		this.#restore()
	}

	start() {
		this.onChange(this)
		this.#connect()
		this.watchdog = setInterval(() => this.#watch(), Math.min(1000, this.timings.silence / 4))
	}

	stop() {
		clearInterval(this.watchdog)
		clearTimeout(this.retryTimer)
		this.#dropSocket()
	}

	send(action) {
		if (this.status !== 'online') {
			this.#applyLocally([action])
			this.#settle()
			return
		}
		const id = this.nextId++
		const timer = setTimeout(() => this.#lost(), this.timings.answer)
		this.pending.push({ id, action, timer })
		this.ws.send(JSON.stringify({ ...action, id }))
	}

	// "Follow the others"
	follow() {
		if (this.status !== 'choice') return
		this.moved = false
		this.#settle()
	}

	// "Bring the others here". We rejoin once the server reports our position.
	bring() {
		if (this.status !== 'choice') return
		const { session, pos } = this.view
		this.ws.send(JSON.stringify({ type: 'restore', session: session.name, pos }))
	}

	#connect() {
		clearTimeout(this.retryTimer)
		this.server = null
		this.connected = false
		this.lastHeard = Date.now()
		const ws = new WebSocket(this.url)
		this.ws = ws
		// Events from a socket we already gave up on are ignored.
		ws.addEventListener('message', event => {
			if (this.ws !== ws) return
			let message
			try {
				message = JSON.parse(event.data)
			} catch {
				return
			}
			this.#receive(message)
		})
		ws.addEventListener('close', () => {
			if (this.ws === ws) this.#lost()
		})
	}

	#receive({ ack, ...snapshot }) {
		this.connected = true
		this.lastHeard = Date.now()
		this.server = snapshot
		if (ack) {
			this.pending = this.pending.filter(p => {
				if (p.id <= ack) clearTimeout(p.timer)
				return p.id > ack
			})
		}
		this.#settle()
	}

	// Works out which position to show, and the status.
	#settle() {
		const before = JSON.stringify([this.status, this.view, this.moved])
		if (!this.server) {
			this.status = 'offline'
		} else if (this.moved && !this.autoRejoin && !this.#agrees()) {
			this.status = 'choice'
		} else {
			this.moved = false
			this.view = this.server
			this.status = 'online'
		}
		if (JSON.stringify([this.status, this.view, this.moved]) === before) return
		this.#save()
		this.onChange(this)
	}

	#agrees() {
		return this.view.session?.name === this.server.session?.name
			&& samePosition(this.view.pos, this.server.pos)
	}

	#applyLocally(actions) {
		for (const action of actions) {
			if (!LOCAL_ACTIONS.has(action.type) || !this.view.session) continue
			const pos = applyAction(this.view.session, this.view.pos, action)
			if (samePosition(pos, this.view.pos)) continue
			this.view = { ...this.view, pos }
			this.moved = true
			this.#save()
			this.onChange(this)
		}
	}

	#lost() {
		this.#dropSocket()
		const unanswered = this.pending
		this.pending = []
		unanswered.forEach(p => clearTimeout(p.timer))
		this.server = null
		this.#settle()
		this.#applyLocally(unanswered.map(p => p.action))
		clearTimeout(this.retryTimer)
		this.retryTimer = setTimeout(() => this.#connect(), this.timings.retry)
	}

	#dropSocket() {
		const ws = this.ws
		this.ws = null
		ws?.close()
	}

	#watch() {
		if (!this.ws) return
		const limit = this.connected ? this.timings.silence : this.timings.connect
		if (Date.now() - this.lastHeard > limit) this.#lost()
	}

	#save() {
		try {
			this.storage.setItem(this.storageKey, JSON.stringify({ view: this.view, moved: this.moved, savedAt: Date.now() }))
		} catch (err) {
			console.warn('Could not save locally', err)
		}
	}

	#restore() {
		try {
			const saved = JSON.parse(this.storage.getItem(this.storageKey))
			if (!saved?.view?.pos) return
			this.view = saved.view
			this.moved = saved.moved && Date.now() - saved.savedAt < MOVED_WINDOW
		} catch (err) {
			console.warn('Could not read the local copy', err)
		}
	}
}

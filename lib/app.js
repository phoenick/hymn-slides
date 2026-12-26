import Fastify from 'fastify'
import fastifyStatic from '@fastify/static'
import websocket from '@fastify/websocket'
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { applyAction, currentItem, DEFAULT_SIZE, fixPosition } from '../public/js/deckState.js'
import { Library, pickSession } from './library.js'

const RESUME_WINDOW = 12 * 60 * 60 * 1000
const START = { itemId: null, slide: 0, blank: false, size: DEFAULT_SIZE }

// Throws a SessionError if the session to start with can't be parsed.
export async function buildApp({ root, stateFile = path.join(root, '.state.json'), heartbeat = 5000 }) {
	const library = new Library(root)
	const clients = new Set()
	let sessions = await library.sessionNames()
	let session = null
	let pos = START
	let problems = [] // why the last load or reload was refused

	const snapshot = extra => JSON.stringify({ sessions, session, pos, problems, ...extra })

	function save() {
		try {
			writeFileSync(stateFile, JSON.stringify({ session: session?.name, pos, savedAt: Date.now() }))
		} catch (err) {
			console.error('Could not save the current position:', err.message)
		}
	}

	async function resume() {
		let saved = null
		try {
			saved = JSON.parse(readFileSync(stateFile, 'utf8'))
		} catch { /* first run, or unreadable: start fresh */ }

		if (saved?.session && saved.pos && Date.now() - saved.savedAt < RESUME_WINDOW) {
			session = await library.loadSession(saved.session)
			if (session) pos = fixPosition(session, saved.pos)
		}
		if (!session) {
			// sv-SE formats local dates as YYYY-MM-DD
			const name = pickSession(sessions, new Date().toLocaleDateString('sv-SE'))
			session = name && await library.loadSession(name)
			// The text size is kept from one service to the next
			pos = fixPosition(session, { ...START, size: saved?.pos?.size })
		}
	}

	async function handle(action) {
		switch (action.type) {
			case 'load':
			case 'restore': {
				sessions = await library.sessionNames()
				let next = session
				if (action.type === 'load' || action.session !== session?.name) {
					next = await library.loadSession(String(action.session))
				}
				if (!next) return
				// Never move everyone to slide 1 because one page has a hymn we don't
				if (action.type === 'restore' && !currentItem(next, action.pos ?? {})) return
				session = next
				problems = []
				pos = fixPosition(session, action.type === 'restore' ? { ...START, size: pos.size, ...action.pos } : { ...START, blank: pos.blank, size: pos.size })
				return
			}
			case 'reload': {
				sessions = await library.sessionNames()
				const next = session
					? await library.loadSession(session.name)
					: await library.loadSession(pickSession(sessions, new Date().toLocaleDateString('sv-SE')) ?? '')
				if (!next) return
				session = next
				problems = []
				pos = fixPosition(session, pos)
				return
			}
			default:
				pos = applyAction(session, pos, action)
		}
	}

	function broadcast(sender, ack) {
		const message = snapshot()
		for (const client of clients) {
			if (client !== sender) client.send(message)
		}
		sender?.send(snapshot({ ack }))
	}

	await resume()

	const app = Fastify()
	await app.register(websocket)
	await app.register(fastifyStatic, { root: path.join(root, 'public') })

	// Actions run one at a time, in the order they arrive.
	let queue = Promise.resolve()

	app.get('/ws', { websocket: true }, socket => {
		clients.add(socket)
		socket.on('close', () => clients.delete(socket))
		socket.on('error', () => clients.delete(socket))
		socket.on('message', raw => {
			let action
			try {
				action = JSON.parse(raw.toString())
			} catch {
				return
			}
			if (typeof action?.type !== 'string') return
			queue = queue.then(async () => {
				await handle(action)
				save()
			}).catch(err => {
				// Keep showing the session we have, and say what is wrong
				problems = err.problems ?? [`Something went wrong: ${err.message}`]
				console.error('Action failed:', err.problems?.join('\n') ?? err)
			}).then(() => broadcast(socket, action.id))
		})
		socket.send(snapshot())
	})

	const timer = setInterval(() => broadcast(), heartbeat)
	app.addHook('onClose', async () => clearInterval(timer))
	return app
}

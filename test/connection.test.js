import test from 'node:test'
import assert from 'node:assert/strict'
import net from 'node:net'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { buildApp } from '../lib/app.js'
import { Connection } from '../public/js/connection.js'

const timings = { answer: 150, silence: 400, connect: 300, retry: 50 }

async function until(check, what) {
	for (let i = 0; i < 200; i++) {
		if (check()) return
		await sleep(20)
	}
	assert.fail(`timed out: ${what}`)
}

class MemoryStorage extends Map {
	getItem(k) { return this.get(k) ?? null }
	setItem(k, v) { this.set(k, v) }
}

// A server behind a small proxy, so the network can go silent without closing.
async function setup(t) {
	const root = await mkdtemp(path.join(os.tmpdir(), 'slides-'))
	for (const dir of ['hymns', 'passages', 'sessions', 'public']) await mkdir(path.join(root, dir))
	await writeFile(path.join(root, 'passages', 'p.txt'), ['ΘΕΜΑ: x', ...'abcde'].join('\nΑΝΑΓΝΩΣΜΑ: r\n'))
	await writeFile(path.join(root, 'hymns', '1-H.txt'), '1\n\n2\n\n3')
	await writeFile(path.join(root, 'sessions', 's.txt'), 'p\n1-H')

	const env = { root, app: null, silent: false, sockets: new Set(), pages: [] }
	let port
	env.startServer = async () => {
		env.app = await buildApp({ root, heartbeat: 80 })
		await env.app.listen({ port: port ?? 0, host: '127.0.0.1' })
		port = env.app.server.address().port
	}
	env.stopServer = async () => { await env.app?.close(); env.app = null }
	await env.startServer()

	const proxy = net.createServer(client => {
		const upstream = net.connect(port, '127.0.0.1')
		for (const [from, to] of [[client, upstream], [upstream, client]]) {
			env.sockets.add(from)
			from.on('data', d => { if (!env.silent) to.write(d) })
			from.on('close', () => { env.sockets.delete(from); to.destroy() })
			from.on('error', () => {})
		}
	})
	await new Promise(resolve => proxy.listen(0, '127.0.0.1', resolve))

	env.page = (options = {}) => {
		const { direct, ...rest } = options
		const page = new Connection({
			url: `ws://127.0.0.1:${direct ? port : proxy.address().port}/ws`,
			storage: new MemoryStorage(), storageKey: 'k', timings, ...rest
		})
		env.pages.push(page)
		page.start()
		return page
	}
	t.after(async () => {
		env.pages.forEach(p => p.stop())
		env.sockets.forEach(s => s.destroy())
		proxy.close()
		await env.stopServer()
		await rm(root, { recursive: true })
	})
	return env
}

const online = page => until(() => page.status === 'online', 'online')
const slideIs = (page, n) => until(() => page.view.pos.slide === n, `slide ${n}, is ${page.view.pos.slide}`)

test('pages stay in step; late joiners, bad messages, reload and restart', async t => {
	const env = await setup(t)
	const a = env.page(), b = env.page()
	await online(a); await online(b)

	a.send({ type: 'next' }); a.send({ type: 'next' })
	await slideIs(b, 2)
	b.send({ type: 'prev' })
	await slideIs(a, 1)

	for (const bad of ['{', 'null', '5', '{"type":"load"}', '{"type":"load","session":"../x"}', '{"type":"restore"}', '{"type":"goto"}']) a.ws.send(bad)
	const late = env.page()
	await online(late)
	assert.equal(late.view.pos.slide, 1)

	await writeFile(path.join(env.root, 'hymns', '2-New.txt'), 'new')
	await writeFile(path.join(env.root, 'sessions', 's.txt'), 'p\n1-H\n2-New')
	a.send({ type: 'reload' })
	await until(() => b.view.session.items.length === 3, 'reloaded')
	assert.equal(b.view.pos.slide, 1)

	await env.stopServer()
	await until(() => a.status === 'offline', 'offline')
	await env.startServer()
	await online(a); await online(b)
	assert.equal(a.view.pos.slide, 1)
	assert.equal(b.view.pos.slide, 1)
})

test('silent network: no click is lost, then both reconnection choices', async t => {
	const env = await setup(t)
	const laptop = env.page(), obs = env.page({ direct: true })
	await online(laptop); await online(obs)

	for (const choose of ['follow', 'bring']) {
		const start = laptop.view.pos.slide
		env.silent = true
		laptop.send({ type: 'next' }); laptop.send({ type: 'next' })
		await slideIs(laptop, start + 2)
		assert.equal(laptop.status, 'offline')
		assert.equal(obs.view.pos.slide, start)

		env.silent = false
		env.sockets.forEach(s => s.destroy())
		await until(() => laptop.status === 'choice', 'choice')
		assert.equal(laptop.view.pos.slide, start + 2)
		laptop.send({ type: 'next' }) // still alone
		assert.equal(laptop.view.pos.slide, start + 3)
		await sleep(150)
		assert.equal(obs.view.pos.slide, start)

		laptop[choose]()
		await online(laptop)
		const expected = choose === 'follow' ? start : start + 3
		await slideIs(laptop, expected); await slideIs(obs, expected)
	}
})

test('an unmoved page rejoins by itself, and so does OBS even if moved', async t => {
	const env = await setup(t)
	const still = env.page(), obs = env.page({ autoRejoin: true }), other = env.page({ direct: true })
	await online(still); await online(obs); await online(other)
	env.silent = true
	await until(() => still.status === 'offline' && obs.status === 'offline', 'silence noticed')
	obs.send({ type: 'blank', value: true })
	assert.equal(obs.view.pos.blank, true)
	other.send({ type: 'goto', itemId: 'hymn:1-H', slide: 2 })
	env.silent = false
	env.sockets.forEach(s => s.destroy())
	for (const page of [still, obs]) {
		await online(page)
		assert.deepEqual(page.view.pos, { itemId: 'hymn:1-H', slide: 2, blank: false, size: 8 })
	}
})

test('refresh while the server is down keeps slide, text and the choice', async t => {
	const env = await setup(t)
	const storage = new MemoryStorage()
	const before = env.page({ storage })
	await online(before)
	await env.stopServer()
	await until(() => before.status === 'offline', 'offline')
	before.send({ type: 'goto', itemId: 'hymn:1-H', slide: 1 })
	before.stop()

	const after = env.page({ storage })
	assert.deepEqual(after.view.pos, { itemId: 'hymn:1-H', slide: 1, blank: false, size: 8 })
	after.send({ type: 'next' })
	assert.equal(after.view.pos.slide, 2)
	assert.equal(after.view.session.items[1].slides[2].body, '3')

	await env.startServer()
	await until(() => after.status === 'choice', 'choice')
})

test('bringing a hymn the server does not have moves nobody', async t => {
	const env = await setup(t)
	const a = env.page()
	await online(a)
	a.send({ type: 'next' })
	await slideIs(a, 1)
	a.ws.send(JSON.stringify({ type: 'restore', session: 's', pos: { itemId: 'gone', slide: 0 } }))
	await sleep(150)
	assert.equal(a.view.pos.slide, 1)
})

test('a session that cannot be parsed stops the start, but not a running service', async t => {
	const env = await setup(t)
	const file = path.join(env.root, 'sessions', 's.txt')
	const a = env.page()
	await online(a)
	a.send({ type: 'next' })
	await slideIs(a, 1)

	await writeFile(file, 'p\nΚΑΤΗΓΟΡΑ: A\n1-H')
	a.send({ type: 'reload' })
	await until(() => a.view.problems.length === 1, 'problem reported')
	assert.equal(a.view.session.items.length, 2)
	assert.equal(a.view.pos.slide, 1)

	await env.stopServer()
	await assert.rejects(env.startServer(), err => /line 2/.test(err.problems[0]))

	await writeFile(file, 'p\nΚΑΤΗΓΟΡΙΑ: A\n1-H')
	await env.startServer()
	await online(a)
	assert.deepEqual(a.view.problems, [])
	assert.equal(a.view.session.items[1].category, 'A')
})

test('text size reaches every page and is kept for the next service', async t => {
	const env = await setup(t)
	const a = env.page(), b = env.page()
	await online(a); await online(b)
	a.send({ type: 'resize', by: 0.5 }); a.send({ type: 'resize', by: 0.5 })
	await until(() => b.view.pos.size === 9, 'size 9')
	b.send({ type: 'load', session: 's' })
	b.send({ type: 'next' })
	await slideIs(a, 1)
	assert.equal(a.view.pos.size, 9)

	// A week later: back to the first slide, same size
	await env.stopServer()
	const stateFile = path.join(env.root, '.state.json')
	const saved = JSON.parse(await readFile(stateFile, 'utf8'))
	await writeFile(stateFile, JSON.stringify({ ...saved, savedAt: 0 }))
	await env.startServer()
	await online(a)
	assert.equal(a.view.pos.slide, 0)
	assert.equal(a.view.pos.size, 9)
})

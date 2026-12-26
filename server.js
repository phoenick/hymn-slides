import os from 'node:os'
import { buildApp } from './lib/app.js'

const port = Number(process.env.PORT) || 3000
const app = await buildApp({ root: import.meta.dirname })

try {
	await app.listen({ port, host: '0.0.0.0' })
} catch (err) {
	console.error(err.code === 'EADDRINUSE'
		? `Port ${port} is already in use. Is the server already running?`
		: err)
	process.exit(1)
}

const addresses = Object.values(os.networkInterfaces()).flat()
	.filter(a => a.family === 'IPv4' && !a.internal)
	.map(a => a.address)

console.log('Server running. Leave this window open.\n')
console.log('On this PC (OBS):')
console.log(`  Slides:   http://localhost:${port}/?controls=0`)
console.log(`  Controls: http://localhost:${port}/control.html`)
console.log('\nOn other devices:')
for (const address of addresses) {
	console.log(`  Slides:   http://${address}:${port}/`)
	console.log(`  Controls: http://${address}:${port}/control.html`)
}

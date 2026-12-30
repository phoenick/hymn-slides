import os from 'node:os'
import { buildApp } from './lib/app.js'
import { Library } from './lib/library.js'

const port = Number(process.env.PORT) || 3000

let app
try {
	app = await buildApp({ root: import.meta.dirname })
} catch (err) {
	if (!err.problems) throw err
	console.error('ERROR: the server did not start, because the session file has mistakes:\n')
	for (const problem of err.problems) console.error(`  - ${problem}`)
	console.error('\nFix the file and start the server again.')
	process.exit(1)
}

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

// Problems are only reported: the rest of a session still works.
const library = new Library(import.meta.dirname)
const duplicates = await library.duplicateCodes()
if (duplicates.length) {
	console.warn('\nWARNING: these codes are used by more than one hymn file:')
	for (const duplicate of duplicates) console.warn(`  - ${duplicate}`)
}
const checked = await library.checkSessions()
const broken = checked.filter(session => session.warnings.length)
if (!checked.length) {
	console.warn('\nWARNING: there are no session files in the sessions folder.')
} else if (!broken.length) {
	console.log(`\nSession check: OK (${checked.length} checked, all files found)`)
} else {
	console.warn(`\nWARNING: problems in ${broken.length} of ${checked.length} sessions:`)
	for (const { name, warnings } of broken) {
		console.warn(`  sessions/${name}.txt`)
		for (const warning of warnings) console.warn(`    - ${warning}`)
	}
	console.warn('Fix the files, then press the reload button on the control page.')
}

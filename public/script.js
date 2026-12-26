const status = document.querySelector('#status')
const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
const socket = new WebSocket(`${protocol}//${location.host}/ws`)

socket.addEventListener('open', () => socket.send('hi from client'))
socket.addEventListener('message', event => status.textContent = event.data)
socket.addEventListener('close', () => status.textContent = 'Disconnected')

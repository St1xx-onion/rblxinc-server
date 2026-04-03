const express = require('express');
const { WebSocketServer } = require('ws');
const http = require('http');

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// Хранилище игроков: { id, x, y, z, ws }
const players = new Map();

app.get('/', (req, res) => res.send('rblxinc voice server running'));

wss.on('connection', (ws) => {
  let playerId = null;

  ws.on('message', (data) => {
    const msg = JSON.parse(data);

    // Игрок регистрируется
    if (msg.type === 'join') {
      playerId = msg.id;
      players.set(playerId, { id: playerId, x: 0, y: 0, z: 0, ws });
      console.log(`Player joined: ${playerId}`);
    }

    // Игрок обновляет позицию
    if (msg.type === 'position') {
      const player = players.get(playerId);
      if (player) {
        player.x = msg.x;
        player.y = msg.y;
        player.z = msg.z;
        checkProximity(playerId);
      }
    }

    // WebRTC сигналы (offer/answer/candidate)
    if (msg.type === 'signal') {
      const target = players.get(msg.to);
      if (target && target.ws.readyState === 1) {
        target.ws.send(JSON.stringify({ type: 'signal', from: playerId, data: msg.data }));
      }
    }
  });

  ws.on('close', () => {
    if (playerId) {
      players.delete(playerId);
      console.log(`Player left: ${playerId}`);
    }
  });
});

function checkProximity(id) {
  const MAX_DISTANCE = 50; // максимальная дальность голоса
  const p1 = players.get(id);
  if (!p1) return;

  for (const [otherId, p2] of players) {
    if (otherId === id) continue;
    const dist = Math.sqrt(
      Math.pow(p1.x - p2.x, 2) +
      Math.pow(p1.y - p2.y, 2) +
      Math.pow(p1.z - p2.z, 2)
    );

    const volume = Math.max(0, 1 - dist / MAX_DISTANCE);

    // Сообщаем обоим игрокам о близости
    if (p1.ws.readyState === 1)
      p1.ws.send(JSON.stringify({ type: 'proximity', with: otherId, volume }));
    if (p2.ws.readyState === 1)
      p2.ws.send(JSON.stringify({ type: 'proximity', with: id, volume }));
  }
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));

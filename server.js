
const express = require("express");
const http = require("http");
const WebSocket = require("ws");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);

const wss = new WebSocket.Server({
  server,
  path: "/game"
});

const PORT = process.env.PORT || 3000;
const WORLD = { width: 2600, height: 1900 };
const players = new Map();

app.get("/", (req, res) => {
  res.send("Jeet Shahr Online Server Running");
});

app.get("/status", (req, res) => {
  res.json({
    game: "Jeet Shahr",
    status: "online",
    players: players.size,
    world: WORLD
  });
});

function send(ws, data) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(data));
  }
}

function broadcast(data, except = null) {
  for (const client of wss.clients) {
    if (client !== except) send(client, data);
  }
}

wss.on("connection", (ws) => {
  const id = crypto.randomUUID();

  const player = {
    id,
    name: "بازیکن",
    x: 1300,
    y: 950,
    sit: false,
    online: true
  };

  players.set(id, player);

  send(ws, {
    type: "welcome",
    id,
    world: WORLD,
    players: [...players.values()]
  });

  broadcast({
    type: "player_join",
    player
  }, ws);

  ws.on("message", (raw) => {
    try {
      if (raw.length > 2048) return;

      const data = JSON.parse(raw.toString());

      if (data.type === "join") {
        player.name = String(data.name || "بازیکن").slice(0, 20);
      }

      if (data.type === "move") {
        const x = Number(data.x);
        const y = Number(data.y);

        if (!Number.isFinite(x) || !Number.isFinite(y)) return;

        player.x = Math.max(0, Math.min(WORLD.width, x));
        player.y = Math.max(0, Math.min(WORLD.height, y));
        player.sit = Boolean(data.sit);

        broadcast({
          type: "player_update",
          player
        }, ws);
      }
    } catch {
      send(ws, { type: "error", message: "Invalid message" });
    }
  });

  ws.on("close", () => {
    players.delete(id);

    broadcast({
      type: "player_leave",
      id
    });
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Jeet Shahr running on port ${PORT}`);
});

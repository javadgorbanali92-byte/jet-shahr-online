
const express = require("express");
const http = require("http");
const WebSocket = require("ws");
const crypto = require("crypto");
const path = require("path");

const app = express();
const server = http.createServer(app);

const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, "public")));

const WORLD = {
  width: 3200,
  height: 2400
};

const players = new Map();

const wss = new WebSocket.Server({
  server,
  path: "/game"
});

function send(ws, data) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(data));
  }
}

function broadcast(data, except = null) {
  const message = JSON.stringify(data);

  for (const client of wss.clients) {
    if (
      client !== except &&
      client.readyState === WebSocket.OPEN
    ) {
      client.send(message);
    }
  }
}

// Check disconnected players
const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) {
      ws.terminate();
      continue;
    }

    ws.isAlive = false;
    ws.ping();
  }
}, 10000);

wss.on("close", () => {
  clearInterval(heartbeat);
});

// Player connection
wss.on("connection", (ws) => {
  ws.isAlive = true;

  ws.on("pong", () => {
    ws.isAlive = true;
  });

  const id = crypto.randomUUID();

  const player = {
    id,
    name: "Player",
    x: 1600,
    y: 1200,
    sit: false
  };

  players.set(id, player);

  send(ws, {
    type: "welcome",
    id,
    world: WORLD,
    players: Array.from(players.values())
  });

  broadcast({
    type: "player_join",
    player
  }, ws);

  ws.on("message", (raw) => {
    try {
      const data = JSON.parse(raw.toString());

      if (data.type === "join") {
        if (typeof data.name === "string") {
          player.name =
            data.name.trim().slice(0, 20) || "Player";
        }

        broadcast({
          type: "player_update",
          player
        });
      }

      if (data.type === "move") {
        const x = Number(data.x);
        const y = Number(data.y);

        if (!Number.isFinite(x) || !Number.isFinite(y)) {
          return;
        }

        player.x = Math.max(
          0,
          Math.min(WORLD.width, x)
        );

        player.y = Math.max(
          0,
          Math.min(WORLD.height, y)
        );

        player.sit = Boolean(data.sit);

        broadcast({
          type: "player_update",
          player
        });
      }

    } catch (error) {
      console.error("Invalid message:", error.message);
    }
  });

  // Remove player after disconnect
  ws.on("close", () => {
    if (players.has(id)) {
      players.delete(id);

      broadcast({
        type: "player_leave",
        id
      });
    }
  });

  ws.on("error", (error) => {
    console.error("WebSocket error:", error.message);
  });
});

// Status
app.get("/status", (req, res) => {
  res.json({
    status: "online",
    players: players.size,
    world: WORLD
  });
});

app.get("/health", (req, res) => {
  res.send("OK");
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(
    `Jeet Shahr Online running on port ${PORT}`
  );
});

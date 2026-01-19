import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { WebSocketServer } from "ws";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { GameManager } from "./game.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const server = createServer(app);
const wss = new WebSocketServer({ server });

// Game manager instance
const gameManager = new GameManager();

// Connected clients: Map<WebSocket, { userId, username, avatar }>
const clients = new Map();

// ===== Middleware =====
app.use(express.json());

// ===== Discord OAuth Token Exchange =====
app.post("/api/token", async (req, res) => {
  const { code } = req.body;

  try {
    const response = await fetch("https://discord.com/api/oauth2/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: process.env.DISCORD_CLIENT_ID,
        client_secret: process.env.DISCORD_CLIENT_SECRET,
        grant_type: "authorization_code",
        code: code,
      }),
    });

    const data = await response.json();

    if (data.error) {
      console.error("Token exchange error:", data);
      return res.status(400).json({ error: data.error });
    }

    res.json({ access_token: data.access_token });
  } catch (error) {
    console.error("Token exchange failed:", error);
    res.status(500).json({ error: "Token exchange failed" });
  }
});

// ===== Serve Static Files =====
// In development, Vite handles this
// In production, serve from dist folder
if (process.env.NODE_ENV === "production") {
  app.use(express.static(join(__dirname, "../dist")));
} else {
  // Development mode - use Vite
  const { createServer: createViteServer } = await import("vite");
  const vite = await createViteServer({
    server: {
      middlewareMode: true,
      allowedHosts: true,
    },
    root: join(__dirname, "../client"),
    appType: "spa",
  });
  app.use(vite.middlewares);
}

// ===== WebSocket Handling =====
wss.on("connection", (ws) => {
  console.log("New WebSocket connection");

  ws.on("message", (data) => {
    try {
      const message = JSON.parse(data.toString());
      handleMessage(ws, message);
    } catch (error) {
      console.error("Invalid message:", error);
    }
  });

  ws.on("close", () => {
    const client = clients.get(ws);
    if (client) {
      console.log(`${client.username} disconnected`);
      clients.delete(ws);
    }
  });
});

async function handleMessage(ws, message) {
  switch (message.type) {
    case "register": {
      const { user } = message;
      clients.set(ws, user);
      console.log(`${user.username} registered`);

      // Send current game state
      ws.send(
        JSON.stringify({
          type: "game_state",
          state: gameManager.getClientState(),
        }),
      );
      break;
    }

    case "join": {
      const client = clients.get(ws);
      if (!client) return;

      const result = gameManager.joinGame(client);

      if (result.success) {
        // Broadcast to all clients
        broadcast({
          type: "player_joined",
          username: client.username,
        });

        broadcastGameState();
      } else {
        ws.send(
          JSON.stringify({
            type: "error",
            message: result.error,
          }),
        );
      }
      break;
    }

    case "guess": {
      const client = clients.get(ws);
      if (!client) return;

      // submitGuess is now async
      const result = await gameManager.submitGuess(
        message.userId,
        message.word,
      );

      if (result.success) {
        ws.send(
          JSON.stringify({
            type: "guess_received",
          }),
        );

        broadcastGameState();

        // Check if round is complete
        if (result.roundComplete) {
          const roundResults = gameManager.revealRound();

          broadcast({
            type: "round_complete",
            results: roundResults,
            state: gameManager.getClientState(),
          });

          // Check for winner
          if (result.winner) {
            broadcast({
              type: "winner",
              winner: result.winner,
              word: gameManager.getTargetWord(),
            });

            // Start new game after delay
            setTimeout(() => {
              gameManager.startNewWord();
              broadcastGameState();
            }, 5000);
          }
        }
      } else {
        ws.send(
          JSON.stringify({
            type: "error",
            message: result.error,
          }),
        );
      }
      break;
    }
  }
}

function broadcast(message) {
  const data = JSON.stringify(message);
  for (const [ws] of clients) {
    if (ws.readyState === ws.OPEN) {
      ws.send(data);
    }
  }
}

function broadcastGameState() {
  broadcast({
    type: "game_state",
    state: gameManager.getClientState(),
  });
}

// ===== Daily Reset Check =====
// Check every hour if we need to reset for a new day
setInterval(
  () => {
    if (gameManager.checkDailyReset()) {
      const previousWord = gameManager.getTargetWord();
      gameManager.startNewWord();

      broadcast({
        type: "new_day",
        previousWord: previousWord,
      });

      broadcastGameState();
    }
  },
  60 * 60 * 1000,
); // Check every hour

// ===== Start Server =====
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`🎮 Hot or Cold server running on port ${PORT}`);
});

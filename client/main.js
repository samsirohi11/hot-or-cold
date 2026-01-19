import { DiscordSDK } from "@discord/embedded-app-sdk";

// ===== Discord SDK Setup =====
const clientId = import.meta.env.VITE_DISCORD_CLIENT_ID;
console.log("Client ID:", clientId);

if (!clientId) {
  document.body.innerHTML = `
    <div style="color: #ff6b35; padding: 20px; text-align: center;">
      <h2>Missing Client ID</h2>
      <p>VITE_DISCORD_CLIENT_ID is not set in your .env file</p>
    </div>
  `;
  throw new Error("Missing VITE_DISCORD_CLIENT_ID");
}

const discordSdk = new DiscordSDK(clientId);

let currentUser = null;
let ws = null;
let gameState = null;

// ===== DOM Elements =====
const elements = {
  loading: document.getElementById("loading"),
  game: document.getElementById("game"),
  roundNumber: document.getElementById("round-number"),
  mysteryWord: document.getElementById("mystery-word"),
  hintText: document.getElementById("hint-text"),
  guessInput: document.getElementById("guess-input"),
  guessBtn: document.getElementById("guess-btn"),
  guessFeedback: document.getElementById("guess-feedback"),
  playersList: document.getElementById("players-list"),
  joinBtn: document.getElementById("join-btn"),
  scoreboard: document.getElementById("scoreboard"),
  winnerOverlay: document.getElementById("winner-overlay"),
  winnerName: document.getElementById("winner-name"),
  winningWord: document.getElementById("winning-word"),
};

// ===== Initialize Discord SDK =====
async function initDiscord() {
  try {
    console.log("Step 1: Waiting for Discord SDK ready...");
    updateLoadingStatus("Initializing SDK...");

    await discordSdk.ready();
    console.log("Step 2: Discord SDK ready!");
    updateLoadingStatus("Authorizing...");

    // Authorize with Discord
    console.log("Step 3: Requesting authorization...");
    const { code } = await discordSdk.commands.authorize({
      client_id: import.meta.env.VITE_DISCORD_CLIENT_ID,
      response_type: "code",
      state: "",
      prompt: "none",
      scope: ["identify"],
    });
    console.log("Step 4: Got auth code");
    updateLoadingStatus("Getting token...");

    // Exchange code for access token via our backend
    console.log("Step 5: Exchanging code for token...");
    const response = await fetch("/api/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });

    const data = await response.json();
    console.log("Step 6: Token response:", data);

    if (!data.access_token) {
      throw new Error(data.error || "No access token received");
    }
    updateLoadingStatus("Authenticating...");

    // Authenticate with Discord
    console.log("Step 7: Authenticating with Discord...");
    const auth = await discordSdk.commands.authenticate({
      access_token: data.access_token,
    });
    currentUser = auth.user;

    console.log("Step 8: Authenticated as:", currentUser.username);
    updateLoadingStatus("Connecting to game...");

    // Connect to WebSocket
    connectWebSocket();
  } catch (error) {
    console.error("Discord SDK error:", error);
    elements.loading.innerHTML = `
      <p style="color: #ff6b35;">Failed to connect to Discord</p>
      <p style="color: #a0a0b0; font-size: 12px;">${error.message}</p>
      <p style="color: #606070; font-size: 11px; margin-top: 10px;">Check browser console for details</p>
    `;
  }
}

function updateLoadingStatus(status) {
  const loadingText = elements.loading.querySelector("p");
  if (loadingText) {
    loadingText.textContent = status;
  }
}

// ===== WebSocket Connection =====
function connectWebSocket() {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  ws = new WebSocket(`${protocol}//${window.location.host}`);

  ws.onopen = () => {
    console.log("WebSocket connected");
    // Register this player
    ws.send(
      JSON.stringify({
        type: "register",
        user: {
          id: currentUser.id,
          username: currentUser.username,
          avatar: currentUser.avatar,
        },
      }),
    );
  };

  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    handleServerMessage(message);
  };

  ws.onclose = () => {
    console.log("WebSocket disconnected, reconnecting...");
    setTimeout(connectWebSocket, 2000);
  };

  ws.onerror = (error) => {
    console.error("WebSocket error:", error);
  };
}

// ===== Handle Server Messages =====
function handleServerMessage(message) {
  console.log("Server message:", message);

  switch (message.type) {
    case "game_state":
      gameState = message.state;
      updateUI();
      break;

    case "player_joined":
      showFeedback(`${message.username} joined the game!`, "success");
      break;

    case "guess_received":
      showFeedback("Your guess has been submitted!", "success");
      break;

    case "round_complete":
      gameState = message.state;
      updateUI();
      showRoundResults(message.results);
      break;

    case "winner":
      showWinner(message.winner, message.word);
      break;

    case "new_day":
      showFeedback(`Yesterday's word was: ${message.previousWord}`, "success");
      break;

    case "error":
      showFeedback(message.message, "error");
      break;
  }
}

// ===== UI Updates =====
function updateUI() {
  // Hide loading, show game
  elements.loading.classList.add("hidden");
  elements.game.classList.remove("hidden");

  if (!gameState) return;

  // Update round number
  elements.roundNumber.textContent = gameState.currentRound;

  // Update hint text based on game state
  if (gameState.players.length === 0) {
    elements.hintText.textContent = "Join to start playing!";
  } else if (hasPlayerGuessed()) {
    elements.hintText.textContent = "Waiting for other players...";
  } else if (isPlayerInGame()) {
    elements.hintText.textContent = "Your turn to guess!";
  } else {
    elements.hintText.textContent = "Join to start playing!";
  }

  // Update players list
  renderPlayers();

  // Update join button state
  if (isPlayerInGame()) {
    elements.joinBtn.textContent = "Joined ✓";
    elements.joinBtn.classList.add("joined");
    elements.joinBtn.disabled = true;
  } else {
    elements.joinBtn.textContent = "Join Game";
    elements.joinBtn.classList.remove("joined");
    elements.joinBtn.disabled = false;
  }

  // Update guess input state
  const canGuess = isPlayerInGame() && !hasPlayerGuessed();
  elements.guessInput.disabled = !canGuess;
  elements.guessBtn.disabled = !canGuess;

  // Update scoreboard
  renderScoreboard();
}

function renderPlayers() {
  if (!gameState || gameState.players.length === 0) {
    elements.playersList.innerHTML =
      '<p class="empty-state">No players yet</p>';
    return;
  }

  elements.playersList.innerHTML = gameState.players
    .map((player) => {
      const hasGuessed = gameState.guessedThisRound?.includes(player.id);
      const avatarUrl = player.avatar
        ? `https://cdn.discordapp.com/avatars/${player.id}/${player.avatar}.png`
        : null;

      return `
      <div class="player-chip">
        <div class="player-avatar">
          ${
            avatarUrl
              ? `<img src="${avatarUrl}" alt="${player.username}">`
              : player.username.charAt(0).toUpperCase()
          }
        </div>
        <span>${player.username}</span>
        <div class="player-status ${hasGuessed ? "guessed" : ""}">
          ${hasGuessed ? "✓" : ""}
        </div>
      </div>
    `;
    })
    .join("");
}

function renderScoreboard() {
  if (
    !gameState ||
    !gameState.lastRoundResults ||
    gameState.lastRoundResults.length === 0
  ) {
    elements.scoreboard.innerHTML =
      '<p class="empty-state">Waiting for first round...</p>';
    return;
  }

  elements.scoreboard.innerHTML = gameState.lastRoundResults
    .map((result) => {
      const scoreClass = getScoreClass(result.score);
      const emoji = getScoreEmoji(result.score);

      return `
      <div class="score-row">
        <div class="player-info">
          <span>${result.username}</span>
          <span class="guess-word">"${result.word}"</span>
        </div>
        <div class="score ${scoreClass}">
          ${result.score} ${emoji}
        </div>
      </div>
    `;
    })
    .join("");
}

function getScoreClass(score) {
  if (score <= 100) return "hot";
  if (score <= 300) return "warm";
  if (score <= 600) return "cool";
  return "cold";
}

function getScoreEmoji(score) {
  if (score === 0) return "🎯";
  if (score <= 100) return "🔥";
  if (score <= 300) return "♨️";
  if (score <= 600) return "❄️";
  return "🥶";
}

function showRoundResults(results) {
  // Scroll scoreboard into view
  elements.scoreboard.scrollIntoView({ behavior: "smooth" });
}

function showWinner(winner, word) {
  elements.winnerName.textContent = winner.username;
  elements.winningWord.textContent = word;
  elements.winnerOverlay.classList.remove("hidden");

  // Hide after 5 seconds
  setTimeout(() => {
    elements.winnerOverlay.classList.add("hidden");
  }, 5000);
}

function showFeedback(message, type = "") {
  elements.guessFeedback.textContent = message;
  elements.guessFeedback.className = `guess-feedback ${type}`;

  // Clear after 3 seconds
  setTimeout(() => {
    elements.guessFeedback.textContent = "";
  }, 3000);
}

// ===== Helper Functions =====
function isPlayerInGame() {
  if (!gameState || !currentUser) return false;
  return gameState.players.some((p) => p.id === currentUser.id);
}

function hasPlayerGuessed() {
  if (!gameState || !currentUser) return false;
  return gameState.guessedThisRound?.includes(currentUser.id);
}

// ===== Event Handlers =====
elements.joinBtn.addEventListener("click", () => {
  if (!ws || !currentUser) return;

  ws.send(
    JSON.stringify({
      type: "join",
      userId: currentUser.id,
    }),
  );
});

elements.guessBtn.addEventListener("click", submitGuess);

elements.guessInput.addEventListener("keypress", (e) => {
  if (e.key === "Enter") {
    submitGuess();
  }
});

function submitGuess() {
  const word = elements.guessInput.value.trim().toLowerCase();

  if (!word) {
    showFeedback("Please enter a word", "error");
    return;
  }

  if (!ws || !currentUser) {
    showFeedback("Not connected", "error");
    return;
  }

  ws.send(
    JSON.stringify({
      type: "guess",
      userId: currentUser.id,
      word: word,
    }),
  );

  elements.guessInput.value = "";
}

// ===== Start App =====
initDiscord();

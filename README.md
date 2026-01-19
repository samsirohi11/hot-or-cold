# 🔥 Hot or Cold 🥶

A word guessing Discord Activity where players try to guess a secret word. The closer your guess is semantically, the "hotter" (lower) your score!

## Setup

### 1. Create Discord Application

1. Go to [Discord Developer Portal](https://discord.com/developers/applications)
2. Click **New Application** and name it "Hot or Cold"
3. Go to **OAuth2** → Copy your **Client ID** and **Client Secret**
4. Go to **Activities** → Enable Activities
5. Under **URL Mappings**, add:
   - **Target**: `/` → **Prefix**: Your tunnel URL (see step 3)

### 2. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` and add your credentials:

```
DISCORD_CLIENT_ID=your_client_id
DISCORD_CLIENT_SECRET=your_client_secret
VITE_DISCORD_CLIENT_ID=your_client_id
```

### 3. Install & Run

```bash
# Install dependencies
npm install

# Start development server
npm run dev
```

### 4. Create Tunnel (for development)

Discord Activities require HTTPS. Use cloudflared:

```bash
# Install cloudflared (if not installed)
# Windows: winget install Cloudflare.cloudflared
# Mac: brew install cloudflared

# Create tunnel
cloudflared tunnel --url http://localhost:3000
```

Copy the tunnel URL (e.g., `https://random-words.trycloudflare.com`) and add it to your Discord app's URL Mappings.

### 5. Test in Discord

1. Join a voice or text channel
2. Click the **rocket ship** 🚀 icon (Activities)
3. Find "Hot or Cold" under **Developer Activities**
4. Click to launch!

## How to Play

1. **Join**: Click "Join Game" to participate
2. **Guess**: Enter a word and submit
3. **Wait**: Once all players guess, results are revealed
4. **Score**: Lower score = closer to the target word!
   - 🔥 0-100: Very hot!
   - ♨️ 100-300: Warm
   - ❄️ 300-600: Cool
   - 🥶 600+: Cold

5. **Win**: Score exactly 0 to guess the word and win!
6. **Daily Reset**: A new word is chosen each day

## Tech Stack

- **Frontend**: Vanilla JS + Vite
- **Backend**: Node.js + Express + WebSocket
- **Discord**: Embedded App SDK
- **Similarity**: Category-based semantic scoring

## Project Structure

```
hoc/
├── client/
│   ├── index.html     # Game UI
│   ├── main.js        # Discord SDK + WebSocket
│   └── styles.css     # Dark theme styling
├── server/
│   ├── server.js      # Express + WebSocket server
│   ├── game.js        # Game state management
│   ├── similarity.js  # Semantic scoring
│   └── words.js       # 500+ categorized nouns
├── package.json
├── vite.config.js
└── .env               # Your credentials
```

## Upgrading Similarity

The current similarity engine uses category-based scoring. For better semantic similarity, you can upgrade to use word embeddings:

1. Install a word vectors package
2. Update `server/similarity.js` to use cosine similarity

See comments in `similarity.js` for implementation details.

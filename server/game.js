import { readFileSync, writeFileSync, existsSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import {
  calculateSimilarity,
  isWordKnown,
  getRandomWord,
} from "./similarity.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const STATE_FILE = join(__dirname, "../game_state.json");

/**
 * Game state structure:
 * {
 *   targetWord: string,
 *   startDate: string (YYYY-MM-DD),
 *   players: [{ id, username, avatar }],
 *   currentRound: number,
 *   guesses: { [round]: { [userId]: { word, score } } },
 *   guessedThisRound: [userId],
 *   lastRoundResults: [{ userId, username, word, score }],
 * }
 */

export class GameManager {
  constructor() {
    this.state = this.loadState();

    // Check if we need a new word for today
    if (this.checkDailyReset()) {
      this.startNewWord();
    }
  }

  loadState() {
    try {
      if (existsSync(STATE_FILE)) {
        const data = readFileSync(STATE_FILE, "utf-8");
        return JSON.parse(data);
      }
    } catch (error) {
      console.error("Error loading state:", error);
    }

    // Default state
    return this.createNewState();
  }

  saveState() {
    try {
      writeFileSync(STATE_FILE, JSON.stringify(this.state, null, 2));
    } catch (error) {
      console.error("Error saving state:", error);
    }
  }

  createNewState() {
    return {
      targetWord: getRandomWord(),
      startDate: this.getTodayDate(),
      players: [],
      currentRound: 1,
      guesses: {},
      guessedThisRound: [],
      lastRoundResults: [],
    };
  }

  getTodayDate() {
    return new Date().toISOString().split("T")[0];
  }

  checkDailyReset() {
    const today = this.getTodayDate();
    return this.state.startDate !== today;
  }

  startNewWord() {
    const previousWord = this.state.targetWord;

    this.state = {
      targetWord: getRandomWord(),
      startDate: this.getTodayDate(),
      players: this.state.players, // Keep players
      currentRound: 1,
      guesses: {},
      guessedThisRound: [],
      lastRoundResults: [],
    };

    this.saveState();
    console.log(`New word selected: ${this.state.targetWord}`);

    return previousWord;
  }

  getTargetWord() {
    return this.state.targetWord;
  }

  // Get state safe to send to clients (no target word!)
  getClientState() {
    return {
      startDate: this.state.startDate,
      players: this.state.players,
      currentRound: this.state.currentRound,
      guessedThisRound: this.state.guessedThisRound,
      lastRoundResults: this.state.lastRoundResults,
    };
  }

  joinGame(user) {
    // Check if already in game
    if (this.state.players.some((p) => p.id === user.id)) {
      return { success: false, error: "You are already in the game!" };
    }

    this.state.players.push({
      id: user.id,
      username: user.username,
      avatar: user.avatar,
    });

    this.saveState();
    console.log(`${user.username} joined the game`);

    return { success: true };
  }

  // Now async to support transformer embeddings
  async submitGuess(userId, word) {
    // Validate player is in game
    const player = this.state.players.find((p) => p.id === userId);
    if (!player) {
      return { success: false, error: "You must join the game first!" };
    }

    // Check if already guessed this round
    if (this.state.guessedThisRound.includes(userId)) {
      return { success: false, error: "You already guessed this round!" };
    }

    // Normalize word
    const normalizedWord = word.toLowerCase().trim();

    // Check if word is valid
    if (!isWordKnown(normalizedWord)) {
      return {
        success: false,
        error: `"${word}" is not a valid word. Use letters only!`,
      };
    }

    // Calculate similarity score (now async!)
    const score = await calculateSimilarity(
      normalizedWord,
      this.state.targetWord,
    );

    // Store guess
    if (!this.state.guesses[this.state.currentRound]) {
      this.state.guesses[this.state.currentRound] = {};
    }

    this.state.guesses[this.state.currentRound][userId] = {
      word: normalizedWord,
      score: score,
    };

    this.state.guessedThisRound.push(userId);
    this.saveState();

    console.log(
      `${player.username} guessed "${normalizedWord}" - score: ${score}`,
    );

    // Check if all players have guessed
    const allGuessed = this.state.players.every((p) =>
      this.state.guessedThisRound.includes(p.id),
    );

    // Check for winner (score of 0 = exact match, or very close like < 50)
    let winner = null;
    if (score <= 50) {
      winner = player;
    }

    return {
      success: true,
      roundComplete: allGuessed,
      winner: winner,
    };
  }

  revealRound() {
    const roundGuesses = this.state.guesses[this.state.currentRound] || {};

    // Build results with player info, sorted by score
    const results = Object.entries(roundGuesses)
      .map(([odId, guess]) => {
        const player = this.state.players.find((p) => p.id === odId);
        return {
          odId: odId,
          username: player?.username || "Unknown",
          word: guess.word,
          score: guess.score,
        };
      })
      .sort((a, b) => a.score - b.score);

    // Update state
    this.state.lastRoundResults = results;
    this.state.currentRound++;
    this.state.guessedThisRound = [];
    this.saveState();

    return results;
  }
}

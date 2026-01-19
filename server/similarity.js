/**
 * Semantic similarity calculation using word embeddings.
 *
 * For this implementation, we use a simple approach with pre-computed
 * word vectors. In production, you could use:
 * - word2vec-slim package for smaller models
 * - External API (OpenAI embeddings, etc.)
 * - Pre-computed similarity matrix for common words
 */

// For now, we'll implement a simple semantic similarity based on
// word categories and associations. This can be upgraded to use
// actual word embeddings later.

import { WORD_CATEGORIES, ALL_WORDS } from "./words.js";

// Build reverse lookup: word -> category
const wordToCategory = new Map();
const categoryRelations = new Map();

// Initialize category mappings
function initializeMappings() {
  for (const [category, words] of Object.entries(WORD_CATEGORIES)) {
    for (const word of words) {
      if (!wordToCategory.has(word)) {
        wordToCategory.set(word, []);
      }
      wordToCategory.get(word).push(category);
    }
  }

  // Define category relationships (similarity between categories)
  // 0 = same category, higher = more different
  categoryRelations.set("animals-pets", 50);
  categoryRelations.set("animals-nature", 80);
  categoryRelations.set("pets-nature", 100);
  categoryRelations.set("food-kitchen", 60);
  categoryRelations.set("food-nature", 150);
  categoryRelations.set("vehicles-technology", 100);
  categoryRelations.set("sports-games", 80);
  categoryRelations.set("clothing-body", 90);
  categoryRelations.set("furniture-house", 50);
  categoryRelations.set("nature-weather", 70);
  categoryRelations.set("music-entertainment", 60);
  categoryRelations.set("tools-technology", 80);
  categoryRelations.set("places-buildings", 50);
  categoryRelations.set("ocean-nature", 60);
  categoryRelations.set("space-science", 70);
}

initializeMappings();

/**
 * Check if a word is known to our system
 */
export function isWordKnown(word) {
  return ALL_WORDS.has(word.toLowerCase());
}

/**
 * Calculate semantic similarity score between two words.
 * Returns 0 (exact match/very similar) to 1000 (completely unrelated)
 */
export function calculateSimilarity(guess, target) {
  const g = guess.toLowerCase();
  const t = target.toLowerCase();

  // Exact match
  if (g === t) {
    return 0;
  }

  // Get categories for both words
  const guessCategories = wordToCategory.get(g) || [];
  const targetCategories = wordToCategory.get(t) || [];

  // If either word has no categories, return high score
  if (guessCategories.length === 0 || targetCategories.length === 0) {
    return 800 + Math.floor(Math.random() * 200);
  }

  // Check for shared categories
  const sharedCategories = guessCategories.filter((c) =>
    targetCategories.includes(c),
  );

  if (sharedCategories.length > 0) {
    // Same category! Very close
    // Add some variance based on word position in category
    const category = sharedCategories[0];
    const words = WORD_CATEGORIES[category];
    const guessIndex = words.indexOf(g);
    const targetIndex = words.indexOf(t);
    const distance = Math.abs(guessIndex - targetIndex);

    // Score: 10-200 for same category
    return Math.min(200, 10 + distance * 15 + Math.floor(Math.random() * 30));
  }

  // Find closest category relationship
  let minRelationScore = 1000;

  for (const gCat of guessCategories) {
    for (const tCat of targetCategories) {
      // Check both orderings of the pair
      const key1 = `${gCat}-${tCat}`;
      const key2 = `${tCat}-${gCat}`;

      if (categoryRelations.has(key1)) {
        minRelationScore = Math.min(
          minRelationScore,
          categoryRelations.get(key1),
        );
      }
      if (categoryRelations.has(key2)) {
        minRelationScore = Math.min(
          minRelationScore,
          categoryRelations.get(key2),
        );
      }
    }
  }

  // If we found a relation, use it with some variance
  if (minRelationScore < 1000) {
    return minRelationScore + 100 + Math.floor(Math.random() * 100);
  }

  // Completely unrelated categories
  return 500 + Math.floor(Math.random() * 400);
}

/**
 * For future upgrade: use actual word embeddings
 *
 * Example with word2vec-slim or similar:
 *
 * import { WordVectors } from 'word2vec-slim';
 * const vectors = new WordVectors('path/to/vectors.bin');
 *
 * export function calculateSimilarity(guess, target) {
 *   const similarity = vectors.similarity(guess, target);
 *   // Convert similarity (-1 to 1) to score (0 to 1000)
 *   // similarity of 1 = exact match = score 0
 *   // similarity of -1 = opposite = score 1000
 *   return Math.round((1 - similarity) * 500);
 * }
 */

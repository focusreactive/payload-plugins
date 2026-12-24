import { openai } from "@ai-sdk/openai";
import { embed } from "ai";

const MAX_CHARS = 24_000;

export async function generateEmbedding(text: string): Promise<number[]> {
  const { embedding } = await embed({
    model: openai.embedding("text-embedding-3-small"),
    value: text.slice(0, MAX_CHARS),
  });

  return embedding;
}

/** Without an embedding the search still answers from title and summary matches. */
export async function generateQueryEmbedding(query: string): Promise<number[] | null> {
  try {
    return await generateEmbedding(query);
  } catch (error) {
    console.error("[search] embedding failed, matching by text only:", error);
    return null;
  }
}

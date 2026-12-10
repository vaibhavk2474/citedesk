import { get_encoding } from "tiktoken";

const tokenizer = get_encoding("cl100k_base");
const decoder = new TextDecoder("utf-8", { fatal: true });
type ChunkOptions = {
  chunkTokens: number;
  overlapTokens: number;
  fitsModel?: (text: string) => boolean;
};

const defaultOptions: ChunkOptions = { chunkTokens: 600, overlapTokens: 80 };

export type DocumentPage = { pageNumber: number; text: string };
export type DocumentChunk = { pageNumber: number; chunkIndex: number; content: string };

function splitsCharacter(tokens: Uint32Array, boundary: number): boolean {
  if (boundary === tokens.length) return false;

  const nextBytes = tokenizer.decode(tokens.subarray(boundary, boundary + 1));
  return (nextBytes[0] & 0xc0) === 0x80;
}

function chunkEnd(tokens: Uint32Array, start: number, { chunkTokens, overlapTokens }: ChunkOptions): number {
  const limit = Math.min(start + chunkTokens, tokens.length);
  if (limit === tokens.length) return limit;

  // Prefer a nearby line break while keeping most of the token window.
  for (let end = limit; end > limit - overlapTokens; end--) {
    const lastBytes = tokenizer.decode(tokens.subarray(end - 1, end));
    if (lastBytes.at(-1) === 10) return end;
  }

  let end = limit;
  while (splitsCharacter(tokens, end)) end--;
  return end;
}

function splitToFit(text: string, fitsModel: (text: string) => boolean): string[] {
  if (fitsModel(text)) return [text];

  // Keep the original text for citations. MiniLM's decoded tokens can change its spelling or spacing.
  const characters = Array.from(text);
  if (characters.length < 2) throw new Error("A text chunk cannot fit the embedding model.");

  const middle = Math.floor(characters.length / 2);
  let split = middle;
  while (split > Math.floor(middle / 2) && !/\s/u.test(characters[split])) split--;
  if (!/\s/u.test(characters[split])) split = middle;

  const left = characters.slice(0, split).join("").trim();
  const right = characters.slice(split).join("").trim();
  return [...splitToFit(left, fitsModel), ...splitToFit(right, fitsModel)];
}

export function chunkDocumentPages(
  pages: readonly DocumentPage[],
  options: ChunkOptions = defaultOptions,
): DocumentChunk[] {
  const chunks: DocumentChunk[] = [];

  for (const page of pages) {
    const tokens = tokenizer.encode(page.text.trim(), [], []);
    let start = 0;
    let chunkIndex = 0;

    while (start < tokens.length) {
      const end = chunkEnd(tokens, start, options);
      const content = decoder.decode(tokenizer.decode(tokens.subarray(start, end))).trim();
      if (content) {
        const parts = options.fitsModel ? splitToFit(content, options.fitsModel) : [content];
        for (const part of parts) {
          chunks.push({ pageNumber: page.pageNumber, chunkIndex, content: part });
          chunkIndex++;
        }
      }

      if (end === tokens.length) break;

      start = end - options.overlapTokens;
      while (splitsCharacter(tokens, start)) start++;
    }
  }

  return chunks;
}

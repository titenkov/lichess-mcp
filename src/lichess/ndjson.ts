/**
 * Reads up to `limit` JSON values from a newline-delimited stream, then stops the download.
 * Some Lichess streams have no natural end, so there is no way to read one without a limit.
 */
export async function readNdjson(
  body: ReadableStream<Uint8Array>,
  limit: number,
): Promise<unknown[]> {
  const items: unknown[] = [];
  const decoder = new TextDecoder();
  const reader = body.getReader();
  let buffer = "";

  try {
    while (items.length < limit) {
      const { done, value } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });

      const lines = buffer.split("\n");
      buffer = done ? "" : (lines.pop() ?? "");
      for (const line of lines) {
        if (line.trim() !== "" && items.length < limit) items.push(JSON.parse(line));
      }
      if (done) break;
    }
  } finally {
    await reader.cancel();
  }
  return items;
}

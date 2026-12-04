import { z } from "zod";
import type { Match } from "../shared/search.ts";

const MAX_RECORD_LENGTH = 2 * 1024 * 1024;
const PREVIEW_BYTES = 440;
const CONTEXT_BYTES = 24;
const MAX_SEGMENTS = 48;

const matchMessage = z.object({
  type: z.literal("match"),
  data: z.object({
    path: z.object({ text: z.string() }),
    lines: z.union([z.object({ text: z.string() }), z.object({ bytes: z.string() })]),
    line_number: z.number().int().positive(),
    submatches: z.array(z.object({ start: z.number().int().nonnegative(), end: z.number().int().nonnegative() })),
  }),
});

// Read NDJSON from an already decoded stream and discard oversized records before buffering them.
export async function* outputRecords(stream: AsyncIterable<string>): AsyncGenerator<string | null> {
  let record = "";
  let oversized = false;
  for await (const chunk of stream) {
    let start = 0;
    while (start < chunk.length) {
      const newline = chunk.indexOf("\n", start);
      const end = newline < 0 ? chunk.length : newline;
      if (record.length + end - start > MAX_RECORD_LENGTH) {
        record = "";
        oversized = true;
      }
      if (!oversized) record += chunk.slice(start, end);
      if (newline < 0) break;
      yield oversized ? null : record;
      record = "";
      oversized = false;
      start = end + 1;
    }
  }
  if (oversized || record) yield oversized ? null : record;
}

function characterBoundary(bytes: Buffer, offset: number) {
  while (offset > 0 && (bytes[offset] & 0xc0) === 0x80) offset--;
  return offset;
}

export function matchFromRecord(record: string, includesPath: (path: string) => boolean): Match | null {
  const message: unknown = JSON.parse(record);
  if (!message || typeof message !== "object" || !("type" in message) || message.type !== "match") return null;
  const parsed = matchMessage.safeParse(message);
  if (!parsed.success) return null;
  const { data } = parsed.data;
  const path = data.path.text.replace(/^\.\//, "");
  if (!path || path.startsWith("/") || path.split("/").includes("..") || !includesPath(path)) return null;

  const bytes = "text" in data.lines ? Buffer.from(data.lines.text) : Buffer.from(data.lines.bytes, "base64");
  let size = bytes.length;
  if (bytes[size - 1] === 10) size--;
  if (bytes[size - 1] === 13) size--;
  const firstMatch = data.submatches[0]?.start ?? 0;
  const start = firstMatch > CONTEXT_BYTES * 2 ? characterBoundary(bytes, firstMatch - CONTEXT_BYTES) : 0;
  const end = characterBoundary(bytes, Math.min(size, start + PREVIEW_BYTES));
  const segments: Match["segments"] = [];
  if (start > 0) segments.push({ text: "…", highlighted: false });
  let position = start;
  for (const submatch of data.submatches) {
    if (submatch.start >= end || segments.length >= MAX_SEGMENTS) break;
    const from = Math.max(position, submatch.start);
    const to = Math.min(end, submatch.end);
    if (to <= from) continue;
    if (from > position) segments.push({ text: bytes.toString("utf8", position, from), highlighted: false });
    segments.push({ text: bytes.toString("utf8", from, to), highlighted: true });
    position = to;
  }
  if (end > position) segments.push({ text: bytes.toString("utf8", position, end), highlighted: false });
  if (end < size) segments.push({ text: "…", highlighted: false });
  return { path, line: data.line_number, segments };
}

/**
 * Decodes an HTML body to text: BOM first, then the Content-Type charset, then
 * a <meta charset> declaration in the first few KB, then UTF-8. Invalid bytes
 * become U+FFFD instead of throwing.
 */
export function decodeHtml(body: Buffer, headerCharset: string | null): string {
  if (body[0] === 0xef && body[1] === 0xbb && body[2] === 0xbf)
    return decode(body.subarray(3), "utf-8");
  if (body[0] === 0xff && body[1] === 0xfe) return decode(body.subarray(2), "utf-16le");
  if (body[0] === 0xfe && body[1] === 0xff) return decode(body.subarray(2), "utf-16be");

  const declared = headerCharset ?? sniffMetaCharset(body);
  return decode(body, declared ?? "utf-8");
}

function sniffMetaCharset(body: Buffer): string | null {
  const head = body.subarray(0, 4096).toString("latin1");
  const direct = /<meta[^>]+charset\s*=\s*["']?\s*([\w-]+)/i.exec(head);
  return direct?.[1]?.toLowerCase() ?? null;
}

function decode(bytes: Buffer, label: string): string {
  let decoder: TextDecoder;
  try {
    decoder = new TextDecoder(label, { fatal: false });
  } catch {
    decoder = new TextDecoder("utf-8", { fatal: false });
  }
  return decoder.decode(bytes);
}

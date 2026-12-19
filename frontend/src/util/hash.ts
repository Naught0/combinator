/** Cheap, order-independent fingerprint for keying queries on a list of strings */
export const hashList = (items: string[]) => {
  let hash = 5381;
  for (const ch of [...items].sort().join("\n")) {
    hash = ((hash << 5) + hash + ch.charCodeAt(0)) | 0;
  }
  return (hash >>> 0).toString(36);
};

/** Fingerprint of a deck's card list (and format) for change detection */
export const hashDeck = (cardNames: string[], format?: string | null) =>
  hashList([...cardNames, `format:${format ?? ""}`]);

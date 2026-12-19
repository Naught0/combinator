/** Cheap, order-independent fingerprint for keying queries on a list of strings */
export const hashList = (items: string[]) => {
  let hash = 5381;
  for (const ch of [...items].sort().join("\n")) {
    hash = ((hash << 5) + hash + ch.charCodeAt(0)) | 0;
  }
  return (hash >>> 0).toString(36);
};

function foldAccents(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "");
}

export function titleSimilarity(a: string, b: string): number {
  const left = foldAccents(a);
  const right = foldAccents(b);
  if (!left || !right) return 0;
  if (left === right) return 1;
  if (left.includes(right) || right.includes(left)) {
    const shorter = Math.min(left.length, right.length);
    const longer = Math.max(left.length, right.length);
    return shorter / longer;
  }
  const aTokens = new Set(left.split(" ").filter(Boolean));
  const bTokens = new Set(right.split(" ").filter(Boolean));
  if (aTokens.size === 0 || bTokens.size === 0) return 0;
  let overlap = 0;
  for (const t of aTokens) {
    if (bTokens.has(t)) overlap++;
  }
  return overlap / Math.max(aTokens.size, bTokens.size);
}
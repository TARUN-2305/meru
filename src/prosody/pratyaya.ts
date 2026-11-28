// Piṅgala's procedures (HANDOFF §4.5). Port of the pratyaya functions in docs/reference/prosody_ref.py.
// Patterns are strings of "L" and "G"; rows are 1-based, as in the tradition.

const MAX_PRASTARA_LENGTH = 20;
const MAX_MERU_ROW = 50; // C(50, 25) ≈ 1.3e14 stays exact in a double

/** Pattern at `row` (1…2ⁿ) of the length-n prastāra. Left to right: an even row gives L and halves;
 * an odd row gives G and becomes (row + 1) / 2. */
export function nashta(n: number, row: number): string {
  assertInteger(n, 0, 53, "n");
  assertInteger(row, 1, 2 ** n, "row");
  let k = row;
  let pattern = "";
  for (let i = 0; i < n; i++) {
    if (k % 2 === 0) {
      pattern += "L";
      k /= 2;
    } else {
      pattern += "G";
      k = (k + 1) / 2;
    }
  }
  return pattern;
}

/** Row number of a pattern: k = 1; right to left, double k at each syllable and subtract 1 for a guru. */
export function uddishta(pattern: string): number {
  let k = 1;
  for (let i = pattern.length - 1; i >= 0; i--) {
    k *= 2;
    if (pattern[i] === "G") k -= 1;
  }
  return k;
}

/** Binary value with guru = 0, laghu = 1 and the least significant digit on the left.
 * A modern reading: uddishta(p) === binaryValue(p) + 1. */
export function binaryValue(pattern: string): number {
  let value = 0;
  for (let i = 0; i < pattern.length; i++)
    if (pattern[i] === "L") value += 2 ** i;
  return value;
}

/** Every pattern of length n, rows 1…2ⁿ in order (row 1 is all guru). */
export function prastara(n: number): string[] {
  assertInteger(n, 0, MAX_PRASTARA_LENGTH, "n");
  return Array.from({ length: 2 ** n }, (_, i) => nashta(n, i + 1));
}

/** Row n of the meru: entry k counts the n-syllable patterns with k laghus (binomial coefficients). */
export function meru(n: number): number[] {
  assertInteger(n, 0, MAX_MERU_ROW, "n");
  let row = [1];
  for (let r = 1; r <= n; r++) {
    row = Array.from(
      { length: r + 1 },
      (_, k) => (row[k - 1] ?? 0) + (row[k] ?? 0),
    );
  }
  return row;
}

/** Number of L/G sequences totalling m beats (L = 1, G = 2): 1, 2, 3, 5, 8, … for m = 1, 2, 3, … */
export function matraCount(m: number): number {
  assertInteger(m, 0, 70, "m");
  let [a, b] = [1, 1];
  for (let i = 0; i < m; i++) [a, b] = [b, a + b];
  return a;
}

/** The sequences themselves, those starting with L first. */
export function matraPatterns(m: number): string[] {
  assertInteger(m, 0, 20, "m");
  if (m === 0) return [""];
  const startingWithL = matraPatterns(m - 1).map((p) => `L${p}`);
  const startingWithG = m >= 2 ? matraPatterns(m - 2).map((p) => `G${p}`) : [];
  return [...startingWithL, ...startingWithG];
}

function assertInteger(
  value: number,
  min: number,
  max: number,
  name: string,
): void {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(
      `${name} must be an integer from ${min} to ${max}; got ${value}`,
    );
  }
}

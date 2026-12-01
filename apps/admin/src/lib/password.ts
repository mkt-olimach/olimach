const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWER = "abcdefghijkmnpqrstuvwxyz";
const DIGITS = "23456789";
const SPECIAL = "!@#$%&*?-_+=";

/** Indice aleatorio uniforme (rejeita o vies do modulo). */
function randomIndex(max: number): number {
  const limit = 256 - (256 % max);
  const buf = new Uint8Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0]! >= limit);
  return buf[0]! % max;
}

/**
 * Senha aleatoria de `length` caracteres (padrao 14) com ao menos uma maiuscula, uma minuscula, um numero e um
 * caractere especial; sem caracteres ambiguos (0/O, 1/l/I).
 */
export function generatePassword(length = 14): string {
  const all = UPPER + LOWER + DIGITS + SPECIAL;
  const chars = [UPPER, LOWER, DIGITS, SPECIAL].map((set) => set[randomIndex(set.length)]!);
  while (chars.length < Math.max(8, length)) chars.push(all[randomIndex(all.length)]!);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join("");
}

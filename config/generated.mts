// The signature on a private module built from source, also checked when assembling settings.
import { createHash } from 'node:crypto';

const MADE = /^\/\/ @ts-nocheck\n\/\/ Made from source\/[^,\n]+, ([0-9a-f]{12})\. .*\n/;
export const plain = (text: string) => text.replace(/\r\n/g, '\n').trim();
export const sumOf = (code: string) => createHash('sha256').update(plain(code)).digest('hex').slice(0, 12);

/** Whether a file is as it was made. Git may have changed how its lines end. */
export function isUntouched(file: string) {
  const text = plain(file), [head, sum] = MADE.exec(text) ?? [];
  return !!head && sumOf(text.slice(head.length)) === sum;
}

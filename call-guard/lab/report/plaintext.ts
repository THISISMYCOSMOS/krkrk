// L6 / CONTRACTS 0.7: no private state, marker, state hash or password in any report file.
// The lab knows every secret form it put into the private states: the marker (text, hex, base64), the sk bytes
// (hex, base64), the state hash of every count the run could reach, and the lab journal password. Each report file
// is searched for each form; a hit is reported by file and form name only (never the value).
import { readFileSync } from 'node:fs';
import { stateOf } from '../engine/fake-sdk.ts';

export interface Secret { name: string; value: string }

export function secretsOf(marker: string, stateHash: (s: unknown) => string, extra: Secret[] = [], maxCount = 240): Secret[] {
  const te = new TextEncoder();
  const hex = (u: Uint8Array) => Buffer.from(u).toString('hex'), b64 = (u: Uint8Array) => Buffer.from(u).toString('base64');
  const m = te.encode(marker), sk = te.encode(`sk:${marker}`);
  const out: Secret[] = [
    { name: 'marker', value: marker }, { name: 'marker-hex', value: hex(m) }, { name: 'marker-base64', value: b64(m).replace(/=+$/, '') },
    { name: 'sk-hex', value: hex(sk) }, { name: 'sk-base64', value: b64(sk).replace(/=+$/, '') }, ...extra,
  ];
  for (let k = 1; k <= maxCount; k++) out.push({ name: `state-hash(count ${k})`, value: stateHash(stateOf(k, marker)) });
  return out;
}

export function scanText(text: string, secrets: Secret[]): string[] {
  const low = text.toLowerCase();
  return secrets.filter((s) => s.value && low.includes(s.value.toLowerCase())).map((s) => s.name);
}

export function scanFiles(files: string[], secrets: Secret[]): { file: string; hits: string[] }[] {
  return files.map((file) => ({ file, hits: scanText(readFileSync(file, 'utf8'), secrets) }));
}

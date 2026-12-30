// The defects the stress test found, as the short stories it left (test/stress/found.json, docs/STRESS.md): none of them is there any more.      node test/found.unit.ts [part of a name]
import './virtual-clock.ts';
import './stress/per-tab.ts'; // (before the product)
import { readFileSync } from 'node:fs';
import type { Story } from './stress/story.ts';

const { Teller } = await import('./stress/story.ts'), { toldOfKey } = await import('./stress/sides.ts'), only = process.argv[2]; let bad = 0; process.on('warning', () => {});
for (const [name, story] of Object.entries(JSON.parse(readFileSync(new URL('./stress/found.json', import.meta.url), 'utf8')) as Record<string, Story>)) if (!only || name.startsWith(only)) { const teller = new Teller(story), r = await teller.run(); if (r.bad.length) bad++; console.log(`${r.bad.length ? 'RED' : 'ok'} ${name}${r.bad.length ? `: ${r.bad[0].slice(0, 300)}` : ''}`); 
  // I423: the judge lets a wrong signing key pass only where no backup has the right one: here one has that of contract 1, and none has that of contract 0
  if (name === 'F46') { const { w } = teller, who = w.people[0], ats = teller.addresses.get(who)!, told = await Promise.all([0, 1].map((i) => toldOfKey(who.shelf.past, who.codes, ats[i], w.chain.keys.get(ats[i])!.key))); if (`${told}` !== 'false,true') { bad++; console.log(`RED I423 the right key is in a backup: ${told}, not false,true`); } }
}
// I692: a device that began by hand and was given a folder is judged by that folder: the deployment that went is in it. Not in it, it is red, also when a file that somebody saved by hand has it
if (!only || only === 'I692') {
  const teller: any = new Teller(JSON.parse(readFileSync(new URL('./stress/found.json', import.meta.url), 'utf8')).F690), away: [any, any, [string, string][]][] = [], envelope = teller.envelope; teller.envelope = function (tab: any, x: any) { if (x.kind === 'deploy') away.push([tab, { ...x, handed: [...x.handed] }, [...tab.box.paper.files.entries()]]); return envelope.call(this, tab, x); };
  const r = await teller.run(), { w } = teller, want = (is: boolean, what: string) => { if (!is) { bad++; console.log(`RED I692 ${what}`); } }; want(!r.bad.length, r.bad[0]); want(away.length === 1, `${away.length} deployments went`); const [tab, x, files] = away[0], paper = tab.box.paper.files, asks = async (l: [string, string][]) => { const n = w.bad.length; for (const k of [...paper.keys()]) paper.delete(k); for (const [k, v] of l) paper.set(k, v); teller.envelopes = []; teller.ended = false; envelope.call(teller, tab, x); await Promise.all(teller.envelopes); return w.bad.length - n; };
  want(tab.box.byHand === false, 'a folder was picked, and it is judged by hand'); want(await asks(files) === 0, 'it is in the folder, and red'); const one = []; for (const f of files) if (await asks([f]) === 0) one.push(f); want(one.length === 1, `${one.length} of ${files.length} files hold it`); const none = files.filter((f) => f !== one[0]); want(none.length > 0 && await asks(none) === 1, 'no file of the folder holds it, and nobody sees that');
  tab.box.who.files.push({ text: one[0][1], at: 0, votes: 0, code: tab.box.who.codes[0] }); want(await asks(none) === 1, 'a file saved by hand is taken for the folder'); if (!bad) console.log('ok I692: in the folder it is let pass; without that file it is seen');
}
// I512: whoever pays has not enough, or it is another account by then: "did not get onto the chain" / "not approved" of such a request is true, and the judge knows it by the chain. The same words about one that a node was given, of a payer that only the wallet
// connector is, or of a press nobody can point to, are still a false sentence
if (!only || only === 'I512') for (const [code, story] of [
  ['did-not-land', { seed: 948000, people: [{ place: 'store', devices: 2, tabs: 1 }], warm: true, events: [{ t: 0, d: 1, b: 0, k: 'do', what: 'open' }, { t: 19990, d: 0, b: -1, k: 'fault', f: 'dust', ms: 15000, n: 1e9 }, { t: 20000, d: 0, b: 0, k: 'press', w: 'w1', f: 'call', at: 0 }, { t: 26000, d: 1, b: 0, k: 'press', w: 'w1', f: 'call', at: 0 }], payer: 'moves' }],
  ['did-not-land', { seed: 805393, people: [{ place: 'store', devices: 2, tabs: 1 }], warm: true, events: [{ t: 0, d: 1, b: 0, k: 'do', what: 'open' }, { t: 19990, d: 0, b: -1, k: 'fault', f: 'account', ms: 15000, n: 1e9 }, { t: 20000, d: 0, b: 0, k: 'press', w: 'w1', f: 'call', at: 0 }, { t: 26000, d: 1, b: 0, k: 'press', w: 'w1', f: 'call', at: 0 }], payer: 'moves' }],
  ['wallet-refused', { seed: 6, people: [{ place: 'folder', devices: 1, tabs: 1 }], warm: true, events: [{ t: 181, d: 0, b: 0, k: 'press', w: 'w1', f: 'once', at: 0 }, { t: 329, d: 0, b: -1, k: 'fault', f: 'dust', ms: 36263, n: 1e9 }], payer: 'pays' }],
] as unknown as [string, Story][]) {
  const teller: any = new Teller(story), rows: any[] = [], said = teller.said; teller.said = function (...a: any[]) { if (a[4] && a[2].code === code) rows.push(a); return said.apply(this, a); }; const r = await teller.run(), { w } = teller, say = (row = rows[0]) => { const n = w.bad.length; said.apply(teller, row); return w.bad.length - n; };
  const want = (is: boolean, what: string) => { if (!is) { bad++; console.log(`RED I512 ${code}: ${what}`); } }; want(!r.bad.length, r.bad[0]); want(rows.length > 0, 'nobody said it'); if (!rows.length) continue; const [tab, , , , row] = rows[0], tx = w.presses.find((p: any) => Math.abs(Date.parse(row.pressedAt) - (p.at + p.clock)) < 400).txs[0];
  want(say() === 0, 'true, and not let pass'); tx.relayed.push(w.start); want(say() === 1, 'a node was given it, and the judge does not see that'); tx.relayed.pop();
  w.payer = undefined; want(say() === 1, 'no such payer, and it passes'); w.payer = story.payer; want(say([tab, 'row', rows[0][2], undefined, { pressedAt: new Date(0).toISOString() }]) === 1, 'of no press at all, and it passes'); w.seen.delete('dust'); w.seen.delete('account'); want(say() === 1, 'nothing of the kind happened, and it passes'); console.log(`ok I512 ${code}: true and let pass; four that are not so are seen`);
}
// I711, I712, I713: three more sentences that were true and that the judge called false (F711-F713). It looks the request itself up: the same words about one that did go, or without the cause, are still a false sentence
const FOUND = JSON.parse(readFileSync(new URL('./stress/found.json', import.meta.url), 'utf8')) as Record<string, Story>;
for (const [rule, name, code] of [['I711', 'F711', 'did-not-land'], ['I712', 'F712', 'wallet-refused'], ['I712', 'F712b', 'wallet-refused'], ['I713', 'F713', 'landed-but-changed']]) if (!only || only === rule) {
  const teller: any = new Teller(FOUND[name]), said = teller.said, { w } = teller, want = (is: boolean, what: string) => { if (!is) { bad++; console.log(`RED ${rule} ${name}: ${what}`); } }; let asked = false;
  const wrongs = (f: () => void) => { const n = w.bad.length, { length } = w.log; f(); w.log.length = length; return w.bad.splice(n).length; };
  /** Asked in the moment it is said: later the same request can have gone. */
  const ask = ([tab, what, advice, , row]: any[]) => {
    const say = (r = row) => wrongs(() => said.call(teller, tab, what, advice, undefined, r)), seen = [...w.seen]; want(say() === 0, 'true, and not let pass');
    if (rule === 'I713') { w.seen.delete('undo'); want(say() === 1, 'nothing was written, and it passes'); }
    else {
      const mine: any = row.deployment ? [...w.chain.txs.values()].find((t: any) => t.address === row.deployment.contractAddress) : w.presses.find((p: any) => p.txs.length && p.wish === (row.payment?.paymentId ?? 'w3')).txs[0];
      for (const k of ['relayed', 'handed']) { mine[k].push(w.start); want(say() === 1, `it was ${k}, and the judge does not see that`); mine[k].pop(); }
      if (name === 'F712b') { const other = w.presses.find((p: any) => p.wish === 'w1').txs[0]; other.handed.push(w.start); want(say() === 0, 'another request of that moment went, and it is taken for this one'); want(say({ pressedAt: row.pressedAt }) === 1, 'nobody knows which of the two, and it passes'); other.handed.pop(); }
      if (name === 'F712') want(say({ deployment: { ...row.deployment, contractAddress: 'ab'.repeat(32) } }) === 1, 'of no deployment at all, and it passes');
      if (row.payment) { const hear = () => wrongs(() => teller.heard(tab, [{ ...row, advice }])); want(hear() === 0, 'it never went, and "pay again" does not pass'); mine.ready = Date.now() + 1e9; want(hear() > 0, 'it can still land, and "pay again" passes'); delete mine.ready; }
      for (const f of ['dust', 'paper-full']) w.seen.delete(f); want(say() === 1, 'nothing of the kind happened, and it passes');
    }
    w.seen.clear(); for (const f of seen) w.seen.add(f);
  };
  teller.said = function (...a: any[]) { if (a[4] && a[2].code === code && !asked) { asked = true; ask(a); } return said.apply(this, a); }; const r = await teller.run(); want(!r.bad.length, r.bad[0]); want(asked, 'nobody said it');
  console.log(`ok ${rule} ${name}: true and let pass; what is not so is seen`);
}
// I730, I731: "the backup could not be saved" with nothing wrong at all, and "the earlier request is over, press again" about the very request that another tab was told went in: false. The same words where they are true pass
if (!only || only === 'I731') {
  const teller: any = new Teller(FOUND.F731), said = teller.said, { w } = teller, { otherTabDone, textOf, SAY } = await import('../start/advice.ts'), want = (is: boolean, what: string) => { if (!is) { bad++; console.log(`RED I731 ${what}`); } }; let asked = false;
  const wrongs = (f: () => void) => { const n = w.bad.length, { length } = w.log; f(); w.log.length = length; return w.bad.splice(n).length; };
  teller.said = function (...a: any[]) {
    const [tab, what, advice, , row] = a; if (row && tab.n === 1 && advice.code === 'saved' && !asked) {
      asked = true; const over = otherTabDone({ lang: 'en' } as any, false), say = () => wrongs(() => said.call(teller, tab, what, over, undefined, row)), x = teller.wishes.get('w1'), { told } = x, p = w.presses.find((y: any) => y.tab.n === 0 && y.wish === 'w1');
      want(say() === 1, 'it went in from the other tab, and "press again" passes'); x.told = undefined; want(say() === 0, 'nobody was told yet'); x.told = told; const by = p.tab; p.tab = tab; want(say() === 0, 'it was this tab itself'); p.tab = by; w.presses.push({ ...w.presses.find((y: any) => y.tab === tab)!, wish: 'w9' }); want(say() === 0, 'this tab pressed another one too, and the row can be about that'); w.presses.pop();
      const first = (text = SAY.notWritten.en) => wrongs(() => said.call(teller, tab, 'call', { code: 'backup-first', text })), seen = [...w.seen]; want(first() === 0, 'something was wrong'); w.seen.clear(); want(first() === 1, 'nothing was wrong, and the backup "could not be saved" passes'); want(first(textOf('backup-first', 'en')) === 0, 'there is no backup yet, and nothing has to be wrong for that'); for (const f of seen) w.seen.add(f);
    }
    return said.apply(this, a); }; const r = await teller.run(); want(!r.bad.length, r.bad[0]); want(asked, 'nobody said it'); console.log('ok I730, I731: what is not so is seen, and what is so passes');
}
process.exit(bad ? 1 : 0);

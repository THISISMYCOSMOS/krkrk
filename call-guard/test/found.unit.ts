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
  w.payer = undefined; want(say() === 1, 'no such payer, and it passes'); w.payer = story.payer; want(say([tab, 'row', rows[0][2], undefined, { pressedAt: new Date(0).toISOString() }]) === 1, 'of no press at all, and it passes'); w.seen.delete('dust'); w.seen.delete('account'); teller.went = []; /* (I868: in these the other device came in meanwhile as well) */ want(say() === 1, 'nothing of the kind happened, and it passes'); console.log(`ok I512 ${code}: true and let pass; four that are not so are seen`);
}
// I712, I713: more sentences that were true and that the judge called false (F712, F713). It looks the request itself up: the same words about one that did go, or without the cause, are still a false sentence
const FOUND = JSON.parse(readFileSync(new URL('./stress/found.json', import.meta.url), 'utf8')) as Record<string, Story>;
for (const [rule, name, code] of [['I712', 'F712', 'wallet-refused'], ['I712', 'F712b', 'wallet-refused'], ['I713', 'F713', 'landed-but-changed'], ['I775', 'F775', 'landed-but-changed']]) if (!only || only === rule) {
  const teller: any = new Teller(FOUND[name]), said = teller.said, { w } = teller, want = (is: boolean, what: string) => { if (!is) { bad++; console.log(`RED ${rule} ${name}: ${what}`); } }; let asked = false;
  const wrongs = (f: () => void) => { const n = w.bad.length, { length } = w.log; f(); w.log.length = length; return w.bad.splice(n).length; };
  /** Asked in the moment it is said: later the same request can have gone. */
  const ask = ([tab, what, advice, , row]: any[]) => {
    const say = (r = row) => wrongs(() => said.call(teller, tab, what, advice, undefined, r)), seen = [...w.seen]; want(say() === 0, 'true, and not let pass');
    if (rule === 'I713') { w.seen.delete('undo'); want(say() === 1, 'nothing was written, and it passes'); }
    else if (rule === 'I775') {
      const own: any[] = [...w.chain.txs.values()], t = own.find((x) => x.turned), u = own.filter((x) => x.labels[0] === 'patched(w3)')[0], { made } = u; t.turned = false; want(say() === 1, 'nobody refused the first one, and it passes'); t.turned = true;
      for (const at of [t.made - 1, t.time + 1]) { u.made = at; want(say() === 1, 'the other value was not put there in between, and it passes'); } u.made = made; u.labels = ['reveal(w3)']; want(say() === 1, 'the later request put nothing there, and it passes'); u.labels = ['patched(w3)'];
      if (row) want(say({ pressedAt: new Date(0).toISOString() }) === 1, 'of no press at all, and it passes');
    }
    else {
      const mine: any = row.deployment ? [...w.chain.txs.values()].find((t: any) => t.address === row.deployment.contractAddress) : w.presses.find((p: any) => p.txs.length && p.wish === (row.payment?.paymentId ?? 'w3')).txs[0];
      for (const k of ['relayed', 'handed']) { mine[k].push(w.start); want(say() === 1, `it was ${k}, and the judge does not see that`); mine[k].pop(); }
      if (name === 'F712b') { const other = w.presses.find((p: any) => p.wish === 'w1').txs[0]; other.handed.push(w.start); want(say() === 0, 'another request of that moment went, and it is taken for this one'); want(say({ pressedAt: row.pressedAt }) === 1, 'nobody knows which of the two, and it passes'); other.handed.pop(); }
      if (name === 'F712') want(say({ deployment: { ...row.deployment, contractAddress: 'ab'.repeat(32) } }) === 1, 'of no deployment at all, and it passes');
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
// F898: a backup in which one contract has nothing left but what a request emptied: the payment in it is found, and one that is not in it is still seen
if (!only || only.startsWith('F898')) {
  const teller: any = new Teller(FOUND.F898), { envelope } = teller; let asked = 0; teller.envelope = function (tab: any, x: any) { envelope.call(this, tab, x); if (x.kind === 'pay') { asked++; envelope.call(this, tab, { ...x, id: 'cd'.repeat(32) }); } };
  const r = await teller.run(); if (asked !== 1 || r.bad.length !== 1 || !/\(cdcdcd\) went to the wallet, and no backup/.test(r.bad[0])) { bad++; console.log(`RED F898 one that no backup holds is seen, and the other is not red: ${asked} ${r.bad}`); } else console.log('ok F898: in the backup it is let pass; one that is not there is seen');
}
// F899: "an earlier request is still being checked" after a press that was stopped is true while another tab has the lock and looks up a request of its own; with nobody there it is still false
if (!only || only.startsWith('F899')) {
  const teller: any = new Teller(FOUND.F899), { check } = teller; let asked = 0; teller.check = function (tab: any, x: any, P: any, r: any, had: any) {
    if (P.met && x.stopped && r.advice?.code === 'previous-call-open') { asked++; const { w } = teller, n = w.bad.length, { length } = w.log, was = x.stopped, said = x.said.length; check.call(this, tab, x, { ...P, met: undefined }, r, had); w.log.length = length; x.stopped = was; x.said.length = said; if (!w.bad.splice(n).some((b: string) => /it was stopped before, nothing else is on its way/.test(b))) { bad++; console.log('RED F899 nobody has the lock, and it passes'); } }
    return check.call(this, tab, x, P, r, had);
  }; const r = await teller.run(); if (r.bad.length || !asked) { bad++; console.log(`RED F899 ${asked} ${r.bad}`); } else console.log('ok F899: with the other tab at it it is let pass; without, it is seen');
}
// I711, I740, I741: a request that was cut off before this device handed it over. "This device did not send it" is true also when another device sends it on from the backup; it is false when this one gave it to the wallet.
// The old words, "it did not get onto the chain" and "nothing went to the recipient", are false as soon as another device has sent it
const GONE = 'This request did not get onto the chain, so it is fine to try again.';
for (const [rule, name, code] of [['I711', 'F711', 'not-sent'], ['I740', 'F740', 'did-not-land'], ['I740', 'F740b', 'not-sent'], ['I740', 'F740c', 'did-not-land'], ['I740', 'F740d', 'did-not-land'], ['I741', 'F741', 'did-not-land']]) if (!only || only === rule) {
  const teller: any = new Teller(FOUND[name]), heard = teller.heard, { w } = teller, want = (is: boolean, what: string) => { if (!is) { bad++; console.log(`RED ${rule} ${name}: ${what}`); } }; let asked = false;
  teller.heard = function (tab: any, rows: any[]) {
    const row = rows.find((r) => r.advice.code === code && (code !== 'not-sent' || r.payment)); if (row && !asked) {
      asked = true; const hear = (r: any = row, what = /./) => { const n = w.bad.length, { length } = w.log; heard.call(teller, tab, [r]); w.log.length = length; return w.bad.splice(n).filter((b: string) => what.test(b)).length; }, mine: any = teller.itsOwn(tab, row)[0]; want(!!mine, 'which transaction is it'); const old = { ...row, reason: undefined, advice: { ...row.advice, code: 'did-not-land', text: GONE } };
      want(hear() === 0, 'true, and not let pass'); const { boxes, ready } = mine; mine.boxes = [...boxes ?? [], tab.box.n]; want(hear(row, /^a row says of/) > 0, 'this device sent it, and nobody sees that'); mine.boxes = boxes;
      mine.boxes = [...boxes ?? [], tab.box.n + 50]; mine.ready ??= Date.now() + 1e9; want(rule === 'I741' || hear() === 0, 'another device sent it, and "this device did not" does not pass'); want(hear(old, /^a row says of/) > 0, 'another device sent it, and "it did not go" passes'); mine.boxes = boxes; if (ready === undefined) delete mine.ready;
      if (rule === 'I741') { const p = w.presses.find((x: any) => x.txs.includes(mine)); p.unheard = false; want(hear() > 0, 'its press had an answer, nothing went wrong, and it passes'); p.unheard = true; mine.handed.push(w.start); want(hear() > 0, 'it went, and the page being closed is taken for the cause'); mine.handed.pop(); }
    }
    return heard.call(teller, tab, rows);
  };
  const r = await teller.run(); want(!r.bad.length, r.bad[0]); want(asked, 'nobody said it'); console.log(`ok ${rule} ${name}: true and let pass; what is not so is seen`);
}
// I742: the request goes a moment before the button that picked the folder answers: judged by the folder as it was at that moment. Not in it, it is red
if (!only || only === 'I742') {
  const teller: any = new Teller(FOUND.F742), { envelope } = teller, want = (is: boolean, what: string) => { if (!is) { bad++; console.log(`RED I742 ${what}`); } }; let gaps = 0;
  teller.envelope = function (tab: any, x: any) { if (x.kind === 'pay' && tab.box.byHand) { gaps++; envelope.call(this, tab, x); const { files } = tab.box.paper, was = [...files]; files.clear(); envelope.call(this, tab, { ...x, id: 'cd'.repeat(32) }); for (const [k, v] of was) files.set(k, v); return; } return envelope.call(this, tab, x); };
  const r = await teller.run(); want(gaps === 1, `${gaps} payments went in that moment`); want(r.bad.length === 1 && /\(cdcdcd\) went to the wallet, and no backup/.test(r.bad[0]), `one that no folder holds is seen, and the other is not red: ${r.bad}`); console.log('ok I742: in the folder that was just picked it is let pass; without it, it is seen');
}
// I780: a program of Node writes into the folder it was given, whatever file was restored there: judged by that folder, and by no file that somebody saved by hand. I781: and only by what a power cut at that moment would leave
// in it (the same product with no fsync of that folder is red)
if (!only || only === 'I780' || only === 'I781') {
  await import('./stress/node.ts'); const { default: fs } = await import('node:fs'), { syncBuiltinESMExports } = await import('node:module'), nodes = JSON.parse(readFileSync(new URL('./stress/found-node.json', import.meta.url), 'utf8')) as Record<string, Story>, was = { openSync: fs.openSync, fsyncSync: fs.fsyncSync };
  for (const name of ['FN780', 'FN780b', 'FN780c']) for (const how of ['as it is', 'not in the folder', 'no fsync of the folder'] as const) {
    const teller: any = new Teller(nodes[name]), { envelope } = teller, fds = new Map<number, string>(), node = teller.w.node = { ...teller.w.node };
    if (how === 'not in the folder') { const { kept } = node; teller.envelope = function (tab: any, x: any) { const { files } = tab.box.who, n = files.length; for (const text of kept(tab.box)) files.push({ text, at: 0, votes: 0, code: tab.box.who.codes[0] }); node.kept = () => []; envelope.call(this, tab, x); files.length = n; node.kept = kept; }; }
    if (how === 'no fsync of the folder') { (fs as any).openSync = (f: any, ...a: any[]) => { const fd = (was.openSync as any)(f, ...a); fds.set(fd, String(f)); return fd; }; fs.fsyncSync = (fd) => { if (!/\/backups-\d+$/.test(fds.get(fd) ?? '')) was.fsyncSync(fd); }; syncBuiltinESMExports(); }
    let r: any; try { r = await teller.run(); } finally { Object.assign(fs, was); syncBuiltinESMExports(); }
    const seen = r.bad.some((b: string) => /no backup that was there holds it/.test(b)); if (how === 'as it is' ? r.bad.length : !seen) { bad++; console.log(`RED I780 ${name}, ${how}: ${r.bad[0] ?? 'nobody sees it'}`); } else console.log(`ok I780 ${name}, ${how}: ${how === 'as it is' ? 'green' : 'seen'}`);
  }
}
// I743: a press that a wallet window holds for ever is no dead end while the screen has a way to stop that very press; without one, or with one of another press, it is
if (!only || only === 'I743') for (const how of ['as it is', 'no way to stop', 'of another press'] as const) {
  const teller: any = new Teller(FOUND.F743), { heard } = teller; teller.w.heard = (tab: any, rows: any[]) => { if (how !== 'as it is') tab.open = tab.open.map((y: any) => (y.cancel ? Object.assign(Object.create(y), how === 'no way to stop' ? { cancel: undefined } : { pressedAt: new Date(0).toISOString() }) : y)); return heard.call(teller, tab, rows); };
  const r = await teller.run(), red = r.bad.some((b: string) => /no answer in 900 s/.test(b)); if (red !== (how !== 'as it is')) { bad++; console.log(`RED I743 ${how}: ${r.bad}`); } else console.log(`ok I743 ${how}: ${red ? 'seen' : 'let pass'}`);
}
// I744: the time that the step before it, sent by another press, was on its way is no time without a way to stop; the same wait with nothing on its way is
if (!only || only === 'I744') {
  const teller: any = new Teller(FOUND.F744), { check } = teller; let asked = 0; teller.check = function (tab: any, x: any, P: any, r: any, had: any) {
    const { w } = teller, first = [...w.chain.txs.values()].find((t: any) => t.wish === x.id && t.press !== P.n && t.time > P.at) as any; if (x.f === 'steps' && first && !P.handed.length && P.row - P.at > 130_000) { asked++; const n = w.bad.length, { handed } = first, { length } = w.log, said = x.said.length; first.handed = []; check.call(this, tab, x, { ...P }, r, had); if (!w.bad.splice(n).some((b: string) => /without an answer or a way to stop/.test(b))) { bad++; console.log('RED I744 nothing was on its way, and nobody sees the wait'); } first.handed = handed; w.log.length = length; x.said.length = said; }
    return check.call(this, tab, x, P, r, had);
  }; const r = await teller.run(); if (r.bad.length || !asked) { bad++; console.log(`RED I744 ${asked} ${r.bad}`); } else console.log('ok I744: with the step before it on its way it is let pass; without, it is seen');
}
// I745: a request that leaves nothing, refused and landed late beside another one: the person was told and this device keeps what it has. Not told, it is red
if (!only || only === 'I745') for (const name of ['F745', 'F745b'] /* (and the other way round: what came late is not here, and what left nothing is saved) */) for (const told of [true, false]) {
  const teller: any = new Teller(FOUND[name]), { judge } = teller; teller.judge = function (...a: any[]) { if (!told) teller.conflicts.clear(); return judge.apply(this, a); };
  const r = await teller.run(), red = r.bad.some((b: string) => /which the chain does not have|there is no private state of contract/.test(b)); if (red === told || (told && (r.bad.length || !r.allowed.P5))) { bad++; console.log(`RED I745 ${name} told ${told}: ${r.bad}`); } else console.log(`ok I745 ${name} ${told ? 'told: let pass, as P5' : 'not told: seen'}`);
}
// I831: as I745, and the one that left nothing is the first of the two on the chain: the other one was made before that, on what was there. Not told, or made only after it, it is red. I832: it landed after the app itself had written there: told, that is kept. Not told, or nothing written meanwhile, it is red
for (const [rule, name, hows] of [['I831', 'F831', ['as it is', 'not told', 'made after it']], ['I832', 'F832', ['as it is', 'not told', 'nothing written', 'written after it']]] as const) if (!only || only === rule) for (const how of hows) {
  const teller: any = new Teller(FOUND[name]), { judge, w } = teller; teller.judge = function (...a: any[]) {
    const own: any[] = [...w.chain.txs.values()], y = own.find((t) => t.labels[0].startsWith('leave(') && t.status === 'SUCCESS'); if (how === 'not told') teller.conflicts.clear(); if (how === 'made after it') for (const t of own) if (t.height > y.height) t.made = y.time + 1;
    if (how === 'nothing written') teller.edits = []; if (how === 'written after it') for (const e of teller.edits) e.t = y.time + 1; return judge.apply(this, a);
  };
  const r = await teller.run(), red = r.bad.some((b: string) => /which the chain does not have/.test(b)), is = how === 'as it is'; if (red === is || (is && (r.bad.length || !r.allowed[rule === 'I831' ? 'P5' : 'L20']))) { bad++; console.log(`RED ${rule} ${how}: ${r.bad}`); } else console.log(`ok ${rule} ${how}: ${is ? 'let pass' : 'seen'}`);
}
// I840: which request a row is about is known by its journal entry, not by the time of the press. Requests of the same circuit pressed in one moment: one went and one did not (F805: on one contract; F803: on two; F830: in a page
// that was opened again; F840, F840b: the one that did not go had made nothing yet). True of the one that did not go. Said of the one that went, of nobody's request, or of that one when it did go, it is seen
if (!only || only === 'I840') for (const name of ['F803', 'F805', 'F830', 'F840', 'F840b']) {
  const teller: any = new Teller(FOUND[name]), { heard, w } = teller, want = (is: boolean, what: string) => { if (!is) { bad++; console.log(`RED I840 ${name}: ${what}`); } }; let asked = false;
  teller.heard = function (tab: any, rows: any[]) {
    const row = rows.find((r) => r.advice.code === 'did-not-land' && r.pressedAt), p = row && teller.pressesOf(tab, row)[0], when = (x: any) => x.at + x.clock, at = row && Date.parse(row.pressedAt);
    const there = row && w.presses.find((x: any) => x !== p && x.tab.box === tab.box && Math.abs(when(x) - at) < 400 && x.txs.some((t: any) => t.handed.length || t.boxes?.length)); if (there && !asked) {
      asked = true; const hear = (r: object, what: RegExp) => { const n = w.bad.length, { length } = w.log; heard.call(teller, tab, [r]); w.log.length = length; return w.bad.splice(n).filter((b: string) => what.test(b)).length; }, lie = /^a row says of .* did not go/, nobody = /of a request that nobody pressed/;
      const other = [...w.entries.named].filter(([, ids]: any) => [...ids].some((id) => w.entries.of.get(id) === there.n)).map(([k]: any) => JSON.parse(k)).find(([box]: any) => box === tab.box.n)!, [, key, pressedAt, contractAddress, circuitId] = other;
      want(hear(row, /./) === 0, 'true, and not let pass'); want(hear({ ...row, key, pressedAt, contractAddress, circuitId }, lie) === 1, 'of the one that went, and it passes');
      want(hear({ ...row, key: 'ab'.repeat(32) }, nobody) === 1, 'of a place that nobody used, and it passes'); want(hear({ ...row, contractAddress: 'ab'.repeat(32) }, nobody) === 1, 'of a contract that nobody pressed on, and it passes');
      const t = { ...there.txs[0], id: 'cd'.repeat(32), press: p.n, labels: teller.wishes.get(p.wish).labels.slice(0, row.circuitId.split('+').length), handed: [w.start], boxes: [tab.box.n] }; p.txs.push(t); want(hear(row, lie) === 1, 'it did go from here, and nobody sees that'); p.txs.pop();
    }
    return heard.call(teller, tab, rows);
  };
  const r = await teller.run(); want(!r.bad.length, r.bad[0]); want(asked, 'nobody said it'); console.log(`ok I840 ${name}: true and let pass; what is not so is seen`);
}
// I842: two calls of one circuit in one place within one millisecond (a program can): the row fits both, so it is a lie only if it is one of either. Without a story: the two are written by hand
if (!only || only === 'I842') {
  const teller: any = new Teller({ seed: 1, people: [{ place: 'store', devices: 1, tabs: 1 }], warm: false, events: [] }), { w } = teller, [who] = w.people, box = who.boxes[0], tab = teller.tab(0, 0), at = teller.at(who, 0), when = new Date(w.start).toISOString();
  const one = (wish: string, n: number) => { teller.wish({ d: 0, w: wish, f: 'call', at: 0 }); const t: any = { id: `${n}`.repeat(64), kind: 'call', labels: [`reveal(${wish})`], at, who: `${who.n}`, wish, press: n, handed: [], relayed: [], boxes: [], ttl: w.start }; w.presses.push({ n, wish, feature: 'call', tab, at: w.start, txs: [t], built: 1, handed: [], clock: 0 }); w.chain.txs.set(t.id, t); w.wrote(tab, { key: 'k', id: wish, createdAt: when, contractAddress: at, circuitId: 'reveal', txIds: [t.id] }); return t; };
  const a = one('w1', 0), b = one('w2', 1), hear = () => { const n = w.bad.length; w.seen.add('kill'); teller.heard(tab, [{ key: 'k', pressedAt: when, contractAddress: at, circuitId: 'reveal', outcome: 'dropped', reason: 'never-sent', advice: { code: 'did-not-land', text: 'This device did not send this request.' } }]); return w.bad.splice(n); };
  const want = (is: boolean, what: string) => { if (!is) { bad++; console.log(`RED I842 ${what}`); } }; want(!hear().length, 'neither went, and not let pass'); a.boxes = [box.n]; want(!hear().length, 'true of one of the two, and not let pass'); b.boxes = [box.n]; const l = hear(); want(l.length === 2 && l.every((x: string) => /did not go/.test(x)), `both went, and nobody sees that: ${l}`); console.log('ok I842: true of one of the two is let pass; of neither it is seen');
}
// I841: a request that leaves nothing was refused and landed late; the one that had gone past it could still land then, and never did (FN841): the person was told, and this device keeps what it has. Not told, or with nothing that could still land beside it, it is red
if (!only || only === 'I841') for (const how of ['as it is', 'not told', 'the other one was over', 'the other one failed before'] as const) {
  await import('./stress/node.ts'); const teller: any = new Teller(JSON.parse(readFileSync(new URL('./stress/found-node.json', import.meta.url), 'utf8')).FN841), { judge, w } = teller; let asked = 0; teller.judge = function (...a: any[]) {
    const own: any[] = [...w.chain.txs.values()], y = own.find((t) => t.labels[0].startsWith('leave(') && t.status === 'SUCCESS'); if (how === 'not told') teller.conflicts.clear();
    for (const t of own) if (t.at === y.at && t.handed[0] > y.handed[0] && t.made < y.time && t.status === undefined) { asked++; if (how === 'the other one was over') t.ttl = y.time - 1; if (how === 'the other one failed before') Object.assign(t, { status: 'FAILURE', height: y.height - 1, time: y.time - 6_000 }); } return judge.apply(this, a);
  };
  const r = await teller.run(), red = r.bad.some((b: string) => /which the chain does not have/.test(b)), is = how === 'as it is'; if (red === is || !asked || (is && (r.bad.length || !r.allowed.P5))) { bad++; console.log(`RED I841 ${how}: ${asked} ${r.bad}`); } else console.log(`ok I841 ${how}: ${is ? 'let pass' : 'seen'}`);
}
// I833 (Node): requests of one program stand in line, and each at the front has two minutes: the time before the one ahead had its answer is no time without an answer. The same wait with nobody ahead, or with one ahead on another private state, is
if (!only || only === 'I833') for (const how of ['as it is', 'nobody ahead', 'on another state', 'of another process'] as const) {
  await import('./stress/node.ts'); const teller: any = new Teller(JSON.parse(readFileSync(new URL('./stress/found-node.json', import.meta.url), 'utf8')).FN833), { inLine, w } = teller; let asked = 0;
  teller.inLine = function (tab: any, x: any, P: any) {
    const before = w.presses.filter((y: any) => y.n < P.n && y.wish !== x.id), is = inLine.call(this, tab, x, P); if (is === P.at || how === 'as it is') { if (is > P.at) asked++; return is; } asked++;
    const undo: (() => void)[] = []; for (const y of before) { const z = teller.wishes.get(y.wish), was = { over: y.over, tab: y.tab, at: z.at }; undo.push(() => { y.over = was.over; y.tab = was.tab; z.at = was.at; }); if (how === 'nobody ahead') y.over = undefined; if (how === 'on another state') z.at = 1 - x.at; if (how === 'of another process') y.tab = {}; }
    const now_ = inLine.call(this, tab, x, P); for (const f of undo.reverse()) f(); return now_;
  };
  const r = await teller.run(), red = r.bad.some((b: string) => /without an answer or a way to stop/.test(b)); if (!asked || red !== (how !== 'as it is') || (how === 'as it is' && r.bad.length)) { bad++; console.log(`RED I833 ${how}: ${asked} ${r.bad}`); } else console.log(`ok I833 ${how}: ${red ? 'seen' : 'let pass'}`);
}
// I792: "go on with the older data of this one" is followed on a page and in a program, whose sentence names a call and no button; the sentences beside it do not say that
if (!only || only === 'I792') {
  const { GO_ON } = await import('./stress/story.ts'), { SAY } = await import('../start/advice.ts'), { PROGRAM } = await import('../start/program.ts'), both = [SAY, PROGRAM] as unknown as Record<string, { en: string }>[];
  const wrong = both.flatMap((l, i) => Object.entries(l).filter(([k, v]) => GO_ON.test(v.en) !== (k === 'otherLost')).map(([k]) => `${i ? 'program' : 'page'} ${k}`)); if (wrong.length || !both.every((l) => l.otherLost)) { bad++; console.log(`RED I792 ${wrong}`); } else console.log('ok I792: that sentence, on a page and in a program, and no other');
}
// I793: a payment waits for the one of another device as long as the sentence says, if the ledger says so too. Another time, or no such transaction, and it is a dead end as before
if (!only || only === 'I793') for (const how of ['as it is', 'another time', 'made here', 'in a block', 'no time'] as const) {
  const teller: any = new Teller(FOUND.F791), { until } = teller, { w } = teller; let asked = 0; teller.until = function (x: any, box: any) {
    const is = until.call(this, x, box); if (is === undefined) return is; asked++; if (how === 'as it is') return is; const words = { ...x.words }, its = [...w.chain.txs.values()].filter((t: any) => t.wish === x.id && t.height === undefined), at = w.presses.map((p: any) => p.tab);
    if (how === 'another time') x.words.text = words.text.replace(/about \d+ minutes/, 'about 600 minutes'); if (how === 'no time') x.words.text = 'Another device made this payment too. Please press again in a while.'; if (how === 'in a block') for (const t of its) t.height = 1; if (how === 'made here') for (const p of w.presses) p.tab = { ...p.tab, box };
    const now_ = until.call(this, x, box); x.words = words; for (const t of its) t.height = undefined; w.presses.forEach((p: any, i: number) => { p.tab = at[i]; }); return now_;
  };
  const r = await teller.run(), red = r.bad.some((b: string) => /^a dead end/.test(b)); if (!asked || red !== (how !== 'as it is')) { bad++; console.log(`RED I793 ${how}: ${asked} ${r.bad}`); } else console.log(`ok I793 ${how}: ${red ? 'seen' : 'let pass'}`);
}
// I865: a request that went in is told of at join(), when the app has a new version. A sentence that does not say it leaves a person who presses again, and that is twice; one that says it of a request that did not go in is false
if (!only || only === 'I865') for (const how of ['as it is', 'not said', 'of no request'] as const) {
  const teller: any = new Teller(FOUND.F865), { toldAtJoin } = teller; let asked = 0; teller.toldAtJoin = function (tab: any, i: number, a: any) { asked++; if (how !== 'not said') toldAtJoin.call(this, tab, i, how === 'as it is' ? a : { ...a, text: a.text.replace(/\d\d:(\d\d:\d\d\)$)/, '99:$1') }); };
  const r = await teller.run(), want = { 'as it is': null, 'not said': /took effect 2 times/, 'of no request': /the chain has none of that time/ }[how]; if (!asked || (want ? !r.bad.some((b: string) => want.test(b)) : r.bad.length)) { bad++; console.log(`RED I865 ${how}: ${asked} ${r.bad}`); } else console.log(`ok I865 ${how}: ${want ? 'seen' : 'let pass'}`);
}
// I867: "over, press again" of a request that only another device was told of passes: this one cannot know. Told on this device, it is false as before (I731)
if (!only || only === 'I867') for (const how of ['as it is', 'told here'] as const) {
  const teller: any = new Teller(FOUND.F867), { said } = teller; let asked = 0; teller.said = function (...a: any[]) { const [tab, , advice, , row] = a; if (row && advice.code === 'previous-done') { asked++; if (how === 'told here') for (const x of teller.wishes.values()) (x.heardOn ??= new Set()).add(tab.box); } return said.apply(this, a); };
  const r = await teller.run(), red = r.bad.some((b: string) => /which was told/.test(b)); if (!asked || red !== (how === 'told here') || (!red && r.bad.length)) { bad++; console.log(`RED I867 ${how}: ${asked} ${r.bad}`); } else console.log(`ok I867 ${how}: ${red ? 'seen' : 'let pass'}`);
}
// I868: another device went on with the data while the one that pays had the transaction: "did not get onto the chain" is true of it. Not where a node was given it, or only a wallet connector pays, or no device took over
if (!only || only === 'I868') for (const how of ['as it is', 'a node has it', 'no such payer', 'nobody took over'] as const) {
  const teller: any = new Teller(FOUND.F868), { said, w } = teller; let asked = 0; teller.said = function (...a: any[]) {
    const [tab, , advice, , row] = a; if (!row || advice.code !== 'did-not-land') return said.apply(this, a); asked++; const txs = teller.pressesOf(tab, row).flatMap((p: any) => p.txs), { payer } = w, { went } = teller;
    if (how === 'a node has it') for (const t of txs) t.relayed.push(w.start); if (how === 'no such payer') w.payer = undefined; if (how === 'nobody took over') teller.went = went.map((x: any) => ({ ...x, at: 0 })); /* (long before that press) */
    try { return said.apply(this, a); } finally { if (how === 'a node has it') for (const t of txs) t.relayed.pop(); w.payer = payer; teller.went = went; }
  };
  const r = await teller.run(), red = r.bad.some((b: string) => /nothing of that kind happened/.test(b)); if (!asked || red !== (how !== 'as it is') || (!red && r.bad.length)) { bad++; console.log(`RED I868 ${how}: ${asked} ${r.bad}`); } else console.log(`ok I868 ${how}: ${red ? 'seen' : 'let pass'}`);
}
// I869: a restore that a closed page cut off goes on by itself, so what comes back on a new device is asked with the code that was typed there. With the code of another device, or with a store that lost the file, it is seen
if (!only || only === 'I869') for (const how of ['as it is', 'the code of another device', 'the file is gone'] as const) {
  const teller: any = new Teller(FOUND.F869), { judge } = teller; let asked = 0; teller.judge = function (who: any, tab: any) { if (tab.box.typed && !tab.box.code) asked++; if (how === 'the code of another device') tab.box.typed = who.codes[0]; if (how === 'the file is gone') who.shelf.data.clear(); return judge.call(this, who, tab); };
  const r = await teller.run(), red = r.bad.length > 0; if (!asked || red !== (how !== 'as it is')) { bad++; console.log(`RED I869 ${how}: ${asked} ${r.bad}`); } else console.log(`ok I869 ${how}: ${red ? `seen (${r.bad[0].slice(0, 80)})` : 'let pass'}`);
}
process.exit(bad ? 1 : 0);

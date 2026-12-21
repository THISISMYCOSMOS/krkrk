export default function assert(c,m){ if(!c) throw new Error(m||'assert'); }; assert.ok=assert;

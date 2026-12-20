#!/usr/bin/env bash
# Run from packages/call-guard at d46fa4e with Node 24.
# Uses the project's mock SDK, chain and in-memory store. Errors are injected, not physical I/O failures.
set -euo pipefail
cd test
{ head -41 calltx.unit.ts; cat <<'TS'
for(const stage of ['beforeRemove','afterRemove','release']) {
 const original=j.remove.bind(j); let fail=true; events.length=0; n=0; chain.clear();store.set('ps',{total:0n});
 j.remove=async (...args:any[])=>{if(fail&&stage==='beforeRemove') throw new Error('remove EIO'); await original(...args);if(fail&&stage==='afterRemove') throw new Error('syncDir EIO');};
 (j as any).hold=async()=>async()=>{if(fail&&stage==='release')throw new Error('unlock EIO');};
 const error=await call(1).catch((e:any)=>[e.constructor.name,e.outcome,e.message]);
 console.log(stage,JSON.stringify({error, state:Number(store.get('ps').total),journal:await open(),events:events.map((e:any)=>e.outcome).filter(Boolean)}));
 fail=false;j.remove=original;
 console.log('retry reconcile:',(await g.reconcile()).map(x=>x.outcome),'total', Number(store.get('ps').total),'submissions',chain.size);
 await call(1);console.log('retry same call:', Number(store.get('ps').total),'submissions',chain.size);
}
TS
} | node --input-type=module-typescript

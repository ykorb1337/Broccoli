'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
process.env.TZ='America/New_York';
const ctx={window:{},URL};
vm.runInNewContext(fs.readFileSync('web/tracking-day-data.js','utf8'),ctx);
const now=new Date('2026-12-13T12:34:56'),day='2026-12-13';
const plan=options=>JSON.parse(JSON.stringify(ctx.window.HotTurkeyDayData.deletionPlan({day,kind:'documents',period:'day',...options},now)));
const at=key=>+new Date(key+'T00:00:00')/1000;
const start=at(day),end=at('2026-12-14');
assert.deepEqual(plan({}),{ranges:[[start,end]],timelines:['documents'],screenshots:false});
assert.deepEqual(plan({period:'selection',selection:[[start,start+2],[start+1,start+3],[end-5,end]]}).ranges,[[start,start+3],[end-5,end]]);
assert.deepEqual(plan({period:'history',kind:'screenshots'}),{ranges:[[0,+now/1000]],timelines:[],screenshots:true});
assert.deepEqual(plan({period:'week',kind:'activity'}),{ranges:[[at('2026-12-07'),end]],timelines:['computer','applications','documents'],screenshots:false});
assert.deepEqual(plan({period:'month'}).ranges,[[at('2026-11-14'),end]]);
assert.deepEqual(plan({kind:'tags'}).timelines,['tags']);
assert.equal(plan({kind:'records'}).screenshots,false);
assert.deepEqual(plan({kind:'all'}),{ranges:[[start,end]],timelines:['computer','applications','documents','tags'],screenshots:true});
const custom=(from,through)=>plan({period:'custom',from,through}).ranges;
assert.deepEqual(custom('2026-11-01','2026-11-03'),[[at('2026-11-01'),at('2026-11-04')]]);
for(const [key,hours] of [['2026-03-08',23],['2026-11-01',25]]){
 const [[a,b]]=custom(key,key);assert.equal(b-a,hours*3600);
}
for(const selection of [[],[[start-1,start]],[[start,start]],[[start,end+1]]])assert.throws(()=>plan({period:'selection',selection}));
assert.throws(()=>custom('2026-02-30',day));
assert.throws(()=>custom('2026-12-14',day));
assert.throws(()=>plan({kind:'autotags'}));
assert.throws(()=>plan({period:'unknown'}));
console.log('Deletion ranges, DST, category isolation, selection bounds and invalid inputs passed');

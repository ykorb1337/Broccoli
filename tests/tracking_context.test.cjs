'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const context={URL,Map,Set};context.window=context;vm.createContext(context);
for(const file of ['web/tracking-day-data.js','web/tracking-context.js'])vm.runInContext(fs.readFileSync(file,'utf8'),context);
const tools=context.HotTurkeyTrackingContext;
const row={id:'first',timeline:'documents',title:'Page',url:'https://example.org/a?b=1',start:10,end:20};
const web={title:'example.org',rows:[row],ranges:[[10,20]]};
assert.equal(tools.resource(web).value,row.url);
assert(tools.options(web).some(item=>item.id==='open'));
assert(!tools.options(web).some(item=>item.id==='reveal'));
const file={...web,rows:[{...row,url:'file:///tmp/report%20file.pdf'}]};
assert.equal(tools.resource(file).value,'/tmp/report file.pdf');
assert(tools.options(file).some(item=>item.id==='reveal'));
for(const url of ['javascript:alert(1)','https://user:secret@example.org/','edge://newtab/'])assert.equal(tools.resource({...web,rows:[{...row,url}]}),null);
const merged={...web,rows:[{...row,activity_ids:['first','second']},{...row,id:'clip',original_id:'first',start:20,end:30}]};
const records=JSON.parse(JSON.stringify(tools.records(merged)));
assert.deepEqual(records,[{timeline:'documents',id:'first',ranges:[[10,30]]},{timeline:'documents',id:'second',ranges:[[10,20]]}]);
const group={title:'Editor',group:{},rows:[{...row,timeline:'applications',url:''}],ranges:[[10,20]]};
assert.equal(tools.resource(group),null);
assert(tools.options(group).some(item=>item.id==='color'));
assert(!tools.options({...group,rows:[{...row,timeline:'autotags'}]}).some(item=>item.id==='delete'));
assert.equal(tools.query({...web,row:{domain:'example.org'}}),'url:#"^https?://(?:[^/]+\\.)?example\\.org(?::[0-9]+)?(?:[/?#]|$)"');
assert(tools.query(web).includes('a\\?b=1'));
console.log('Context menu resource safety, contextual actions and exact record identity checks passed');

// Opening from a virtual row must retain its target even when inertial scrolling
// recycles that row. Moving focus outside or pressing Escape still dismisses it.
{
 const listeners={},on=(key,fn)=>{listeners[key]=fn;};
 function node(){
  return {addEventListener(){},children:[],dataset:{},style:{},classList:{add(){},remove(){}},
   append(...children){this.children.push(...children);},setAttribute(k,v){this[k]=v;},
   getBoundingClientRect:()=>({width:240,height:300}),querySelector:()=>null,
   contains(el){return this.children.includes(el);},showPopover(){this.open=true;},
   matches(){return this.open;},hidePopover(){this.open=false;},remove(){this.removed=true;}};
 }
 Object.assign(context,{innerWidth:960,innerHeight:750,addEventListener:on,document:{body:node(),createElement:node,addEventListener:on}});
 let result,restored=false;
 const origin={closest:()=>null,isConnected:true,focus(){restored=true;}};
 const menu=tools.create({authorized:()=>true,run:(op,target)=>{result=[op,target];}});
 menu.show(web,950,740,origin);
 const el=context.document.body.children.at(-1);
 listeners.scroll?.({target:origin});listeners.resize();
 assert(el.open);assert.equal(el.style.left,'712px');assert.equal(el.style.top,'442px');
 listeners.pointerdown({target:el.children[1]});assert(el.open);
 el.children[1].onclick();assert.equal(result[0],'open');assert.equal(result[1],web);assert(!el.open);
 menu.show(web,30,30,origin);listeners.keydown({key:'Escape',preventDefault(){},stopImmediatePropagation(){}});
 assert(restored);assert(!context.document.body.dataset.trackingMenu);
 menu.show(web,30,30,origin);listeners.pointerdown({target:origin});assert(!context.document.body.dataset.trackingMenu);
 console.log('Menu scroll stability, viewport clamping, target, Escape and outside dismissal checks passed');
}

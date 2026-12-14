'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const defer=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
function setup(custom){
 const calls=[],opened=[],els=new Map(),events={},model={view:'statistics',day:'2026-12-02',period:7,query:'',groupBy:'day',reportType:'top',reportTimeline:'applications',report:null};let ui,loads=0,renders=0;
 const ctx={console,Date,JSON,Number,String,Set,Map,Math,Error,URL,Promise,document:{querySelector:s=>els.get(s)||null,querySelectorAll:()=>[],addEventListener:(n,f)=>(events[n]??=[]).push(f),body:{}},state:{authenticated:true},page:'statistics',modal:{open:false},getComputedStyle:()=>({getPropertyValue:()=>''}),setTimeout,clearTimeout};ctx.window=ctx;
 vm.createContext(ctx);vm.runInContext(fs.readFileSync('web/tracking-chart.js','utf8'),ctx);vm.runInContext(fs.readFileSync('web/tracking-report-ui.js','utf8'),ctx);
 const base={since:new Date('2026-12-01T00:00:00').getTime()/1000,until:new Date('2026-12-03T00:00:00').getTime()/1000,type:'top',timeline:'applications',group_by:'day',chart_type:'bar',name:'Applications',buckets:['2026-12-01','2026-12-02'],summary:{active_seconds:240,tagged_seconds:60,recorded_days:2},series:[{name:'Editor',color:'#007aff',values:[60,120],unit:'seconds',total:180},{name:'Browser',color:'#30a46c',values:[0,60],unit:'seconds',total:60}],table:[['2026-12-01',60,0],['2026-12-02',120,60]],snapshot:'private-chart'};
 const api=async(path,data)=>{calls.push({path,data});if(custom){const response=custom(path,data);if(response!==undefined)return response;}return path==='reports/render'?{...base}:path==='reports/inspect'?{snapshot:'private-search',definition:{since:base.since,until:base.until,timeline:'applications',query:'',untagged:false},items:[],total:0,seconds:0,errors:[]}: {items:[]};};
 const button=(op,label,attrs='')=>`<button data-mt="${op}" ${attrs}>${label}</button>`,select=(id,opts,current)=>`<select id="${id}">${Object.entries(opts).map(([v,label])=>`<option value="${v}" ${String(current)===v?'selected':''}>${label}</option>`).join('')}</select>`;
 const load=async()=>{loads++;const r=await ui.read(base.since,base.until);if(r)model.report=r;};
 ui=ctx.HotTurkeyReportUI.create({model,apiCall:api,load,render:()=>renders++,attr:String,button,select,names:{applications:'应用',documents:'文档'},drill:v=>opened.push(v)});
 return {ctx,ui,model,calls,opened,els,base,load,get loads(){return loads;},get renders(){return renders;}};
}
(async()=>{
 const s=setup();await s.load();assert(s.ui.html().includes('mt-insight-ranking'));assert(s.ui.toolbar().includes('统计开始日期'));assert(!s.ui.html().includes('<aside'),'workspace cannot inherit the app sidebar styles');
 await s.ui.action('report-point',{dataset:{series:'0',bucket:'1'}});await s.ui.action('report-drill',{});
 assert.deepEqual(JSON.parse(JSON.stringify(s.calls.at(-1))),{path:'reports/inspect',data:{snapshot:'private-chart',series:0,bucket:1}});assert.equal(s.opened[0].origin,'statistics');assert(s.opened[0].caption.includes('Editor'));assert.equal(s.opened[0].result.snapshot,'private-search');
 const count=s.calls.length;await s.ui.action('report-point',{dataset:{series:'-1',bucket:'0'}});assert.equal(s.calls.length,count);
 await s.ui.action('report-mode',{dataset:{kind:'untagged'}});assert.equal(s.model.reportType,'untagged');assert.equal(s.loads,2);
 await s.ui.change({id:'mt-period',value:'30'});assert.equal(s.model.period,30);assert.equal(s.model.reportFrom,null);
 const pending=defer(),p=setup(path=>path==='reports/inspect'?pending.promise:undefined);await p.load();await p.ui.action('report-series',{dataset:{series:'0'}});const inspect=p.ui.action('report-drill',{});await p.ui.action('report-series',{dataset:{series:'1'}});pending.resolve({snapshot:'old'});await inspect;assert.equal(p.opened.length,0,'changing selected series cancels a late inspection');
 const locked=defer(),l=setup(path=>path==='reports/inspect'?locked.promise:undefined);await l.load();await l.ui.action('report-series',{dataset:{series:'0'}});const old=l.ui.action('report-drill',{});l.ctx.state.authenticated=false;l.ui.suspend();locked.resolve({snapshot:'private'});await old;assert.equal(l.opened.length,0,'locking hides private drill responses');
 const read=defer(),r=setup(path=>path==='reports/render'?read.promise:undefined),reading=r.load();await new Promise(setImmediate);r.ctx.page='overview';read.resolve(r.base);await reading;assert.equal(r.model.report,null,'late report cannot restore a departed page');
 const range=setup();await range.load();range.model.report={...range.model.report,since:new Date(2026,2,7).getTime()/1000,until:new Date(2026,2,9).getTime()/1000};await range.ui.action('report-range-next',{});assert.equal(range.model.reportFrom,'2026-03-09');assert.equal(range.model.day,'2026-03-10','period navigation uses local calendar days across DST');
 const m=setup();await m.load();assert(!m.ui.html().includes('点击查看'));assert(m.ui.html().includes('单日峰值'));
 const menu=dataset=>m.ui.menuContext({closest:()=>({dataset})});
 const rank=menu({series:'0'});assert.equal(rank.peak,1);assert(rank.items.some(x=>x.id==='inspect'));
 await m.ui.menuAction('peak',rank);await m.ui.action('report-drill',{});
 assert.equal(m.calls.at(-1).data.bucket,1);assert.equal(m.calls.at(-1).data.series,0);
 await m.ui.menuAction('inspect',rank);assert.equal(m.calls.at(-1).data.bucket,null);
 const cell=menu({series:'1',bucket:'0'});assert(!cell.items.some(x=>x.id==='inspect'));
 const copied=[];m.ctx.toast=()=>{};m.ctx.HotTurkeyClipboard={write:async value=>copied.push(value)};
 await m.ui.menuAction('value',cell);assert.equal(copied[0],'0:00:00');
 await m.ui.menuAction('series',rank);assert.equal(copied[1],'2026-12-01\tEditor\t0:01:00\n2026-12-02\tEditor\t0:02:00');
 await m.load();const before=m.calls.length;await m.ui.menuAction('inspect',rank);assert.equal(m.calls.length,before);
 m.ctx.state.authenticated=false;assert.equal(menu({series:'0'}),null);
 console.log('16 insight selection, exact-source drill, filters, privacy, cancellation and calendar navigation checks passed');
})().catch(e=>{console.error(e);process.exitCode=1;});

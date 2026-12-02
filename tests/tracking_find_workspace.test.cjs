'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const defer=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
function setup(custom){
 const nodes=new Map(),calls=[],model={day:'2026-12-02',timeline:'applications',query:'',view:'search',seq:0},ctx={console,Date,JSON,Number,String,Set,Map,Math,Promise,Error,document:{querySelector:s=>nodes.get(s)||null,querySelectorAll:()=>[]},page:'statistics',state:{authenticated:true},modal:{open:false},setTimeout,clearTimeout};ctx.window=ctx;vm.createContext(ctx);vm.runInContext(fs.readFileSync('web/tracking-find.js','utf8'),ctx);
 const response=definition=>({definition,snapshot:'search-frozen',items:[],errors:[],seconds:0,total:0,offset:0,limit:100}),apiCall=async(path,data)=>{calls.push({path,data});const value=custom?.(path,data);return value===undefined?response(data.definition):value;};
 const ui=ctx.HotTurkeyFind.create({model,apiCall,render(){},attr:String,button:(op,label)=>`<button data-mt="${op}">${label}</button>`,names:{applications:'应用'},length:String,tagTools:{},jumpTo(){}});
 return {ctx,ui,model,calls,response,nodes};
}
(async()=>{
 const s=setup();s.ui.open();assert(s.ui.html().includes('添加条件'));s.ui.input({id:'mt-find-builder-value',value:'A"B'});await s.ui.action('find-add-condition');assert.equal(s.calls.at(-1).data.definition.query,'application:"A\\"B"');
 s.ui.change({id:'mt-find-builder-field',value:'duration',dataset:{}});s.ui.input({id:'mt-find-builder-value',value:'5 minutes'});await assert.rejects(s.ui.action('find-add-condition'),/时长/);s.ui.input({id:'mt-find-builder-value',value:'1h30m'});await s.ui.action('find-add-condition');assert(s.calls.at(-1).data.definition.query.endsWith('AND duration>=1h30m'));
 const from=new Date(2026,11,2).getTime()/1000,root=s.response({since:from,until:from+86400,timeline:'applications',query:'',untagged:false});root.snapshot='exact-report-scope';s.ui.open({origin:'statistics',caption:'Editor',result:root});await s.ui.action('find-run');assert.equal(s.calls.at(-1).path,'search/refine');assert.equal(s.calls.at(-1).data.snapshot,'exact-report-scope');assert(s.ui.html().includes('返回统计分析'));
 await s.ui.action('find-back');assert.equal(s.model.view,'statistics');s.ui.open();assert(!s.ui.html().includes('返回统计分析'));await s.ui.action('find-run');assert.equal(s.calls.at(-1).path,'search/render');
 const d=defer(),race=setup(()=>d.promise);race.ui.open();const pending=race.ui.action('find-run');race.ui.open({origin:'statistics',caption:'New scope',result:{...root,total:4}});d.resolve({...root,total:99});await pending;assert(race.ui.html().includes('· 4 项'),'opening a new drill cancels the previous pending search');assert(!race.ui.html().includes('99 项'));
 const hidden=defer(),privateUI=setup(()=>hidden.promise);privateUI.ui.open();const old=privateUI.ui.action('find-run');privateUI.ctx.state.authenticated=false;privateUI.ui.suspend();hidden.resolve(root);await old;assert.equal(privateUI.ui.html(),'');
 console.log('6 guided query, duration validation, exact-scope refinement, back navigation and late-response checks passed');
})().catch(e=>{console.error(e);process.exitCode=1;});

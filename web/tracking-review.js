'use strict';
// A tagging inbox. Every selectable range comes from recorded active time.
window.HotTurkeyReview={create({model,getIndex,attr,button,length,time,icon,render,tagModal,apiCall,load,jumpTo}){
 const D=HotTurkeyDayData,q=(s,r=document)=>r.querySelector(s);
 let app='',minimum=0,size=15,sort='start',chosen=new Set(),anchor='',lastDay='',lastData=null,cache=null,rowCache=null;
 const focus=(selector,key)=>[...(document.querySelectorAll?.(selector)||[])].find(el=>key===undefined||el.dataset.key===key||el.dataset.reviewCheck===key)?.focus?.();
 function build(){
  if(!model.data)return {active:[],remaining:[],tagged:0,total:0,groups:[],items:[],all:[],apps:[],scope:[]};
  if(lastData===model.data&&cache)return cache;
  const data=model.data,index=getIndex(),raw=data.activities||[],computer=raw.filter(v=>v.timeline==='computer');
  const active=D.union((computer.length?computer.filter(v=>v.group_name==='Active'):raw.filter(v=>v.timeline==='applications')).map(v=>[v.start,v.end]));
  const remaining=D.without(active,data.tag_ranges||[]),total=D.duration(active),tagged=total-D.duration(remaining);
  const apps=index.details('applications',null,true,{key:'start',direction:'asc'},false),matched=new Set(data.filtered_ids||[]),scope=model.query?D.intersection(remaining,D.union(raw.filter(r=>matched.has(r.id)).map(r=>[r.start,r.end]))):remaining;
  const groups=new Map();for(const row of apps){const spans=D.intersection([[row.start,row.end]],scope);if(!spans.length)continue;const key=row.bundle||row.application||row.group_name;if(!groups.has(key))groups.set(key,{key,name:row.application||row.group_name,color:row.color,record:row,ranges:[]});groups.get(key).ranges.push(...spans);}
  const values=[...groups.values()].map(g=>({...g,ranges:D.union(g.ranges),seconds:D.duration(g.ranges)})).sort((a,b)=>b.seconds-a.seconds);
  lastData=data;cache={active,remaining,total,tagged,groups:values,apps,scope};return cache;
 }
 function rows(){
  const v=build();if(lastDay!==model.day){chosen.clear();anchor='';app='';lastDay=model.day;}
  const cacheKey=JSON.stringify([app,minimum,size,sort,model.day]);if(rowCache?.source===v&&rowCache.key===cacheKey)return rowCache.items;
  const scope=app?v.groups.find(g=>g.key===app)?.ranges||[]:v.scope;
  const ranges=D.intersection(scope,v.remaining),buckets=new Map(),quantum=size*60;
  for(const [a,b] of ranges){let at=a;while(at<b){const end=quantum?Math.min(b,(Math.floor(at/quantum)+1)*quantum):b,key=quantum?String(Math.floor(at/quantum)*quantum):String(a);if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push([at,end]);at=end;}}
  let items=[...buckets].map(([key,ranges])=>{ranges=D.union(ranges);const activities=v.apps.map(r=>({...r,ranges:D.intersection([[r.start,r.end]],ranges)})).filter(r=>r.ranges.length);const byApp=new Map();for(const r of activities){const key=r.bundle||r.application||r.group_name;if(!byApp.has(key))byApp.set(key,{name:r.application||r.group_name,record:r,ranges:[]});byApp.get(key).ranges.push(...r.ranges);}const main=[...byApp.values()].sort((a,b)=>D.duration(b.ranges)-D.duration(a.ranges))[0];return {key,ranges,start:ranges[0][0],end:ranges.at(-1)[1],seconds:D.duration(ranges),activities,main};}).filter(v=>v.seconds>=minimum*60);
  items.sort((a,b)=>sort==='duration'?b.seconds-a.seconds:a.start-b.start);
  const valid=new Set(items.map(v=>v.key));for(const key of chosen)if(!valid.has(key))chosen.delete(key);if(!valid.has(anchor))anchor=items[0]?.key||'';
  rowCache={source:v,key:cacheKey,items};return items;
 }
 function selected(items=rows()){return D.union(items.filter(v=>chosen.has(v.key)).flatMap(v=>v.ranges));}
 function html(){
  const v=build(),items=rows(),spans=selected(items),seconds=D.duration(spans),percent=v.total?Math.round(v.tagged/v.total*100):0,current=items.find(v=>v.key===anchor),all=items.length&&items.every(v=>chosen.has(v.key));
  const metric=(label,value,note)=>`<div class="mt-metric"><span>${label}</span><strong>${value}</strong><small>${note}</small></div>`;
  const summary=`<header class="mt-work-heading"><div><h2>整理未标记时间</h2><p>为活跃时间补上标签，让工时表有据可查。</p></div>${button('review-auto','自动标签',`aria-label="管理自动标签"`,'subtle')}</header><div class="mt-metrics">${metric('待标记',length(D.duration(v.remaining)),'仅计算活跃时间')}${metric('已标记',length(v.tagged),percent+'% 已完成')}${metric('待处理时段',String(items.length),'按当前筛选显示')}</div><div class="mt-review-progress" role="progressbar" aria-label="手动标签覆盖率" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><span style="width:${percent}%"></span></div>`;
  const groups=`<div class="mt-review-apps" aria-label="按应用筛选未标记时间">${button('review-app','全部应用',`data-key="" aria-pressed="${!app}"`,'mt-chip')}${v.groups.slice(0,2).map(g=>button('review-app',icon(g.record)+`<span>${attr(g.name)}</span><small>${length(g.seconds)}</small>`,`data-key="${attr(g.key)}" aria-pressed="${app===g.key}"`,'mt-chip')).join('')}${v.groups.length>2?`<select id="mt-review-app" aria-label="更多应用"><option value="">更多应用…</option>${v.groups.slice(2).map(g=>`<option value="${attr(g.key)}" ${app===g.key?'selected':''}>${attr(g.name)} · ${length(g.seconds)}</option>`).join('')}</select>`:''}</div>`;
  const controls=`<div class="mt-review-list-head"><label><input id="mt-review-all" type="checkbox" aria-label="选择全部待标记时段" ${all?'checked':''} ${items.length?'':'disabled'}>时段</label><span class="grow"></span><select id="mt-review-size" aria-label="整理时段粒度">${Object.entries({15:'每 15 分钟',30:'每 30 分钟',0:'连续活跃时段'}).map(([n,t])=>`<option value="${n}" ${size===Number(n)?'selected':''}>${t}</option>`).join('')}</select><select id="mt-review-minimum" aria-label="最短待标记时长">${Object.entries({0:'全部时长',1:'至少 1 分钟',5:'至少 5 分钟'}).map(([n,t])=>`<option value="${n}" ${minimum===Number(n)?'selected':''}>${t}</option>`).join('')}</select><select id="mt-review-sort" aria-label="待标记时段排序"><option value="start" ${sort==='start'?'selected':''}>按时间</option><option value="duration" ${sort==='duration'?'selected':''}>按时长</option></select></div>`;
  const list=items.map(item=>`<div class="mt-review-row ${anchor===item.key?'is-current':''}"><input type="checkbox" data-review-check="${item.key}" aria-label="选择 ${time(item.start,false)} 至 ${time(item.end,false)}" ${chosen.has(item.key)?'checked':''}><button data-mt="review-inspect" data-key="${item.key}" aria-pressed="${anchor===item.key}"><span class="mt-review-when">${time(item.start,false)} <span>—</span> ${time(item.end,false)}</span><span class="mt-review-main">${item.main?icon(item.main.record):''}<span>${attr(item.main?.name||'活跃时间')}<small>${item.activities.length} 段活动${item.ranges.length>1?' · 已排除中间空档':''}</small></span></span><strong>${length(item.seconds)}</strong><span class="mt-chevron" aria-hidden="true">›</span></button></div>`).join('');
  const empty=`<div class="mt-work-empty"><span class="mt-empty-symbol" aria-hidden="true">${v.total&&v.remaining.length===0?'✓':'◷'}</span><h3>${!v.total?'当天还没有活跃记录':!v.remaining.length?'当天的活跃时间已整理完成':'当前筛选没有待标记时段'}</h3><p>${!v.total?'记录产生后，可以在这里集中补充标签。':!v.remaining.length?'可以去工时表查看标签汇总。':'试试全部应用或调整最短时长。'}</p>${button(!v.remaining.length&&v.total?'review-timesheet':'review-reset',!v.remaining.length&&v.total?'查看工时表':'清除筛选','','subtle')}</div>`;
  const detail=current?inspector(current):'';
  const actions=`<div class="mt-review-selection"><span>${chosen.size?'已选择 '+chosen.size+' 个时段 · '+length(seconds):'勾选时段可批量添加标签'}</span><span class="grow"></span>${chosen.size?button('review-clear','取消选择','','subtle'):''}${button('review-tag',chosen.size?'标注所选时段':'标注当前时段',items.length?'':'disabled','primary')}</div>`;
  return `<section class="mt-review">${summary}${groups}<div class="mt-review-content"><section class="mt-review-list">${controls}<div class="mt-review-scroll">${list||empty}</div>${actions}</section>${detail}</div></section>`;
 }
 function inspector(item){
  const documents=(model.data.activities||[]).filter(r=>r.timeline==='documents'&&D.intersection([[r.start,r.end]],item.ranges).length);
  const grouped=new Map();for(const r of item.activities){const title=r.title||r.application;if(!grouped.has(title))grouped.set(title,{row:r,ranges:[]});grouped.get(title).ranges.push(...r.ranges);}
  const activities=[...grouped.values()].sort((a,b)=>D.duration(b.ranges)-D.duration(a.ranges));
  const itemHTML=(record,seconds)=>`<span>${icon(record)}<span title="${attr(record.title)}">${attr(record.title||record.application)}</span></span><small>${length(seconds)}</small>`;
  const suggestions=(model.data.activities||[]).filter(r=>r.timeline==='autotags'&&r.tags?.length&&D.intersection([[r.start,r.end]],item.ranges).length);
  return `<section class="mt-review-inspector"><div class="mt-inspector-title"><span>时段详情</span><strong>${time(item.start,false)} — ${time(item.end,false)}</strong><small>活跃 ${length(item.seconds)}</small></div><h3>主要活动</h3><div class="mt-review-evidence">${activities.slice(0,10).map((v,i)=>button('review-jump',itemHTML(v.row,D.duration(v.ranges)),`data-index="${i}" title="在日视图定位"`)).join('')||'<p>没有对应的应用记录</p>'}</div>${documents.length?`<h3>相关网页与文档</h3><div class="mt-review-documents">${[...new Map(documents.map(v=>[v.url||v.document||v.title,v])).values()].slice(0,5).map(v=>`<div>${icon(v)}<span title="${attr(v.url||v.document||v.title)}">${attr(v.title||v.url||v.document)}</span></div>`).join('')}</div>`:''}${suggestions.length?`<div class="mt-review-suggestion"><h3>已有自动标签</h3><p>${attr([...new Set(suggestions.flatMap(v=>v.tags))].join('、'))}</p>${button('review-adopt','采用这段自动标签','','subtle')}</div>`:''}<div class="mt-review-note">仅标注实际活跃的片段，中间的离开时间会保留。</div></section>`;
 }
 const operations=new Set(['review-inspect','review-app','review-clear','review-tag','review-reset','review-jump','review-adopt','review-auto','review-timesheet']);
 async function action(op,el={}){
  const items=rows();
  if(op==='review-inspect'){anchor=el.dataset.key;render();focus('[data-mt=review-inspect]',anchor);return;}
  if(op==='review-app'){app=el.dataset.key;chosen.clear();anchor='';return render();}
  if(op==='review-clear'){chosen.clear();return render();}
  if(op==='review-reset'){app='';minimum=0;model.query='';chosen.clear();return load();}
  if(op==='review-auto')return 'auto-manager';
  if(op==='review-timesheet')return 'timesheet';
  const item=items.find(v=>v.key===anchor);if(!item)return;
  if(op==='review-tag'){model.selection=chosen.size?selected(items):item.ranges;return tagModal();}
  if(op==='review-adopt'){const result=await apiCall('autotags/convert',{since:model.data.since,until:model.data.until,selection:item.ranges,mode:'untagged'});toast('已采用 '+result.count+' 段自动标签');return load();}
  if(op==='review-jump'){const grouped=new Map();for(const r of item.activities){const title=r.title||r.application;if(!grouped.has(title))grouped.set(title,{row:r,ranges:[]});grouped.get(title).ranges.push(...r.ranges);}const values=[...grouped.values()].sort((a,b)=>D.duration(b.ranges)-D.duration(a.ranges)),v=values[Number(el.dataset.index)];if(v)return jumpTo({...v.row,first_range:v.ranges[0],first_activity_id:v.row.original_id||v.row.id});}
 }
 function change(el){if(el.id==='mt-review-app'){app=el.value;chosen.clear();anchor='';return render();}if(el.id==='mt-review-all'){chosen=el.checked?new Set(rows().map(v=>v.key)):new Set();render();q('#mt-review-all')?.focus?.();return;}if(el.dataset.reviewCheck){if(el.checked)chosen.add(el.dataset.reviewCheck);else chosen.delete(el.dataset.reviewCheck);render();focus('[data-review-check]',el.dataset.reviewCheck);return;}if(el.id==='mt-review-size'){size=Number(el.value);chosen.clear();anchor='';}if(el.id==='mt-review-minimum')minimum=Number(el.value);if(el.id==='mt-review-sort')sort=el.value;return render();}
 return {html,action,handles:op=>operations.has(op),change,handlesChange:el=>el.id?.startsWith('mt-review-')||Boolean(el.dataset?.reviewCheck),afterRender(){const el=q('#mt-review-all'),items=rows();if(el)el.indeterminate=chosen.size>0&&chosen.size<items.length;},reset(){chosen.clear();anchor='';lastDay='';lastData=null;cache=null;rowCache=null;},get rows(){return rows();}};
}};

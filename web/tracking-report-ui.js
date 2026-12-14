'use strict';
window.HotTurkeyReportUI={create({model,apiCall,load,render,attr,button,select,names,drill}){
 const q=(s,r=document)=>r.querySelector(s),qa=(s,r=document)=>[...r.querySelectorAll(s)],clone=v=>JSON.parse(JSON.stringify(v));
 const kinds={top:'最多使用',duration:'使用时段',attendance:'出勤',untagged:'未标记时间',custom:'自定义图表'};
 const extra={saved:[],loaded:false,id:null,name:'应用使用',chart_type:'bar',show_average:false,limit:10,folder:'',series:[],attendance_seconds:3600,display:'chart',folders:[]};
 let seriesDraft=null,seriesIndex=null,seriesSequence=0,exportSequence=0,readSequence=0,saveSequence=0,selectedSeries=null,selectedBucket=null,showOptions=false;
 const active=()=>state.authenticated===true&&page==='statistics'&&model.view==='statistics';
 const date=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
 function definition(){return {name:extra.name,type:model.reportType,timeline:model.reportTimeline,group_by:model.groupBy,query:model.query,chart_type:extra.chart_type,show_average:extra.show_average,limit:extra.limit,folder:extra.folder,series:clone(extra.series),attendance_seconds:extra.attendance_seconds};}
 function activate(value){
  extra.id=value.id||null;extra.name=value.name;model.reportType=value.type;model.reportTimeline=value.timeline||'applications';model.groupBy=value.group_by||'day';model.query=value.query||'';
  for(const key of ['chart_type','show_average','limit','folder','series','attendance_seconds'])if(value[key]!==undefined)extra[key]=clone(value[key]);
 }
 async function read(since,until){
  const ticket=++readSequence;
  if(!extra.loaded){const [saved,folders]=await Promise.all([apiCall('entities?kind=reports'),apiCall('entities?kind=folders')]);if(ticket!==readSequence||!active())return;extra.saved=saved.items;extra.folders=folders.items;extra.loaded=true;}
  const value=definition(),report=await apiCall('reports/render',{since,until,definition:value});
  if(ticket!==readSequence||!active())return;
  selectedSeries=null;selectedBucket=null;
  return {...report,definition:value};
 }
 function palette(){const s=getComputedStyle(document.body);return {ink:s.getPropertyValue('--ink').trim(),muted:s.getPropertyValue('--muted').trim(),line:s.getPropertyValue('--line').trim(),background:s.getPropertyValue('--panel').trim()};}
 function toolbar(){
  const end=new Date(model.day+'T12:00:00'),start=model.reportFrom?new Date(model.reportFrom+'T12:00:00'):new Date(end);if(!model.reportFrom)start.setDate(start.getDate()-model.period+1);
  return `${button('report-range-prev','‹','aria-label="上一统计周期"')}<label class="mt-range-label"><span>从</span><input id="mt-report-from" type="date" aria-label="统计开始日期" value="${date(start)}"></label><label class="mt-range-label"><span>至</span><input id="mt-report-through" type="date" aria-label="统计结束日期" value="${date(end)}"></label>${button('report-range-next','›','aria-label="下一统计周期"')}${select('mt-period',{1:'当天',7:'最近 7 天',30:'最近 30 天',90:'最近 90 天',365:'最近一年',...(model.reportFrom?{custom:'自选日期'}:{})},model.reportFrom?'custom':model.period)}<span class="grow"></span>${button('export','导出统计',model.loading?'disabled':'')}`;
 }
 function metric(label,value,note){return `<div class="mt-metric" title="${attr(note)}"><span>${label}</span><strong>${attr(value)}</strong><small>${attr(note)}</small></div>`;}
 // Keep raw report data unchanged for CSV, JSON and snapshot lookups.
 let cachedReport=null,displayReport=null;
 function display(r){
  if(r!==cachedReport){
   cachedReport=r;
   displayReport=r.type==='top'?{...r,series:HotTurkeyChart.distinctSeries(r.series)}:r;
  }
  return displayReport;
 }
 function html(){
  if(!model.report)return '';
  const r=display(model.report);
  const facts=r.summary||{},total=facts.active_seconds??0,tagged=facts.tagged_seconds??0,days=facts.recorded_days??0,coverage=total?Math.round(tagged/total*100):0;
  const tabs=`<div class="mt-report-tabs" role="tablist" aria-label="统计图表">${button('chart-default','探索',`role="tab" aria-selected="${!extra.id}"`)}${extra.saved.map(v=>button('chart-select',attr(v.name),`data-id="${attr(v.id)}" role="tab" aria-selected="${v.id===extra.id}"`)).join('')}${button('chart-new','＋','aria-label="新建统计图表"')}<span class="grow"></span>${button('chart-save','保存图表')}${extra.id?button('chart-rename','重命名')+button('chart-remove','删除图表'):''}</div>`;
  const presets=`<div class="mt-insight-modes" role="group" aria-label="分析内容">${Object.entries(kinds).map(([kind,label])=>button('report-mode',label,`data-kind="${kind}" aria-pressed="${model.reportType===kind}"`)).join('')}</div>`;
  const folders={'':'所有分组',...(model.reportTimeline==='documents'?{websites:'网站',files:'文件'}:{}),...Object.fromEntries(extra.folders.filter(v=>v.timeline===model.reportTimeline).map(v=>[v.id,v.name]))};
  const controls=`<div class="mt-insight-controls">${model.reportType==='top'?select('mt-report-timeline',names,model.reportTimeline):''}${select('mt-group-by',{none:'总计',day:'按日',week:'按周',month:'按月',year:'按年'},model.groupBy)}<span class="grow"></span><div class="mt-segmented" role="group" aria-label="统计呈现">${button('report-display','图表',`data-value="chart" aria-pressed="${extra.display==='chart'}"`)}${button('report-display','表格',`data-value="table" aria-pressed="${extra.display==='table'}"`)}</div>${button('report-options','选项',`aria-expanded="${showOptions}"`,'subtle')}</div>`;
  const options=`<div class="mt-report-controls mt-insight-options" ${showOptions?'':'hidden'}>${select('mt-chart-style',{bar:'柱状图',line:'折线图'},extra.chart_type)}<label><input id="mt-show-average" type="checkbox" ${extra.show_average?'checked':''}>显示平均值</label>${model.reportType==='top'?select('mt-report-folder',folders,extra.folder)+`<label>显示前 <input id="mt-top-limit" type="number" min="1" max="100" aria-label="最多显示分组数" value="${extra.limit}"> 项</label>`:''}${model.reportType==='attendance'?`<label>出勤至少 <input id="mt-attendance-minutes" type="number" min="0" max="1440" value="${extra.attendance_seconds/60}" aria-label="出勤所需跨度（分钟）"> 分钟跨度</label>`:''}</div>`;
  const series=model.reportType==='custom'?`<div class="mt-custom-series">${extra.series.map((s,i)=>`<div><span class="mt-color" style="--item-color:${attr(s.color||'#007aff')}"></span>${button('series-edit',attr(s.name),`data-index="${i}"`)}${button('series-remove','移除',`data-index="${i}" aria-label="移除 ${attr(s.name)}"`)}</div>`).join('')}${button('series-add','＋ 添加系列')}</div>`:'';
  const table=`<div class="mt-table-scroll"><table class="mt-insight-table"><thead><tr><th>日期</th>${r.series.map((v,i)=>`<th>${button('report-series',attr(v.name),`data-series="${i}"`)}</th>`).join('')}</tr></thead><tbody>${r.table.map((row,b)=>`<tr><td>${attr(row[0])}</td>${row.slice(1).map((v,i)=>`<td>${v===null?'—':button('report-point',attr(HotTurkeyChart.format(v,r.series[i].unit)),`data-series="${i}" data-bucket="${b}" aria-label="查看 ${attr(r.series[i].name)} ${attr(row[0])}"`)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const ranking=r.series.map((v,i)=>({v,i})).sort((a,b)=>(b.v.total??b.v.average??0)-(a.v.total??a.v.average??0)),max=Math.max(1,...ranking.map(({v})=>v.total??v.average??0));
  const rankHTML=`<section class="mt-insight-ranking"><div class="mt-section-label">${model.reportType==='top'?'使用排行':'统计系列'}</div>${ranking.map(({v,i},n)=>button('report-series',`<span class="mt-rank-index">${n+1}</span><span class="mt-rank-main"><span><i style="background:${attr(v.color)}"></i>${attr(v.name)}</span><span class="mt-rank-meter"><i style="width:${Math.max(0,(v.total??v.average??0)/max*100)}%;background:${attr(v.color)}"></i></span></span><strong>${attr(HotTurkeyChart.format(v.total??v.average,v.unit))}</strong>`,`data-series="${i}" aria-haspopup="menu" title="${attr(v.name)}" aria-pressed="${selectedSeries===i}"`,'mt-rank-row')).join('')||'<p class="mt-empty">暂无分组</p>'}</section>`;
  const info=selectionHTML(r);
  const note={top:'按实际记录汇总；不同时间线的重叠时间不相加。',duration:'开始与结束表示每天的首末活跃时间，期间可能包含离开时间。',attendance:'按首末活跃时间之间的跨度判断出勤，不代表连续工作。',untagged:'已标记与未标记均以手动标签覆盖的活跃时间计算。',custom:'各系列可独立设置时间线与筛选条件，重叠的系列分别计算。'}[model.reportType];
  const noData=!r.series.length||!r.series.some(v=>v.values.some(n=>n!==null&&n>0));
  const empty=`<div class="mt-work-empty"><span class="mt-empty-symbol" aria-hidden="true">▥</span><h3>${model.reportType==='custom'&&!r.series.length?'添加想要比较的系列':'这个范围没有匹配的记录'}</h3><p>${model.reportType==='custom'?'选择应用、网站或标签，放在同一张图表中比较。':'可更换日期、时间线或清除筛选条件。'}</p>${button(model.reportType==='custom'?'series-add':'report-reset',model.reportType==='custom'?'添加系列':'清除筛选','','subtle')}</div>`;
  const chart=extra.display==='table'?table:noData?empty:r.type==='duration'&&r.group_by==='day'?daySpansHTML(r):typeof ResizeObserver==='undefined'?HotTurkeyChart.html(plotReport(r),palette(),true):'<div class="mt-chart-scroll"></div>';
  return `<section class="mt-report mt-insights">${tabs}<div class="mt-insight-overview"><header class="mt-work-heading"><div><h2>${attr(extra.id?extra.name:kinds[model.reportType])}</h2><p>${note}</p></div></header><div class="mt-metrics">${metric('活跃时间',HotTurkeyChart.format(total),'所选日期范围')}${metric('日均活跃',HotTurkeyChart.format(days?total/days:0),days+' 个有记录的日期')}${metric('手动标签覆盖',coverage+'%',HotTurkeyChart.format(tagged)+' 已标记')}</div>${presets}</div>${controls}${options}${series}<div class="mt-insight-visual"><div class="mt-insight-plot">${chart}</div>${rankHTML}</div><div class="mt-insight-detail" aria-live="polite">${info}</div></section>`;
 }
 function selectionHTML(r){
  if(selectedSeries!==null&&r.series[selectedSeries])return inspectHTML(r,selectedSeries,selectedBucket);
  if(r.type==='top'&&r.series.length&&r.buckets.length>1){
   let best=0,index=null,bucket=null;
   r.series.forEach((v,i)=>v.values.forEach((n,b)=>{if(n>best){best=n;index=i;bucket=b;}}));
   if(index!==null){
    const item=r.series[index],period={day:'单日',week:'单周',month:'单月',year:'单年'}[r.group_by]||'';
    return `<div class="mt-insight-point"><span class="mt-color" style="--item-color:${attr(item.color)}"></span><div><strong>${attr(item.name)}</strong><small>${period}峰值 · ${attr(HotTurkeyChart.bucketLabel(r.buckets[bucket],r.group_by))}</small></div><b>${HotTurkeyChart.format(best,item.unit)}</b><span class="grow"></span>${button('report-point','定位峰值',`data-series="${index}" data-bucket="${bucket}"`,'subtle')}</div>`;
   }
  }
  return `<div class="mt-insight-hint"><span aria-hidden="true">↗</span><div>选择图中的数据点或右侧分组<small>查看数值，并追溯到对应的活动记录。</small></div></div>`;}
 function daySpansHTML(r){
  const clock=at=>{const d=new Date(at*1000);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');};
  return `<div class="mt-day-spans"><div class="mt-day-span-axis"><span>日期</span><div><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div><span>活跃时间</span></div>${r.days.map(d=>{
   if(d.first===null||d.last===null)return `<div class="mt-day-span-row is-empty"><span>${attr(d.day.slice(5))}</span><div class="mt-day-span-track"></div><small>—</small></div>`;
   const first=new Date(d.first*1000),last=new Date(d.last*1000),start=(first.getHours()*60+first.getMinutes())/1440,end=date(last)!==d.day?1:(last.getHours()*60+last.getMinutes())/1440,position=Math.max(0,Math.min(1,start)),width=Math.max(.008,Math.min(1-position,end-position));
   const bucket=r.buckets.indexOf(d.day);return `<button class="mt-day-span-row ${selectedSeries===2&&selectedBucket===bucket?'is-selected':''}" data-mt="report-point" data-series="2" data-bucket="${bucket}" aria-label="${attr(d.day)} ${clock(d.first)} 至 ${clock(d.last)}，活跃 ${attr(HotTurkeyChart.format(d.active))}"><span>${attr(d.day.slice(5))}</span><span class="mt-day-span-track"><span style="left:${position*100}%;width:${width*100}%"></span></span><strong>${attr(HotTurkeyChart.format(d.active))}</strong></button>`;
  }).join('')}<p>横条表示首末活动之间的跨度，离开时间仍包含在跨度内。</p></div>`;
 }
 function inspectHTML(r,index,bucket){
  const item=r.series[index],value=bucket===null?item.total??item.average:item.values[bucket],label=bucket===null?'所选日期范围':r.buckets[bucket];
  return `<div class="mt-insight-point"><span class="mt-color" style="--item-color:${attr(item.color)}"></span><div><strong>${attr(r.type==='duration'&&index===2?'首末活动跨度':item.name)}</strong><small>${attr(label)}</small></div><b>${attr(HotTurkeyChart.format(value,item.unit))}</b><span class="grow"></span>${button('report-drill','查看活动记录',value===null||!value?'disabled':'','subtle')}${button('report-clear-point','×','aria-label="取消数据点选择"','subtle')}</div>`;
 }
 async function inspectSelection(){
  const root=model.report,index=selectedSeries,bucket=selectedBucket;if(!root?.snapshot||index===null)return;
  const ticket=++seriesSequence,result=await apiCall('reports/inspect',{snapshot:root.snapshot,series:index,bucket});
  if(ticket!==seriesSequence||!active()||model.report!==root)return;
  return drill?.({result,origin:'statistics',caption:root.series[index].name+' · '+(bucket===null?'所选日期范围':root.buckets[bucket])});
 }
 function createModal(rename=false){
  openModal(rename?'重命名图表':'新建图表',sheetGroup('',field('名称',`<input id="mt-chart-name" autofocus maxlength="200" value="${attr(rename?extra.name:kinds[model.reportType])}">`)+(rename?'':field('类型',select('mt-new-chart-type',kinds,model.reportType)))),`${button('close','取消')}${button(rename?'chart-rename-submit':'chart-new-submit','保存','','primary')}`,'compact');
 }
 async function save(asNew=false){
  const value=definition();if(asNew||!extra.id)value.name=q('#mt-chart-name')?.value||extra.name;
  const ticket=++saveSequence,saved=await apiCall('entities/save',{kind:'reports',id:asNew?null:extra.id,value});
  if(ticket!==saveSequence||!active())return null;
  const index=extra.saved.findIndex(v=>v.id===saved.id);if(index<0)extra.saved.push(saved);else extra.saved[index]=saved;activate(saved);return saved;
 }
 function collectSeries(){
  if(!q('#mt-series-name'))return;
  seriesDraft={name:q('#mt-series-name').value,timeline:q('#mt-series-timeline').value,query:q('#mt-series-query').value,color:q('#mt-series-color').value,match:q('#mt-series-match')?.value||'any',groups:qa('[data-mt-series-group]:checked',modal).map(v=>v.value),folder:seriesDraft?.folder||''};
 }
 async function seriesModal(index=null,existing=null){
  const sequence=++seriesSequence;seriesIndex=index;seriesDraft=existing||clone(index===null?{name:'新系列',timeline:'applications',groups:[],match:'any',query:'',color:['#007aff','#af52de','#30a46c','#e18a12','#da5260','#00a3a3'][extra.series.length%6]}:extra.series[index]);
  const report=model.report;if(!report)return;const params=new URLSearchParams({since:String(report.since),until:String(report.until),timeline:seriesDraft.timeline});
    const choices=(await apiCall('groups?'+params)).items;if(sequence!==seriesSequence||page!=='statistics'||model.view!=='statistics')return;
  const missing=seriesDraft.groups.filter(v=>!choices.some(c=>c.name===v));const items=[...choices,...missing.map(name=>({name,seconds:0}))];
  openModal(index===null?'添加统计系列':'编辑统计系列',`${sheetGroup('系列',field('名称',`<input id="mt-series-name" autofocus maxlength="200" value="${attr(seriesDraft.name)}">`)+field('时间线',select('mt-series-timeline',names,seriesDraft.timeline))+field('颜色',`<input id="mt-series-color" type="color" value="${attr(seriesDraft.color||'#007aff')}">`)+field('筛选',`<input id="mt-series-query" value="${attr(seriesDraft.query)}" placeholder="可选">`))}${sheetGroup('分组',`${seriesDraft.timeline==='tags'?field('匹配',select('mt-series-match',{any:'匹配任一标签',all:'匹配全部标签'},seriesDraft.match)):''}<input id="mt-series-search" type="search" aria-label="搜索系列分组" placeholder="搜索分组"><div class="mt-series-choices">${items.map(v=>`<label class="sheet-check" data-group-name="${attr(v.name.toLocaleLowerCase())}"><input type="checkbox" data-mt-series-group value="${attr(v.name)}" ${seriesDraft.groups.includes(v.name)?'checked':''}><span>${attr(v.name)}</span><small>${HotTurkeyChart.format(v.seconds)}</small></label>`).join('')||'<p class="sheet-status">这段时间没有可选分组</p>'}</div>`,'未勾选分组时统计整个时间线。')}`,`${button('close','取消')}${button('series-save','保存系列','','primary')}`,'form');
 }
 function exportModal(){
  if(model.loading)throw Error('统计正在更新，请稍后导出');
  if(model.view==='timesheet'&&model.sheetDirty)throw Error('工时表有未生成的修改，请先生成工时表');
  if(model.view==='timesheet'&&model.report?.errors?.length)throw Error('请先修正自动标签的计算错误');
  if(!model.report)throw Error('尚无可导出的报表');
  if(model.view==='timesheet'&&model.sheetUsage?.active&&(model.sheetUsage.loading||!model.sheetUsage.report))throw Error('请等待使用明细更新后再导出');
  const formats={csv:'CSV 数据',xlsx:'Excel 工作簿',json:'JSON 数据',...(model.view==='statistics'?{jpeg:'JPEG 图表'}:{})};
  openModal('导出统计',sheetGroup('',field('格式',select('mt-export-format',formats,'csv'))),`${button('close','取消')}${button('report-export-submit','导出','','primary')}`,'compact');
 }
 function saveBlob(blob,name){const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 async function closeForDownload(){
  closeModal();const deadline=Date.now()+4000;
  while(document.documentElement.classList.contains('native-sheet')){if(Date.now()>deadline)throw Error('请关闭编辑窗口后重试导出');await new Promise(resolve=>setTimeout(resolve,30));}
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 }
 async function exportReport(){
  if(model.loading||model.view==='timesheet'&&(model.sheetDirty||model.sheetUsage?.active&&model.sheetUsage.loading))return;
  const marker=q('#mt-export-format'),format=marker.value,root=model.report,view=model.view,usage=view==='timesheet'&&Boolean(model.sheetUsage?.active),report=usage?model.sheetUsage.report:root,ticket=++exportSequence;
  if(!report)return;
  const date=at=>{const d=new Date(at*1000);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
  const range=view==='timesheet'?date(report.since)+'_'+date(report.until-.001):model.day,name='Broccoli-'+range+'-'+(usage?'timesheet-usage':view);
  const authorized=()=>ticket===exportSequence&&state.authenticated===true&&page==='statistics'&&model.report===root&&model.view===view&&(view!=='timesheet'||!model.sheetDirty&&Boolean(model.sheetUsage?.active)===usage&&(!usage||!model.sheetUsage.loading&&model.sheetUsage.report===report));
  const owns=()=>authorized()&&modal.open&&q('#mt-export-format')===marker;
  const control=q('[data-mt=report-export-submit]',modal);if(control)control.disabled=true;
  try{
   if(format==='json'&&!usage){if(!owns())return;await closeForDownload();if(authorized()){const value=report.snapshot?{...report}:report;if(report.snapshot)delete value.snapshot;download(name+'.json',value);}return;}
   if(format==='jpeg'){const blob=await HotTurkeyChart.image(display(report),palette());if(!owns())return;await closeForDownload();if(authorized())saveBlob(blob,name+'.jpg');return;}
   const payload=usage?{kind:'timesheet-usage',snapshot:report.snapshot}:{kind:view==='timesheet'?'timesheet':'report',since:report.since,until:report.until,definition:report.definition,...(view==='timesheet'&&report.snapshot?{snapshot:report.snapshot}:{})};
   const response=await fetch('/api/tracking/export',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','X-HotTurkey-Session':auth},body:JSON.stringify({...payload,format})});
   if(!owns())return;
   if(!response.ok)throw Error((await response.json()).error||'导出失败');const blob=await response.blob();if(!owns())return;await closeForDownload();if(authorized())saveBlob(blob,name+'.'+format);
  }catch(error){if(authorized()&&(owns()||!modal.open))throw error;}finally{if(control?.isConnected)control.disabled=false;}
 }
 const operations=new Set(['chart-default','chart-select','chart-new','chart-new-submit','chart-save','chart-rename','chart-rename-submit','chart-remove','series-add','series-edit','series-remove','series-save','report-export-submit','report-mode','report-series','report-point','report-drill','report-clear-point','report-options','report-display','report-range-prev','report-range-next','report-reset']);
 async function action(op,element){
  if(op==='report-options'){showOptions=!showOptions;return render();}
  if(op==='report-display'){extra.display=element.dataset.value;return render();}
  if(op==='report-mode'){if(!kinds[element.dataset.kind])return;model.reportType=element.dataset.kind;extra.id=null;extra.name=kinds[model.reportType];return load();}
  if(op==='report-series'||op==='report-point'){const i=Number(element.dataset.series),b=op==='report-point'?Number(element.dataset.bucket):null;if(!Number.isInteger(i)||!model.report?.series[i]||b!==null&&(!Number.isInteger(b)||b<0||b>=model.report.buckets.length))return;const reveal=element.closest?.('.mt-insight-detail');selectPoint(i,b);if(reveal)revealPoint(i,b);return;}
  if(op==='report-clear-point'){return selectPoint(null,null);}
  if(op==='report-drill')return inspectSelection();
  if(op==='report-reset'){model.query='';extra.folder='';return load();}
  if(op==='report-range-prev'||op==='report-range-next'){
   const r=model.report;if(!r)return;const from=new Date(r.since*1000),end=new Date((r.until-.001)*1000),count=Math.round((Date.UTC(end.getFullYear(),end.getMonth(),end.getDate())-Date.UTC(from.getFullYear(),from.getMonth(),from.getDate()))/86400000)+1,delta=count*(op==='report-range-next'?1:-1);from.setDate(from.getDate()+delta);end.setDate(end.getDate()+delta);model.reportFrom=date(from);model.day=date(end);return load();
  }

  if(op==='chart-default'){extra.id=null;extra.name='临时图表';return load();}
  if(op==='chart-select'){const value=extra.saved.find(v=>v.id===element.dataset.id);if(value)activate(value);return load();}
  if(op==='chart-new')return createModal();
  if(op==='chart-rename')return createModal(true);
  if(op==='chart-new-submit'){model.reportType=q('#mt-new-chart-type').value;extra.name=q('#mt-chart-name').value;if(model.reportType!=='custom')extra.series=[];if(!await save(true))return;closeModal();return load();}
  if(op==='chart-save'){if(!extra.id)return createModal();if(!await save())return;return render();}
  if(op==='chart-rename-submit'){extra.name=q('#mt-chart-name').value;if(!await save())return;closeModal();return load();}
  if(op==='chart-remove'){if(!confirm('删除这张保存的图表？统计记录会保留。'))return;await apiCall('entities/delete',{kind:'reports',id:extra.id});extra.saved=extra.saved.filter(v=>v.id!==extra.id);extra.id=null;return load();}
  if(op==='series-add')return seriesModal();
  if(op==='series-edit')return seriesModal(Number(element.dataset.index));
  if(op==='series-remove'){extra.series.splice(Number(element.dataset.index),1);return load();}
  if(op==='series-save'){collectSeries();if(!seriesDraft.name.trim())throw Error('请输入系列名称');if(seriesIndex===null)extra.series.push(clone(seriesDraft));else extra.series[seriesIndex]=clone(seriesDraft);closeModal();return load();}
  if(op==='report-export-submit')return exportReport();
 }
 const controls=new Set(['mt-chart-type','mt-report-timeline','mt-group-by','mt-chart-style','mt-show-average','mt-report-display','mt-top-limit','mt-report-folder','mt-attendance-minutes','mt-series-timeline','mt-report-from','mt-report-through','mt-period']);
 async function change(el){
  if(el.id==='mt-period'){model.period=Number(el.value)||7;model.reportFrom=null;return load();}
  if(el.id==='mt-report-from'||el.id==='mt-report-through'){
   const from=q('#mt-report-from')?.value,through=q('#mt-report-through')?.value;if(!from||!through)return;const a=new Date(from+'T12:00:00'),b=new Date(through+'T12:00:00');if(!Number.isFinite(+a)||!Number.isFinite(+b)||date(a)!==from||date(b)!==through||b<a)throw Error('请选择有效的起止日期');model.reportFrom=from;model.day=through;return load();
  }

  if(el.id==='mt-series-timeline'){const previous=seriesDraft.timeline;collectSeries();seriesDraft.groups=previous===el.value?seriesDraft.groups:[];seriesDraft.match='any';return seriesModal(seriesIndex,seriesDraft);}
  if(el.id==='mt-report-display'){extra.display=el.value;return render();}
  if(el.id==='mt-chart-type')model.reportType=el.value;
  if(el.id==='mt-report-timeline'){model.reportTimeline=el.value;extra.folder='';}
  if(el.id==='mt-group-by')model.groupBy=el.value;
  if(el.id==='mt-chart-style')extra.chart_type=el.value;
  if(el.id==='mt-show-average')extra.show_average=el.checked;
  if(el.id==='mt-top-limit'){const value=Number(el.value);if(!Number.isInteger(value)||value<1||value>100)throw Error('显示数量应为 1–100');extra.limit=value;}
  if(el.id==='mt-report-folder')extra.folder=el.value;
  if(el.id==='mt-attendance-minutes'){const value=Number(el.value)*60;if(!Number.isInteger(value)||value<0||value>86400)throw Error('出勤跨度应为 0–1440 分钟');extra.attendance_seconds=value;}
  return load();
 }
 document.addEventListener('input',event=>{if(event.target.id==='mt-series-search'){const needle=event.target.value.toLocaleLowerCase();qa('[data-group-name]',modal).forEach(v=>v.hidden=!v.dataset.groupName.includes(needle));}});
 function plotReport(r){
  if(r.type!=='duration')return r;
  return {...r,series:r.series.slice(2).map((v,i)=>({...v,source_index:i+2}))};
 }
 function menuContext(element){
  const el=element.closest('[data-mt="report-series"],[data-mt="report-point"]'),report=model.report;
  if(!el||!active()||model.loading||!report)return null;
  const index=Number(el.dataset.series),item=report.series[index],bucket=el.dataset.bucket===undefined?null:Number(el.dataset.bucket);
  if(!item||bucket!==null&&!report.buckets[bucket])return null;
  const value=bucket===null?item.total??item.average:item.values[bucket];
  const items=[],add=(id,label,icon,group=0)=>items.push({id,label,icon,group});
  if(report.snapshot&&value>0)add('inspect','查看活动记录','locate');
  const pinned=index===selectedSeries&&bucket===selectedBucket;
  add(pinned?'clear':'pin',pinned?'取消突出显示':'突出显示','select');
  const peak=item.values.reduce((best,v,i)=>v!=null&&(best===null||v>item.values[best])?i:best,null);
  if(item.unit!=='clock'&&report.buckets.length>1&&peak!==null&&item.values[peak]>0&&peak!==bucket)
   add('peak','定位峰值 · '+HotTurkeyChart.bucketLabel(report.buckets[peak],report.group_by),'locate');
  add('name','复制名称','copy',1);
  add('value',item.unit==='days'?'复制天数':item.unit==='clock'?'复制时间':'复制时长','copy',1);
  if(report.buckets.length>1)add('series','复制'+({day:'每日',week:'每周',month:'每月',year:'每年'}[report.group_by]||'分组')+'数据','file',1);
  return {report,index,bucket,items,peak,value,title:item.name+(bucket===null?'':' · '+report.buckets[bucket])};
 }
 async function menuAction(op,{report,index,bucket,peak,value}){
  const current=()=>active()&&!modal.open&&model.report===report&&!model.loading;
  if(!current())return;
  const item=report.series[index],format=v=>HotTurkeyChart.format(v,item.unit);
  if(op==='clear')return selectPoint(null,null);
  if(['pin','peak','inspect'].includes(op)){
   selectPoint(index,op==='peak'?peak:bucket);
   if(op==='inspect')return inspectSelection();
   if(op==='peak')revealPoint(index,peak);
   return;
  }
  if(!['name','value','series'].includes(op))return;
  const text=op==='name'?item.name:op==='value'?format(value):
   report.buckets.map((key,i)=>[key,item.name,format(item.values[i])].join('\t')).join('\n');
  if(await HotTurkeyClipboard.write(text,current)&&current())toast('已复制');
 }
 let observer=null,tip=null,hoverNode=null;
 function markSeries(index){
  for(const group of qa('.mt-chart-svg g[data-index]'))group.classList.toggle('is-muted',index!==null&&Number(group.dataset.index)!==index);
  for(const row of qa('.mt-rank-row'))row.classList.toggle('is-linked',index!==null&&Number(row.dataset.series)===index);
 }
 function clearHover(){
  if(!hoverNode)return;
  hoverNode=null;tip?.remove();tip=null;markSeries(selectedSeries);
  q('.mt-chart-band.is-current')?.classList.remove('is-current');
 }
 function revealPoint(index,bucket){
  q(`.mt-insight-plot [data-series="${index}"][data-bucket="${bucket}"]`)?.scrollIntoView({block:'nearest',inline:'center'});
  q(`.mt-rank-row[data-series="${index}"]`)?.scrollIntoView({block:'nearest'});
 }
 function selectPoint(index,bucket){
  seriesSequence++;selectedSeries=index;selectedBucket=bucket;
  clearHover();
  const detail=q('.mt-insight-detail');
  if(!detail)return render();
  detail.innerHTML=selectionHTML(display(model.report));
  paintSelection();
 }
 function paintSelection(){
  markSeries(selectedSeries);
  for(const row of qa('.mt-rank-row'))row.setAttribute('aria-pressed',String(Number(row.dataset.series)===selectedSeries));
  for(const point of qa('.mt-insight-plot [data-mt=report-point].is-selected'))point.classList.remove('is-selected');
  if(selectedSeries===null)return;
  const key=selectedBucket===null?'':`[data-bucket="${selectedBucket}"]`;
  for(const point of qa(`.mt-insight-plot [data-mt=report-point][data-series="${selectedSeries}"]${key}`))point.classList.add('is-selected');
 }
 function tooltipHTML(r,bucket,index){
  const key=r.buckets[bucket],day=r.group_by==='day'?r.days?.find(d=>d.day===key):null;
  const label=r.group_by==='week'?key+' 起的一周':r.group_by==='day'?key+' · '+HotTurkeyChart.bucketLabel(key,'day').split(' ')[1]:key;
  let rows=plotReport(r).series.map((v,i)=>({v,i:v.source_index??i,value:v.values[bucket]}))
   .filter(row=>row.value!=null&&(row.value>0||row.i===index))
   .sort((a,b)=>b.value-a.value);
  const total=rows.length,pointed=rows.find(row=>row.i===index);
  rows=rows.slice(0,6);
  if(pointed&&!rows.includes(pointed))rows[5]=pointed;
  const span=r.type==='duration'&&day?.first!=null&&day.last!=null?
   '<small>'+[day.first,day.last].map(at=>new Date(at*1000).toTimeString().slice(0,5)).join(' – ')+' · 活跃 '+HotTurkeyChart.format(day.active)+'</small>':'';
  return `<header>${attr(label)}</header>${span}`+rows.map(({v,i,value})=>
    `<div class="${i===index?'is-current':''}"><i style="background:${attr(v.color)}"></i><span>${attr(r.type==='duration'?'首末活动跨度':v.name)}</span><b>${HotTurkeyChart.format(value,v.unit)}</b></div>`).join('')+
    (!total?'<small>暂无记录</small>':total>rows.length?`<small>另有 ${total-rows.length} 项</small>`:'');
 }
 function hover(event){
  const node=event.target.closest('.mt-rank-row,.mt-chart-band,.mt-insight-plot [data-mt="report-point"]');
  if(!node){clearHover();return;}
  if(!active()||modal.open||document.body.dataset.trackingMenu||!model.report)return;
  const index=node.dataset.series===undefined?null:Number(node.dataset.series);
  if(hoverNode!==node){
   clearHover();hoverNode=node;markSeries(index??selectedSeries);
   if(node.dataset.bucket===undefined)return;
   const bucket=Number(node.dataset.bucket);
   q(`.mt-chart-band[data-bucket="${bucket}"]`)?.classList.add('is-current');
   tip=document.createElement('div');tip.className='mt-chart-tip';tip.setAttribute('role','tooltip');
   tip.innerHTML=tooltipHTML(display(model.report),bucket,index);
   node.closest('.mt-insights').append(tip);
  }
  if(!tip)return;
  const rect=event.clientX==null?node.getBoundingClientRect():null;
  const x=event.clientX??rect.left+rect.width/2,y=event.clientY??rect.top;
  const box=tip.getBoundingClientRect(),zoom=Number(document.body.style.zoom)||1;
  const edge=node.closest('.mt-insight-plot').getBoundingClientRect().right;
  const left=x+box.width+24<edge||x<box.width+24?x+14:x-box.width-14;
  tip.style.left=Math.max(8,Math.min(left,innerWidth-box.width-8))/zoom+'px';
  tip.style.top=Math.max(8,Math.min(y-22,innerHeight-box.height-8))/zoom+'px';
 }
 function afterRender(){
  observer?.disconnect();observer=null;clearHover();
  const visual=q('.mt-insight-visual');
  if(!visual)return;
  visual.addEventListener('keydown',event=>{
   if(event.key==='Escape')clearHover();
   if((event.key==='Enter'||event.key===' ')&&event.target.matches('.mt-chart-svg [data-mt=report-point]')){
    event.preventDefault();selectPoint(Number(event.target.dataset.series),Number(event.target.dataset.bucket));
   }
  });
  visual.addEventListener('pointermove',hover);
  visual.addEventListener('focusin',hover);
  visual.addEventListener('pointerout',e=>{if(hoverNode&&!hoverNode.contains(e.relatedTarget))clearHover();});
  visual.addEventListener('focusout',clearHover);
  visual.closest('.mt-insights').addEventListener('scroll',clearHover,true);
  const scroll=q('.mt-chart-scroll',visual),root=model.report;
  if(scroll&&typeof ResizeObserver!=='undefined'){
   observer=new ResizeObserver(([entry])=>{
    if(!scroll.isConnected||!active()||root!==model.report)return;
    clearHover();
    const {width,height}=entry.contentRect;
    scroll.innerHTML=HotTurkeyChart.svg(plotReport(display(root)),palette(),true,{width:Math.floor(width),height:Math.floor(height)});
    paintSelection();
   });
   observer.observe(scroll);
  }
  paintSelection();
 }
 return {read,html,toolbar,suspend(){cachedReport=displayReport=null;clearHover();observer?.disconnect();observer=null;readSequence++;seriesSequence++;exportSequence++;saveSequence++;Object.assign(extra,{loaded:false,saved:[],folders:[],id:null,name:'应用使用',series:[],folder:''});selectedSeries=null;selectedBucket=null;},afterRender,menuContext,menuAction,clearHover,export:exportModal,handles:op=>operations.has(op),action,handlesChange:el=>controls.has(el.id),change,definition};
}};

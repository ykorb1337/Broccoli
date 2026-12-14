'use strict';
// Geometry shared by the visible SVG and exported image; no chart library/CDN.
(() => {
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const valid=v=>typeof v==='number'&&Number.isFinite(v);
 const ink=(v,fallback)=>{
  if(/^#(?:[a-f\d]{3,4}|[a-f\d]{6}|[a-f\d]{8})$/i.test(v||''))return v;
  const parts=/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(0?(?:\.\d+)|0|1(?:\.0+)?))?\s*\)$/.exec(v||'');
  return parts&&parts.slice(1,4).every(n=>Number(n)<=255)?v:fallback;
 };
 function format(value,unit='seconds'){
  if(value==null)return '—';if(unit==='days')return Number(value.toFixed(2))+' 天';
  const n=Math.round(Math.max(0,value)),hours=Math.floor(n/3600),minutes=String(Math.floor(n%3600/60)).padStart(2,'0'),seconds=String(n%60).padStart(2,'0');return `${hours}:${minutes}:${seconds}`;
 }
 // Keep stored group colours whenever distinguishable. Reassign close neighbours
 // only on this chart, including its ranking, tooltip and image export.
 function distinctSeries(series){
  const choices=['#007aff','#e07715','#139b78','#bf52cc','#e14962','#558337','#5e5ce6','#9a6344','#159ab8','#907b12'];
  const rgb=c=>c.slice(1).match(/../g).map(x=>parseInt(x,16));
  const used=[];
  function distance(c){
   const [r,g,b]=rgb(c);
   return Math.min(...used.map(([x,y,z])=>(r-x)**2+(g-y)**2+(b-z)**2));
  }
  return series.map(item=>{
   let color=item.color;
   if(!/^#[a-f0-9]{6}$/i.test(color))return item;
   if(distance(color)<85**2){
    const best=choices.reduce((a,b)=>distance(a)>=distance(b)?a:b);
    if(distance(best)>distance(color))color=best;
   }
   used.push(rgb(color));
   return {...item,color};
  });
 }
 function axisLabel(value,unit,maximum){
  if(unit==='days')return format(value,unit);
  if(unit==='clock')return format(value,unit).slice(0,-3);
  if(value===0)return '0';
  const [scale,suffix]=maximum>=3600?[3600,'小时']:maximum>=240?[60,'分钟']:[1,'秒'];
  return Number((value/scale).toFixed(2))+suffix;
 }
 function bucketLabel(key,group){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(key))return key;
  const d=new Date(key+'T12:00:00'),md=(d.getMonth()+1)+'/'+d.getDate();
  return group==='day'?md+' 周'+'日一二三四五六'[d.getDay()]:group==='week'?md+' 起':md;
 }
 function geometry(report,size){
  const count=report.buckets.length,series=report.series;
  const bucketWidth=report.chart_type==='line'?15:Math.max(26,Math.min(520,series.length*5.8));
  const fitWeek=count<=7&&series.length<=10;
  const width=size?Math.min(24000,Math.max(size.width,fitWeek?320:82+count*bucketWidth)):Math.min(12000,Math.max(640,count*42,count*Math.min(140,series.length*10)));
  const height=size?Math.max(124,size.height):260;
  const box={left:64,right:width-18,top:20,bottom:height-(size?35:48)},span=box.right-box.left,step=span/Math.max(1,count);
  let maximum=1;for(const item of series)for(const value of item.values)if(valid(value))maximum=Math.max(maximum,value);
  if(report.show_average)for(const item of series)if(valid(item.average))maximum=Math.max(maximum,item.average);
  if(series.some(v=>v.unit==='clock'))maximum=Math.max(maximum,86400);
  if(series[0]?.unit==='days')maximum=Math.max(1,Math.ceil(maximum));
  else{
   maximum=Math.max(maximum,60);const steps=[1,5,10,15,30,60,300,600,900,1800,3600,7200,10800,21600,43200,86400,172800,604800,2592000,31536000];
   const step=steps.find(v=>v>=maximum/4)||Math.pow(10,Math.ceil(Math.log10(maximum/4)));maximum=Math.ceil(maximum/step)*step;
  }
  const y=value=>box.bottom-(box.bottom-box.top)*value/maximum;
  const slot=Math.min(52,step*.84/Math.max(1,series.length)),gap=Math.min(3,slot*.16);
  const points=series.map((item,index)=>({name:item.name,color:ink(item.color,'#007aff'),unit:item.unit||'seconds',average:item.average,
   points:item.values.map((value,i)=>valid(value)?{value,index:i,bucket:report.buckets[i],x:box.left+(i+.5)*step,y:y(value),
     left:box.left+(i+.5)*step+(index-series.length/2)*slot+gap/2,width:slot-gap,height:box.bottom-y(value)}:null)}));
  return {width,height,box,step,maximum,points,y};
 }
 function svg(report,palette={},interactive=false,size){
  const p=geometry(report,size),{box}=p,foreground=ink(palette.ink,'#1d1d1f'),muted=ink(palette.muted,'#6e6e73'),line=ink(palette.line,'#e5e5e7'),background=ink(palette.background,'#ffffff');
  const ticks=report.series[0]?.unit==='days'?[4,3,2,1].find(n=>p.maximum%n===0||p.maximum>=8):4;
  const axes=Array.from({length:ticks+1},(_,i)=>{const value=p.maximum*i/ticks,y=p.y(value);return `<path d="M${box.left} ${y}H${box.right}" stroke="${line}"/><text x="${box.left-8}" y="${y+4}" fill="${muted}" text-anchor="end">${esc(axisLabel(value,report.series[0]?.unit,p.maximum))}</text>`;}).join('');
  const shortDay=interactive&&report.group_by==='day'&&p.step<65;
  const stride=Math.max(1,Math.ceil((shortDay?44:interactive?65:78)/p.step));
  const labels=report.buckets.map((key,i)=>{
   if((report.buckets.length-1-i)%stride)return '';
   const x=Math.min(p.width-(shortDay?19:interactive?36:42),box.left+(i+.5)*p.step);
   return `<text x="${x}" y="${box.bottom+23}" fill="${muted}" text-anchor="middle">${esc(interactive?bucketLabel(key,shortDay?null:report.group_by):key)}</text>`;
  }).join('');
  const bands=interactive?report.buckets.map((_,i)=>`<rect class="mt-chart-band" data-bucket="${i}" x="${box.left+i*p.step}" y="${box.top}" width="${p.step}" height="${box.bottom-box.top}" fill="transparent"/>`).join(''):'';
  const plots=p.points.map((item,seriesIndex)=>{
   const source=Number.isInteger(report.series[seriesIndex].source_index)?report.series[seriesIndex].source_index:seriesIndex;
   const target=point=>interactive?`data-mt="report-point" data-series="${source}" data-bucket="${point.index}" role="button" aria-haspopup="menu"`:'';
   const label=point=>`${item.name} · ${point.bucket} · ${format(point.value,item.unit)}`;
   let marks='';
   if(report.chart_type==='line'){
    let path='';for(const point of item.points){if(!point){if(path)marks+=`<path class="mt-chart-line" d="${path}" fill="none" stroke="${item.color}" stroke-width="2"/>`;path='';}else path+=(path?'L':'M')+point.x+' '+point.y+' ';}if(path)marks+=`<path class="mt-chart-line" d="${path}" fill="none" stroke="${item.color}" stroke-width="2"/>`;
    marks+=item.points.filter(Boolean).map(point=>`<circle ${target(point)} tabindex="0" aria-label="${esc(label(point))}" cx="${point.x}" cy="${point.y}" r="3" fill="${item.color}">${interactive?'':'<title>'+esc(label(point))+'</title>'}</circle>`).join('');
   }else marks=item.points.filter(Boolean).map(point=>`<rect ${target(point)} tabindex="0" aria-label="${esc(label(point))}" x="${point.left}" y="${point.y}" width="${point.width}" height="${point.height}" rx="2" fill="${item.color}">${interactive?'':'<title>'+esc(label(point))+'</title>'}</rect>`).join('');
   if(report.show_average&&valid(item.average))marks+=`<path class="mt-chart-average" d="M${box.left} ${p.y(item.average)}H${box.right}" fill="none" stroke="${item.color}" stroke-width="1.3" stroke-dasharray="5 4"><title>${esc(item.name+' 平均 '+format(item.average,item.unit))}</title></path>`;
   return `<g data-index="${source}" data-series="${esc(item.name)}">${marks}</g>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" class="mt-chart-svg" role="${interactive?'group':'img'}" aria-label="${esc(report.name||'使用统计图表')}" width="${p.width}" height="${p.height}" viewBox="0 0 ${p.width} ${p.height}" style="font:12px -apple-system,BlinkMacSystemFont,sans-serif">${interactive?'':'<title>'+esc(report.name||'使用统计图表')+'</title>'}<rect width="100%" height="100%" fill="${background}"/>${axes}${labels}${bands}${plots}</svg>`;
 }
 function html(report,palette,interactive=false){
  if(!report.series.length)return '<div class="mt-empty">这段时间暂无统计记录</div>';
  const legend=report.series.map(item=>`<div class="mt-series"><span class="mt-color" style="--item-color:${ink(item.color,'#007aff')}"></span><span>${esc(item.name)}</span><b>${item.total==null?'':esc(format(item.total,item.unit))}</b>${report.show_average?`<small>平均 ${esc(format(item.average,item.unit))}</small>`:''}</div>`).join('');
  return `<div class="mt-chart-scroll">${svg(report,palette,interactive)}</div><div class="mt-chart-legend">${legend}</div>`;
 }
 function spanGeometry(report){return {width:960,height:Math.max(150,85+(report.days||[]).length*28)};}
 function spanSVG(report,palette={}){
  const p=spanGeometry(report),foreground=ink(palette.ink,'#1d1d1f'),muted=ink(palette.muted,'#6e6e73'),line=ink(palette.line,'#e5e5e7'),background=ink(palette.background,'#ffffff'),left=100,width=710;
  const hour=at=>{const d=new Date(at*1000);return (d.getHours()*3600+d.getMinutes()*60+d.getSeconds())/86400;};
  const rows=(report.days||[]).map((d,i)=>{const y=55+i*28,empty=d.first==null||d.last==null,start=empty?0:hour(d.first),end=empty?0:new Date(d.last*1000).toDateString()!==new Date(d.first*1000).toDateString()?1:hour(d.last),span=Math.max(.008,Math.min(1-start,end-start));return `<text x="14" y="${y+5}" fill="${foreground}">${esc(d.day)}</text><rect x="${left}" y="${y-6}" width="${width}" height="12" rx="4" fill="${line}"/>${empty?'':`<rect x="${left+start*width}" y="${y-6}" width="${span*width}" height="12" rx="4" fill="#007aff" opacity=".65"/>`}<text x="945" y="${y+5}" text-anchor="end" fill="${muted}">${empty?'—':format(d.active)}</text>`;}).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${p.width}" height="${p.height}" viewBox="0 0 ${p.width} ${p.height}" style="font:12px -apple-system,BlinkMacSystemFont,sans-serif"><title>${esc(report.name||'每日使用时段')}</title><rect width="100%" height="100%" fill="${background}"/><text x="14" y="22" fill="${muted}">日期</text>${[0,6,12,18,24].map(h=>`<text x="${left+h/24*width}" y="22" fill="${muted}" text-anchor="middle">${String(h).padStart(2,'0')}:00</text>`).join('')}<text x="945" y="22" text-anchor="end" fill="${muted}">活跃时间</text>${rows}<text x="14" y="${p.height-12}" fill="${muted}">横条表示首末活动之间的跨度，包含期间的离开时间。</text></svg>`;
 }
 async function image(report,palette,type='image/jpeg'){
  const spans=report.type==='duration'&&report.group_by==='day',source=new Blob([spans?spanSVG(report,palette):svg(report.type==='duration'?{...report,series:report.series.slice(2)}:report,palette)],{type:'image/svg+xml'}),url=URL.createObjectURL(source);
  try{
   const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('无法生成图表图片'));img.src=url;});
   const p=spans?spanGeometry(report):geometry(report),canvas=document.createElement('canvas'),scale=Math.min(2,8192/p.width,8192/p.height,Math.sqrt(24000000/(p.width*p.height)));canvas.width=Math.max(1,Math.round(p.width*scale));canvas.height=Math.max(1,Math.round(p.height*scale));
   const context=canvas.getContext('2d');if(!context)throw Error('无法生成图表图片');context.fillStyle='#ffffff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(img,0,0,canvas.width,canvas.height);
   return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('无法生成图表图片')),type,.95));
  }finally{URL.revokeObjectURL(url);}
 }
 const exported={distinctSeries,axisLabel,bucketLabel,format,geometry,svg,html,image,spanSVG,spanGeometry};if(typeof module!=='undefined'&&module.exports)module.exports=exported;else window.HotTurkeyChart=exported;
})();

'use strict';
const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const API_BASE = String(window.KATUP_CONFIG?.apiBase || '').replace(/\/+$/, '');
const state = {telemetry: {}, comparison: {}};
let stream, retryTimer, lastComparison = '';
let frames = [], lastFrameReceived = 0, packetInterval = 250, currentRun = null;
const vehicleNodes = new Map();
const views = {corridor: [-340,-205,1020,390], bottleneck:[140,-85,290,170], junction:[-130,-110,450,220], all:[-580,-355,1460,710]};
let view = [...views.corridor];
const palette = ['#cbdde9','#84b8ed','#f1d68d','#dda3ab','#b8c1cf','#a6d6d0'];
function apiUrl(path){return API_BASE ? `${API_BASE}${path.startsWith('/')?path:`/${path}`}` : path;}
function apiFetch(path, options={}){return fetch(apiUrl(path), {...options, credentials:'include'});}
function socketUrl(path){const base=new URL(API_BASE||location.origin, location.href);base.protocol=base.protocol==='https:'?'wss':base.protocol==='http:'?'ws':base.protocol;base.pathname=path;base.search='';base.hash='';return base.toString();}
function svgEl(tag, attrs={}) {const e=document.createElementNS(NS,tag); for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;}
function setText(id, value){const e=$(id);if(e&&e.textContent!==String(value))e.textContent=value;}
function fmt(v,d=0){return v===undefined||v===null||!Number.isFinite(Number(v))?'—':Number(v).toFixed(d);}
function fmtInt(v){return v===undefined||v===null||!Number.isFinite(Number(v))?'—':Math.round(Number(v)).toLocaleString('en-US');}
function statusClass(el,status){if(!el)return;el.textContent=status;el.className='status-chip '+(['ACTIVE','ADAPTIVE','KATUP_ACTIVE','SUMO VERIFIED','MONITORING','THROTTLING'].includes(status)?'active':status==='RISK'?'warn':'');}
function polyline(points, cls, width){return svgEl('polyline',{points:points.map(([x,y])=>`${x},${-y}`).join(' '),class:cls,'stroke-width':width});}
async function buildMap(){
  const r=await apiFetch('/api/network');if(!r.ok)throw Error('Network unavailable'); const net=await r.json();
  const roads=$('roads');
  const main=new Set(['edge_W2J','edge_pre_bottle','edge_bottleneck','edge_bottle_exit','edge_post_merge']);
  const bypass=new Set(['edge_W2NW','edge_NW2N','edge_J2N','edge_alt_1','edge_alt_2','edge_alt2NE_east','edge_NE_east2E','edge_W2SW','edge_SW2S','edge_S2SE','edge_SE2E']);
  for(const e of net.edges){for(const lane of e.lanes){roads.append(polyline(lane.shape,'road-edge',lane.width+1));}}
  for(const j of net.junctions)$('junctions').append(svgEl('polygon',{points:j.shape.map(([x,y])=>`${x},${-y}`).join(' '),fill:'#263c4a'}));
  for(const e of net.edges){for(const lane of e.lanes){
    const kind=e.internal?'':main.has(e.id)?' main-lane':bypass.has(e.id)?' bypass-lane':'';
    roads.append(polyline(lane.shape,'road-lane'+kind,lane.width-.16));
    if(!e.internal)roads.append(polyline(lane.shape,'lane-guide',.10));
  }}
  const zone=$('workzone');
  zone.append(svgEl('path',{d:'M172,-6.2 L204,-.2 L350,-.2 L350,-7.8 L172,-7.8 Z',fill:'url(#hazard)',stroke:'#ffad6b','stroke-width':.5}));
  zone.append(svgEl('rect',{x:210,y:-11,width:130,height:3,rx:1,fill:'#342820',stroke:'#ed924c','stroke-width':.4}));
  for(let x=178;x<=350;x+=10){const y=x<204? -7.2+(x-178)/26*6.3:-.9;
    zone.append(svgEl('path',{d:`M${x},${y-1}l-1,2h2z`,fill:'#ff9b45',stroke:'#fff1bc','stroke-width':.3}));}
  for(const x of [190,250,310])zone.append(svgEl('path',{d:`M${x},5.8h10m-4,-1.2l4,1.2l-4,1.2`,stroke:'#e1e9ed','stroke-width':.5,fill:'none'}));
  const labels=[[-240,-28,'WEST JUNCTION'],[-530,38,'VIRTUAL VMS'],[-48,32,'JUNCTION J1 (KATUP)'],[38,-167,'NORTHERN BYPASS'],[265,-48,'BOTTLENECK · 2 → 1 LANE'],[270,43,'Work zone 150 m · 5 km/h'],[600,-28,'EASTBOUND']];
  for(const [x,y,name] of labels){const text=svgEl('text',{x,y,class:'road-label','text-anchor':name.startsWith('BOTTLENECK')||name.startsWith('Work zone')?'middle':'start'});text.textContent=name;$('labels').append(text);}
  $('labels').append(svgEl('path',{d:'M265,-39V-13',stroke:'#f3a464','stroke-width':1,'stroke-dasharray':'3 3'}));
  $('signals').append(svgEl('rect',{id:'junctionWarning',x:-11,y:-11,width:22,height:22,fill:'transparent',stroke:'#ffd269','stroke-width':.7,'stroke-dasharray':'2 2'}));
  $('signals').append(svgEl('rect',{x:-20,y:10,width:21,height:8,rx:3,fill:'#101b25',stroke:'#537988','stroke-width':.6}),svgEl('circle',{cx:-15,cy:14,r:2,class:'signal-light',id:'signal-light'}));
}
function updateView(){ $('map').setAttribute('viewBox', view.join(' '));$('map').classList.toggle('close-up',view[2]<200); }
function chooseView(name){view=[...views[name]];updateView();document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('selected',b.dataset.view===name));}
function zoom(factor){const [x,y,w,h]=view; const nw=Math.max(100,Math.min(2200,w*factor)),nh=nw*h/w;view=[x+(w-nw)/2,y+(h-nh)/2,nw,nh];updateView();}
let dragging=null;
$('map').addEventListener('pointerdown',e=>{if(e.button!==0)return;dragging={x:e.clientX,y:e.clientY,view:[...view]};$('map').setPointerCapture(e.pointerId);});
$('map').addEventListener('pointermove',e=>{if(!dragging)return;const rect=$('map').getBoundingClientRect();const scale=Math.min(rect.width/dragging.view[2],rect.height/dragging.view[3]);view=[dragging.view[0]-(e.clientX-dragging.x)/scale,dragging.view[1]-(e.clientY-dragging.y)/scale,...dragging.view.slice(2)];updateView();});
$('map').addEventListener('pointerup',()=>dragging=null);$('map').addEventListener('pointercancel',()=>dragging=null);
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>chooseView(b.dataset.view));
$('zoomIn').onclick=()=>zoom(.75);$('zoomOut').onclick=()=>zoom(1.3);
$('mapFullscreen').onclick=async()=>{if(document.fullscreenElement)await document.exitFullscreen();else if($('mapContainer').requestFullscreen)await $('mapContainer').requestFullscreen();else chooseView('bottleneck');};
function clearFrames(){frames=[];lastFrameReceived=0;for(const n of vehicleNodes.values())n.remove();vehicleNodes.clear();}
function acceptVehicles(t){
  if(!Array.isArray(t.vehicles_sample)||!Number.isFinite(t.updated))return;
  const stamp=t.updated*1000;if(frames.length&&stamp<=frames[frames.length-1].wall)return;
  if(frames.length){const gap=stamp-frames[frames.length-1].wall;if(gap>0&&gap<2500)packetInterval=packetInterval*.75+gap*.25;}
  frames.push({wall:stamp,vehicles:new Map(t.vehicles_sample.map(v=>[v.id,v]))});if(frames.length>20)frames.shift();lastFrameReceived=performance.now();
  setText('mapVehicleCount',`${t.vehicles} vehicles`);$('mapEmpty').hidden=!!t.vehicles_sample.length;
}
function carNode(v){
  let e=vehicleNodes.get(v.id);if(e)return e;
  const kind=v.kind==='truck'?'truck':v.kind==='delivery'||v.kind==='bus'?'van':'car';
  e=svgEl('g',{'data-id':v.id,class:'vehicle-model'});e.append(svgEl('use',{href:'#'+kind}));
  const title=svgEl('title');title.textContent=v.id;e.append(title);e.dataset.kind=kind;
  $('vehicles').append(e);vehicleNodes.set(v.id,e);return e;
}
function animate(now){
  if(!document.hidden&&frames.length){
    const latest=frames[frames.length-1];const running=state.telemetry.running;
    const target=running?latest.wall+Math.min(now-lastFrameReceived,packetInterval*2)-Math.min(1700,Math.max(250,packetInterval*1.8)):latest.wall;
    let a=frames[0],b=a;
    for(const frame of frames){if(frame.wall<=target)a=frame;if(frame.wall>=target){b=frame;break;}b=frame;}
    const ratio=a===b?1:Math.max(0,Math.min(1,(target-a.wall)/(b.wall-a.wall)));
    const visible=new Set([...a.vehicles.keys(),...b.vehicles.keys()]);
    for(const [id,el] of vehicleNodes){if(!visible.has(id)){el.remove();vehicleNodes.delete(id);}}
    for(const id of visible){const va=a.vehicles.get(id),vb=b.vehicles.get(id),v=vb||va,p=va||v;
      const f=va&&vb?ratio:1;const x=p.x+(v.x-p.x)*f,y=p.y+(v.y-p.y)*f;
      const change=((v.angle-p.angle+540)%360)-180,angle=(p.angle||0)+change*f;
      const el=carNode(v);const index=[...id].reduce((n,c)=>n+c.charCodeAt(0),0)%palette.length;
      const color=v.rerouted?'#00F5D4':palette[index];if(el.dataset.color!==color){el.style.color=color;el.dataset.color=color;}
      const radians=angle*Math.PI/180, length=v.length||4.6;
      const cx=x-Math.sin(radians)*length/2,cy=-y+Math.cos(radians)*length/2;
      const baseLength=el.dataset.kind==='truck'?8.5:el.dataset.kind==='van'?6:4.6;
      const scaleX=length/baseLength*1.25,scaleY=(v.width||1.8)/(el.dataset.kind==='truck'?2.4:el.dataset.kind==='van'?2:1.8)*1.25;
      const transform=`translate(${cx.toFixed(2)} ${cy.toFixed(2)}) rotate(${(angle-90).toFixed(1)}) scale(${scaleX.toFixed(2)} ${scaleY.toFixed(2)})`;
      if(el.dataset.transform!==transform){el.setAttribute('transform',transform);el.dataset.transform=transform;}
      const opacity=String(!va?ratio:!vb?1-ratio:1);if(el.style.opacity!==opacity)el.style.opacity=opacity;
    }
  }
  requestAnimationFrame(animate);
}
function renderComparison(c){
  const sig=JSON.stringify(c);if(sig===lastComparison)return;lastComparison=sig;
  const b=c.baseline||{},k=c.katup||{},bs=b.summary||{},ks=k.summary||{};
  if(!Number.isFinite(bs.completed_trips)||!Number.isFinite(ks.completed_trips))return;
  const tripGain=bs.completed_trips?((ks.completed_trips-bs.completed_trips)/bs.completed_trips*100):0;
  const waitDiff=bs.avg_waitingTime?((ks.avg_waitingTime-bs.avg_waitingTime)/bs.avg_waitingTime*100):0;
  setText('tripBadge',`${tripGain>=0?'+':''}${fmt(tripGain,1)}%`);
  $('katupTripsVal').innerHTML=`${fmtInt(ks.completed_trips)} <small>KATUP</small>`;
  setText('baseTripsVal',`vs ${fmtInt(bs.completed_trips)} (Baseline)`);
  setText('waitBadge',`${waitDiff>=0?'+':''}${fmt(waitDiff,1)}%`);
  $('katupWaitVal').innerHTML=`${fmt(ks.avg_waitingTime,1)} s <small>KATUP</small>`;
  setText('baseWaitVal',`vs ${fmt(bs.avg_waitingTime,1)} s (Baseline)`);
  $('katupSpillVal').innerHTML=`${fmtInt(ks.spillback_seconds)} s <small>KATUP</small>`;
  setText('baseSpillVal',`vs ${fmtInt(bs.spillback_seconds)} s (Baseline)`);
  $('katupBlockVal').innerHTML=`${fmtInt(ks.junction_blocked_seconds)} s <small>KATUP</small>`;
  setText('baseBlockVal',`vs ${fmtInt(bs.junction_blocked_seconds)} s (Baseline)`);
  setText('comparisonMethod',`Verified paired SUMO runs · Seed ${b.seed} · ${fmtInt(b.final?.simulation_time||1800)} s (30 min) · ${fmtInt(b.case?.planned_vehicles||1590)} vehicles conserved · ${ks.collisions||0} collisions · ${ks.teleports||0} teleports.`);
}
function render(t){
  const m=t.metrics||{},d=m.downstream||{},u=m.upstream||{},ctrl=t.control||{};
  setText('downstream',fmt(d.vehicles));setText('upstream',fmt(u.vehicles));
  setText('speedValue',d.vehicles===0?'—':fmt(d.speed_kmh,1));setText('rerouted',fmt(ctrl.rerouted));
  setText('mapSub',t.scenario?`${t.scenario==='katup'?'With KATUP':'Baseline (No KATUP)'} · ${fmt(t.simulation_time)} / 1800 s · ${fmt(t.vehicles)} vehicles`:'Press Start Simulation to watch live traffic');
  $('liveDot').className='dot '+(t.running?'live':'');
  setText('liveLabel',t.running?'Running':t.error?'Error':t.finished?'Completed':'Ready');
  statusClass($('scenarioChip'),t.running?ctrl.mode||'RUNNING':t.finished?'DONE':'IDLE');
  statusClass($('obsStatus'),t.running?'MONITORING':'WAITING');
  const active=t.running&&t.scenario==='katup';
  statusClass($('valveStatus'),active?(ctrl.mode==='KATUP_ACTIVE'?'THROTTLING':ctrl.mode||'ADAPTIVE'):'DISABLED');
  statusClass($('routeStatus'),active?(ctrl.route_mode||'STANDBY'):'DISABLED');
  const observer=m.observer||{};
  setText('queueMeters',`${fmt(observer.queue_m,1)} m`);setText('upstreamMeters',`${fmt(observer.upstream_queue_m,1)} m`);
  const spilling=!!observer.spillback,blocked=observer.junction_stopped>0;
  setText('spillbackStatus',blocked?'GRIDLOCK: Vehicles blocked inside Junction J1':spilling?'SPILLBACK: Queue reached Junction J1':'Junction J1 is clear');
  $('spillbackStatus').classList.toggle('danger',spilling||blocked);
  const warning=$('junctionWarning');if(warning)warning.setAttribute('fill',blocked?'#ff758f55':'transparent');
  const phase=t.phase||{},index=phase.index;const green=index===3,yellow=index===4;
  setText('phaseText',index==null?'Waiting to start':`West Light · ${green?'Green':yellow?'Yellow':'Red'}`);
  setText('phaseDetail',phase.next_switch?`Remaining: ${fmt(Math.max(0,phase.next_switch-t.simulation_time),1)} s`:'—');
  setText('agentAction',ctrl.last_action||'Press Start Simulation to see live actions.');
  const signal=$('signal-light');if(signal)signal.style.fill=green?'#80ef95':yellow?'#ffd269':'#ff758f';
  $('lights').innerHTML=`<i class="light ${!green&&!yellow?'red':''}"></i><i class="light ${yellow?'yellow':''}"></i><i class="light ${green?'green':''}"></i>`;
  setText('connection','Live SUMO + TraCI');
  renderComparison(state.comparison);
  $('stop').disabled=!t.running;
}
function accept(payload){
  const t=payload.telemetry||{};const run=t.run_id||`${t.scenario}`;
  if(run!==currentRun){clearFrames();currentRun=run;state.telemetry={};}
  if((t.updated||0)<(state.telemetry.updated||0))return;
  state.telemetry={...state.telemetry,...t};if(payload.comparison){state.comparison=payload.comparison;}
  acceptVehicles(state.telemetry);render(state.telemetry);
}
async function refresh(){try{const r=await apiFetch('/api/status');if(r.redirected){location.href=apiUrl('/login');return;}const p=await r.json();p.telemetry={...p.telemetry,running:p.running,public_mode:p.public_mode};accept(p);}catch{setText('connection','Reconnecting…');}}
function connectStream(){clearTimeout(retryTimer);stream=new WebSocket(socketUrl('/api/stream'));stream.onmessage=e=>{try{accept(JSON.parse(e.data));}catch(err){console.error(err);}};stream.onclose=()=>{retryTimer=setTimeout(connectStream,1800);};stream.onerror=()=>stream.close();}
async function command(path){$('start').disabled=true;if(path.includes('/api/start/')){state.telemetry={};}try{const r=await apiFetch(path,{method:'POST'});if(!r.ok)throw Error(await r.text());await refresh();}catch{setText('liveLabel','Command failed');}finally{$('start').disabled=false;}}
$('start').onclick=()=>command(`/api/start/${$('mode').value}?delay_ms=${$('speed').value}`);
$('stop').onclick=()=>command('/api/stop');
buildMap().catch(()=>setText('mapSub','Failed to load map. Reload page.'));
chooseView(innerWidth<621?'bottleneck':'corridor');
refresh();connectStream();
setInterval(()=>{if(!stream||stream.readyState!==WebSocket.OPEN)refresh();},4000);
requestAnimationFrame(animate);

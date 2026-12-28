(()=>{
'use strict';
// ───────────────────────────── NEON CORE SURVIVOR ─────────────────────────────
const $=s=>document.querySelector(s), canvas=$('#gameCanvas'), ctx=canvas.getContext('2d',{alpha:false});
const TAU=Math.PI*2, RND=Math.random;
const WEP={
  pistol:{name:'Pistol',short:'Pistol',icon:'✦',color:'#53f4ff',desc:'A precise bolt finds the nearest foe.'},
  machine:{name:'Machine Gun',short:'SMG',icon:'⌁',color:'#b8ff5a',desc:'Rapid-fire bursts shred the swarm.'},
  blades:{name:'Rotating Blades',short:'Blades',icon:'◈',color:'#ff65d6',desc:'Orbiting blades carve nearby enemies.'},
  missiles:{name:'Missiles',short:'Missiles',icon:'➤',color:'#ff9c4a',desc:'Homing rockets detonate in a blast.'},
  lightning:{name:'Lightning Chain',short:'Chain',icon:'ϟ',color:'#b5a2ff',desc:'A bolt jumps between clustered targets.'},
  fire:{name:'Fire Tornado',short:'Fire',icon:'♨',color:'#ff653d',desc:'A roaming vortex burns everything.'},
  laser:{name:'Laser',short:'Laser',icon:'╱',color:'#ff3f73',desc:'Piercing beams melt a line of enemies.'},
  magnet:{name:'Magnet',short:'Magnet',icon:'✧',color:'#fce36a',desc:'Pull gems from across the battlefield.'}
};
const WEAPON_IDS=Object.keys(WEP);
const UPGRADES=[
  ...WEAPON_IDS.map(id=>({id,title:WEP[id].name,icon:WEP[id].icon,desc:WEP[id].desc,type:'weapon'})),
  {id:'damage',title:'Overcharge',icon:'↗',desc:'+22% damage to every weapon.',type:'stat'},
  {id:'speed',title:'Kinetic Drive',icon:'»',desc:'+18% movement speed.',type:'stat'},
  {id:'health',title:'Core Repair',icon:'♥',desc:'Restore 45 HP and gain +15 max HP for this run.',type:'stat'},
  {id:'cooldown',title:'Quick Circuit',icon:'⟳',desc:'All weapons fire 16% faster.',type:'stat'},
  {id:'area',title:'Wideband',icon:'◎',desc:'Expand weapon range, auras and blast radius.',type:'stat'},
  {id:'armor',title:'Hardlight Shell',icon:'⬡',desc:'Reduce incoming damage by 12%.',type:'stat'}
];
const SHOP=[
  {id:'hp',name:'Reinforced Core',desc:'+10 starting max integrity',base:45,max:5},
  {id:'damage',name:'Weapon Calibration',desc:'+5% permanent damage',base:55,max:5},
  {id:'speed',name:'Kinetic Servos',desc:'+4% permanent move speed',base:40,max:5},
  {id:'magnet',name:'Vacuum Field',desc:'+18% gem pickup radius',base:45,max:5}
];
const CHARACTERS=[
  {id:'nova',name:'NOVA',icon:'◉',desc:'Balanced. The default survivor.',cost:0,bonus:'Balanced'},
  {id:'volt',name:'VOLT',icon:'ϟ',desc:'Starts with +18% fire rate.',cost:180,bonus:'Rapid fire'},
  {id:'echo',name:'ECHO',icon:'✧',desc:'Starts with a wider gem field.',cost:220,bonus:'Gem magnet'},
  {id:'titan',name:'TITAN',icon:'⬡',desc:'Starts with 30 extra integrity.',cost:260,bonus:'Heavy core'}
];
const DAILY=[
  {id:'kills',name:'Clear 40 hostiles',goal:40,reward:50},
  {id:'survive',name:'Survive for 90 seconds',goal:90,reward:65},
  {id:'gems',name:'Collect 25 XP shards',goal:25,reward:45}
];
const MAX_TIME=300;

// ───────────────────────────── SAVE / META ─────────────────────────────
const defaults={coins:0,shop:{hp:0,damage:0,speed:0,magnet:0},unlocked:['nova'],character:'nova',missions:{day:'',claimed:{},progress:{}}};
let save;
try{save=Object.assign({},defaults,JSON.parse(localStorage.getItem('neon-core-save')||'{}'))}catch{save=JSON.parse(JSON.stringify(defaults))}
save.shop=Object.assign({},defaults.shop,save.shop);
if(!Array.isArray(save.unlocked)||!save.unlocked.length)save.unlocked=['nova'];
const today=new Date().toISOString().slice(0,10);
if(!save.missions||save.missions.day!==today)save.missions={day:today,claimed:{},progress:{}};
if(!CHARACTERS.some(c=>c.id===save.character))save.character='nova';
const persist=()=>{try{localStorage.setItem('neon-core-save',JSON.stringify(save))}catch(e){}};
persist();

// ───────────────────────────── CANVAS ─────────────────────────────
let dpr=1,w=innerWidth,h=innerHeight,glowGrad=null,fireGrad=null;
function resize(){
  dpr=Math.min(devicePixelRatio||1,2);
  const rect=$('#app').getBoundingClientRect();w=Math.max(240,Math.round(rect.width));h=Math.max(400,Math.round(rect.height));
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  canvas.style.width=w+'px';canvas.style.height=h+'px';ctx.setTransform(dpr,0,0,dpr,0,0);
  glowGrad=ctx.createRadialGradient(0,0,10,0,0,Math.max(w,h)*.62);
  glowGrad.addColorStop(0,'rgba(28,58,104,.42)');glowGrad.addColorStop(.5,'rgba(13,26,52,.18)');glowGrad.addColorStop(1,'rgba(5,8,18,0)');
  fireGrad=ctx.createRadialGradient(0,0,.05,0,0,1);
  fireGrad.addColorStop(0,'rgba(255,220,120,.95)');fireGrad.addColorStop(.42,'rgba(255,105,45,.6)');fireGrad.addColorStop(1,'rgba(255,50,20,0)');
}
addEventListener('resize',resize);resize();

// ───────────────────────────── STATE ─────────────────────────────
let mode='menu',raf=0,last=0;
let elapsed=0,kills=0,runCoins=0,spawnClock=0,surgeClock=30,bossClock=60,boss=null;
let enemies=[],gems=[],particles=[],effects=[],numbers=[],chests=[],pending=[];
let screenShake=0,invuln=0,upgradeDue=15,rerolls=1,weaponMap={},weaponCooldown={},hudTimer=0,chestCd=0;
let player={x:0,y:0,hp:100,max:100,level:1,xp:0,next:8,damage:1,speed:200,fireRate:1,range:1,armor:0};
const keys={};
const joy={x:0,y:0,active:false,id:null,cx:0,cy:0};
let toastTimer=0;

function show(sel,on=true){$(sel).classList.toggle('show',on)}
function setBoss(on){$('#bossbar').classList.toggle('show',on);$('#gameScreen').classList.toggle('boss-on',on)}
function toast(title,sub=''){$('#toast').innerHTML=title+(sub?`<small>${sub}</small>`:'');$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),1700)}

// ───────────────────────────── META UI ─────────────────────────────
function updateSaveUI(){
  $('#coinHud').textContent=save.coins;
  $('#shopCoins').textContent=save.coins;
  const c=CHARACTERS.find(x=>x.id===save.character)||CHARACTERS[0];
  $('#characterBtn').textContent='PILOT: '+c.name+' ▾';
}
function renderShop(){
  updateSaveUI();
  $('#shopGrid').innerHTML=SHOP.map(it=>{
    const lv=save.shop[it.id]||0,cost=it.base*(lv+1),maxed=lv>=it.max,can=save.coins>=cost;
    return `<div class="shopitem"><strong>${it.name} <span style="color:#4cf4ff">${lv}/${it.max}</span></strong><small>${it.desc}</small><button data-shop="${it.id}" ${maxed||!can?'disabled':''}>${maxed?'MAXED':'BUY · ◆ '+cost}</button></div>`;
  }).join('');
  document.querySelectorAll('[data-shop]').forEach(b=>b.onclick=()=>{
    const it=SHOP.find(x=>x.id===b.dataset.shop),lv=save.shop[it.id]||0,cost=it.base*(lv+1);
    if(lv<it.max&&save.coins>=cost){save.coins-=cost;save.shop[it.id]=lv+1;persist();renderShop()}
  });
}
function renderChars(){
  $('#characterList').innerHTML=CHARACTERS.map(c=>{
    const unlocked=save.unlocked.includes(c.id),active=save.character===c.id;
    return `<button class="char ${active?'selected':''}" data-char="${c.id}"><span style="font-size:22px;color:#4cf4ff">${c.icon}</span><b>${c.name}${active?' · ACTIVE':''}</b><small>${unlocked?c.desc:`${c.desc}<br>UNLOCK · ◆ ${c.cost}`}</small></button>`;
  }).join('');
  document.querySelectorAll('[data-char]').forEach(b=>b.onclick=()=>{
    const c=CHARACTERS.find(x=>x.id===b.dataset.char);if(!c)return;
    if(save.unlocked.includes(c.id)){save.character=c.id;persist();renderChars();updateSaveUI()}
    else if(save.coins>=c.cost){save.coins-=c.cost;save.unlocked.push(c.id);save.character=c.id;persist();renderChars();updateSaveUI()}
  });
}
function renderMissions(){
  const p=save.missions.progress||{};
  $('#missions').innerHTML=DAILY.map(m=>{
    const n=Math.min(m.goal,p[m.id]||0),done=n>=m.goal,claimed=!!save.missions.claimed?.[m.id];
    return `<div class="mission">${m.name}<b>${claimed?'✓ CLAIMED':done?'READY · ◆ '+m.reward:`${Math.floor(n)}/${m.goal} · ◆ ${m.reward}`}</b><div class="meter"><div class="fill xpfill" style="width:${100*n/m.goal}%"></div></div>${done&&!claimed?`<button data-claim="${m.id}" style="margin-top:7px;background:#153044;border:1px solid #4cf4ff66;border-radius:4px;padding:5px 12px;color:#dff;cursor:pointer">CLAIM REWARD</button>`:''}</div>`;
  }).join('');
  document.querySelectorAll('[data-claim]').forEach(b=>b.onclick=()=>{
    const m=DAILY.find(x=>x.id===b.dataset.claim);if(!m||save.missions.claimed?.[m.id])return;
    save.missions.claimed[m.id]=true;save.coins+=m.reward;persist();renderMissions();
  });
}
function setProgress(id,n){const p=save.missions.progress||(save.missions.progress={});p[id]=(p[id]||0)+n}

function menu(){
  mode='menu';cancelAnimationFrame(raf);
  $('#menu').classList.add('active');$('#gameScreen').classList.remove('active');
  ['#upgradeOverlay','#pauseOverlay','#endOverlay','#shopOverlay','#missionOverlay','#charOverlay'].forEach(s=>show(s,false));
  removeMenuLayers();updateSaveUI();
}
function removeMenuLayers(){$('#gameScreen').style.filter='';$('#gameScreen').classList.remove('boss-on')}

// ───────────────────────────── RUN LIFECYCLE ─────────────────────────────
function startRun(){
  ['#shopOverlay','#missionOverlay','#charOverlay','#endOverlay','#pauseOverlay','#upgradeOverlay'].forEach(s=>show(s,false));
  $('#menu').classList.remove('active');$('#gameScreen').classList.add('active');$('#gameScreen').style.filter='';
  mode='playing';elapsed=0;kills=0;runCoins=0;spawnClock=1.2;surgeClock=30;bossClock=60;boss=null;
  enemies=[];gems=[];particles=[];effects=[];numbers=[];chests=[];pending=[];
  screenShake=0;invuln=0;upgradeDue=15;rerolls=1;weaponMap={pistol:1};weaponCooldown={};hudTimer=0;chestCd=0;
  const maxHp=100+save.shop.hp*10+(save.character==='titan'?30:0);
  player={x:0,y:0,hp:maxHp,max:maxHp,level:1,xp:0,next:8,damage:1+save.shop.damage*.05,speed:200*(1+save.shop.speed*.04),fireRate:save.character==='volt'?1.18:1,range:1,armor:0};
  for(let i=0;i<6;i++)spawnAtEdge();
  setBoss(false);
  renderWeapons();updateHud();
  last=performance.now();cancelAnimationFrame(raf);raf=requestAnimationFrame(loop);
}
function pause(){
  if(mode==='playing'){mode='paused';show('#pauseOverlay')}
  else if(mode==='paused'){mode='playing';show('#pauseOverlay',false);last=performance.now()}
}
function endRun(won=false,quiet=false){
  if(mode==='ended'||mode==='menu')return;
  mode='ended';
  const earned=runCoins;save.coins+=earned;runCoins=0;
  const survive=save.missions.progress?.survive||0;
  if(elapsed>survive)save.missions.progress.survive=Math.min(DAILY[1].goal,Math.floor(elapsed));
  persist();
  $('#endEyebrow').textContent=won?'VOID CONQUERED':'RUN TERMINATED';
  $('#endTitle').textContent=won?'CORE ASCENDANT':'CORE OVERLOAD';
  $('#endDesc').textContent=won?'Five minutes. A new legend rises from the neon.':'The void claims another. Your core rebuilds, and the credits are yours.';
  $('#endKills').textContent=kills;$('#endLevel').textContent=player.level;$('#endCoins').textContent=earned;
  updateHud();
  if(!quiet)show('#endOverlay');
}
$('#startBtn').onclick=startRun;
$('#againBtn').onclick=startRun;
$('#endMenuBtn').onclick=menu;
$('#shopBtn').onclick=()=>{renderShop();show('#shopOverlay')};
$('#missionBtn').onclick=()=>{renderMissions();show('#missionOverlay')};
$('#characterBtn').onclick=()=>{renderChars();show('#charOverlay')};
$('#shopClose').onclick=()=>{show('#shopOverlay',false);updateSaveUI()};
$('#missionClose').onclick=()=>show('#missionOverlay',false);
$('#charClose').onclick=()=>{show('#charOverlay',false);updateSaveUI()};
$('#charFromShop').onclick=()=>{show('#shopOverlay',false);renderChars();show('#charOverlay')};
$('#pauseBtn').onclick=pause;
$('#resumeBtn').onclick=pause;
$('#pauseMenuBtn').onclick=()=>{show('#pauseOverlay',false);endRun(false,true);menu()};
$('#quitBtn').onclick=()=>{if(mode==='playing'||mode==='paused'||mode==='upgrade'){show('#upgradeOverlay',false);show('#pauseOverlay',false);endRun(false,true);menu()}};
$('#rerollBtn').onclick=reroll;

// ───────────────────────────── SPAWNING ─────────────────────────────
function spawnEnemy(x,y,type){
  const s=1+elapsed/150;
  const baseHp=type==='boss'?(360+elapsed*3.2):type==='tank'?24:type==='exploder'?9:type==='zigzag'?8:7;
  const scl=type==='boss'?1:s;
  const e={
    x,y,type,hp:baseHp*scl,max:baseHp*scl,r:type==='boss'?31:type==='tank'?17:type==='exploder'?11:type==='zigzag'?10:9,
    speed:(type==='boss'?34:type==='tank'?36:type==='zigzag'?88:type==='exploder'?74:54)*(type==='boss'?1:Math.min(1.22,1+elapsed/1500)),
    phase:RND()*7,hit:0,contact:0,attackTimer:2.2,strike:null
  };
  enemies.push(e);
  if(type==='boss'){boss=e;boss.hp=boss.max=boss.max*1.1;setBoss(true)}
  return e;
}
function spawnAtEdge(type){
  const hx=w/2+34,hy=h/2+34,side=Math.floor(RND()*4);
  let x,y;
  if(side===0){x=(RND()*2-1)*hx;y=-hy}
  else if(side===1){x=(RND()*2-1)*hx;y=hy}
  else if(side===2){x=-hx;y=(RND()*2-1)*hy}
  else{x=hx;y=(RND()*2-1)*hy}
  const r=RND();
  if(!type){
    const tankC=Math.min(.2,.035+elapsed/2600),expC=Math.min(.17,.05+elapsed/2400),zigC=.16;
    type=r<tankC?'tank':r<tankC+expC?'exploder':r<tankC+expC+zigC?'zigzag':'swarm';
  }
  return spawnEnemy(player.x+x,player.y+y,type);
}

// ───────────────────────────── COMBAT ─────────────────────────────
function addParticles(x,y,color,n=8,power=110){
  const max=340;if(particles.length>max)n=Math.min(n,4);
  for(let i=0;i<n;i++){const a=RND()*TAU,s=(.3+RND())*power;particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.22+RND()*.45,max:.67,color,size:1.2+RND()*2.6})}
}
function addEffect(o){if(effects.length>170)effects.shift();effects.push(o)}
function floating(x,y,text,color='#fff',size=12){if(numbers.length>48)numbers.shift();numbers.push({x,y,text,color,size,life:.72})}
function addShake(n){screenShake=Math.max(screenShake,Math.min(18,n))}

function dropGem(x,y,val=1){
  if(gems.length>=160){const g=gems[Math.floor(RND()*gems.length)];g.val=Math.min(6,g.val+val);return}
  gems.push({x,y,val,r:val>1?6:4,life:36});
}
function killEnemy(e){
  const i=enemies.indexOf(e);if(i<0)return;
  enemies.splice(i,1);
  if(e===boss){
    boss=null;setBoss(false);runCoins+=50;player.hp=Math.min(player.max,player.hp+15);
    for(let n=0;n<14;n++)dropGem(e.x+(RND()-.5)*90,e.y+(RND()-.5)*90,2);
    chests.push({x:e.x,y:e.y,glow:0});
    toast('TITAN DESTROYED','+50 credits · rare cache dropped');
    addShake(14);addEffect({kind:'ring',x:e.x,y:e.y,r:150,maxR:200,color:'#ff3dca',life:.36,maxLife:.36});
  }else if(chestCd<=0&&RND()<.11&&chests.length<7){chests.push({x:e.x,y:e.y,glow:0});chestCd=3}
  if(RND()<.86){dropGem(e.x,e.y,e.type==='tank'?2:1);if(e.type==='tank'&&RND()<.5)dropGem(e.x+RND()*10-5,e.y+RND()*10-5,1)}
  kills++;if(RND()<.22)runCoins++;setProgress('kills',1);
  addParticles(e.x,e.y,e.type==='exploder'?'#ff8b4e':e.type==='boss'?'#ff3dca':e.type==='tank'?'#ff9b4a':'#55eaff',e.type==='boss'?34:6,150);
  if(e.type==='exploder'){
    addEffect({kind:'ring',x:e.x,y:e.y,r:58,maxR:74,color:'#ff6a3d',life:.25,maxLife:.25});addShake(3);
    for(const t of [...enemies])if(Math.hypot(t.x-e.x,t.y-e.y)<62)damage(t,22);
  }
  if(kills%100===0&&mode==='playing')toast('SWARM BREAKER',`${kills} hostiles erased`);
}
function damage(e,amt,crit=false){
  if(!enemies.includes(e))return;
  e.hp-=amt;e.hit=.12;
  if(crit){floating(e.x,e.y-e.r-4,Math.round(amt)+'!', '#ffe56b',14);addShake(2.2);addParticles(e.x,e.y,'#ffe56b',4,90)}
  else if(RND()<.16)floating(e.x,e.y-e.r-2,Math.round(amt),'#c9f9ff',10);
  if(e.hp<=0)killEnemy(e);
}
function onScreen(e){const dx=e.x-player.x,dy=e.y-player.y;return Math.abs(dx)<=w/2+12&&Math.abs(dy)<=h/2+12}
function nearest(max){
  let best=null,bd=max;
  for(const e of enemies){if(!onScreen(e))continue;const d=Math.hypot(e.x-player.x,e.y-player.y);if(d<bd){best=e;bd=d}}
  return best;
}
function aimTargets(n,max){
  const arr=[];
  for(const e of enemies){if(!onScreen(e))continue;const d=Math.hypot(e.x-player.x,e.y-player.y);if(d<max)arr.push([d,e])}
  arr.sort((a,b)=>a[0]-b[0]);
  return arr.slice(0,n).map(o=>o[1]);
}
function shootLine(e,color,width=2){addEffect({kind:'line',x1:player.x,y1:player.y,x2:e.x,y2:e.y,color,life:.12,maxLife:.12,width})}

function attack(id,level,dt){
  if(id==='magnet')return;
  let cd=weaponCooldown[id]||0;cd-=dt;
  if(cd>0){weaponCooldown[id]=cd;return}
  const evolved=level>=5;
  const base=player.damage*(evolved?1.35:1);
  const fireRate=player.fireRate,range=player.range;

  if(id==='pistol'){
    const targets=evolved?aimTargets(2,370*range):[nearest(370*range)].filter(Boolean);
    if(!targets.length){weaponCooldown[id]=.08;return}
    weaponCooldown[id]=.46/fireRate;
    for(const t of targets){
      if(!enemies.includes(t))continue;
      shootLine(t,WEP.pistol.color,2.4);
      const crit=RND()<.1;damage(t,base*8.5*(crit?2:1),crit);addParticles(t.x,t.y,WEP.pistol.color,2,50);
    }
  }else if(id==='machine'){
    const targets=aimTargets(evolved?2:1,340*range);
    if(!targets.length){weaponCooldown[id]=.06;return}
    weaponCooldown[id]=.14/fireRate;
    for(const t of targets){
      if(!enemies.includes(t))continue;
      shootLine(t,WEP.machine.color,1.4);
      const crit=RND()<.08;damage(t,base*4.2*(crit?2:1),crit);addParticles(t.x,t.y,WEP.machine.color,1,40);
    }
  }else if(id==='blades'){
    weaponCooldown[id]=.09/fireRate;
    const count=2+level+(evolved?2:0),rad=(46+level*5)*range;
    for(let i=0;i<count;i++){
      const a=elapsed*3.1+i*TAU/count,x=player.x+Math.cos(a)*rad,y=player.y+Math.sin(a)*rad;
      addEffect({kind:'blade',x,y,color:WEP.blades.color,life:.09,maxLife:.09,a});
      for(const e of [...enemies]){
        if(enemies.length&&Math.hypot(e.x-x,e.y-y)<e.r+13){
          const crit=RND()<.06;damage(e,base*4.4*(crit?2:1),crit);
        }
      }
    }
  }else if(id==='missiles'){
    const targets=aimTargets(evolved?2:1,520*range);
    if(!targets.length){weaponCooldown[id]=.1;return}
    weaponCooldown[id]=1.9/fireRate;
    for(const t of targets){
      if(!enemies.includes(t))continue;
      addEffect({kind:'rocket',x1:player.x,y1:player.y,x2:t.x,y2:t.y,color:WEP.missiles.color,life:.22,maxLife:.22});
      pending.push({x:t.x,y:t.y,t:.22,r:96*range,dmg:base*15,color:WEP.missiles.color});
    }
  }else if(id==='lightning'){
    const first=nearest(350*range);
    if(!first){weaponCooldown[id]=.1;return}
    weaponCooldown[id]=1.25/fireRate;
    const chain=[first],seen=new Set([first]),maxN=evolved?8:3+level;
    while(chain.length<maxN){
      const prev=chain[chain.length-1];let next=null,bd=150*range;
      for(const e of enemies){if(seen.has(e))continue;const d=Math.hypot(e.x-prev.x,e.y-prev.y);if(d<bd){bd=d;next=e}}
      if(!next)break;chain.push(next);seen.add(next);
    }
    let px=player.x,py=player.y;
    for(const e of chain){
      addEffect({kind:'line',x1:px,y1:py,x2:e.x,y2:e.y,color:WEP.lightning.color,life:.18,maxLife:.18,width:3,jag:true});
      const crit=RND()<.1;damage(e,base*8*(crit?2:1),crit);px=e.x;py=e.y;
    }
  }else if(id==='fire'){
    weaponCooldown[id]=.12/fireRate;
    const count=evolved?2:1,radius=(78+level*6)*range;
    for(let k=0;k<count;k++){
      const ph=k*2.4,ox=player.x+Math.sin(elapsed*1.7+ph)*82,oy=player.y+Math.cos(elapsed*1.25+ph)*68;
      addEffect({kind:'fire',x:ox,y:oy,r:radius,color:WEP.fire.color,life:.13,maxLife:.13});
      for(const e of [...enemies])if(Math.hypot(e.x-ox,e.y-oy)<radius+e.r)damage(e,base*1.7);
    }
  }else if(id==='laser'){
    weaponCooldown[id]=2.25/fireRate;
    const beams=evolved?2:1,baseA=elapsed*.85;
    for(let k=0;k<beams;k++){
      const ang=baseA+k*Math.PI/2,ex=player.x+Math.cos(ang)*380*range,ey=player.y+Math.sin(ang)*380*range;
      addEffect({kind:'laser',x1:player.x,y1:player.y,x2:ex,y2:ey,color:WEP.laser.color,life:.26,maxLife:.26,width:6});
      const dx=ex-player.x,dy=ey-player.y,len2=dx*dx+dy*dy;
      for(const e of [...enemies]){
        const t=Math.max(0,Math.min(1,((e.x-player.x)*dx+(e.y-player.y)*dy)/len2));
        const px=player.x+t*dx,py=player.y+t*dy;
        if(Math.hypot(e.x-px,e.y-py)<e.r+15){const crit=RND()<.12;damage(e,base*19*(crit?2:1),crit)}
      }
    }
    addShake(4);
  }
}

// ───────────────────────────── UPGRADES ─────────────────────────────
function getChoices(){
  let pool=UPGRADES.filter(u=>u.type!=='weapon'||!weaponMap[u.id]||weaponMap[u.id]<5);
  if(pool.length<3)pool=UPGRADES.filter(u=>u.type==='stat');
  const out=[];
  while(out.length<3&&pool.length){out.push(pool.splice(Math.floor(RND()*pool.length),1)[0])}
  return out;
}
function renderChoices(choices){
  $('#upgradeChoices').innerHTML=choices.map((u,i)=>{
    const lv=weaponMap[u.id];
    const evo=u.type==='weapon'&&lv===4;
    const tag=u.type==='weapon'?(evo?' · MERGE→EVOLVE!':lv?' · LV '+lv:''):'';
    return `<button class="choice" data-choice="${i}" ${evo?'style="border-color:#ffe27a;box-shadow:0 0 18px #ffe27a22"':''}><span class="emoji" style="color:${u.type==='weapon'?WEP[u.id].color:'#a9caff'}">${u.icon}</span><strong>${u.title}${tag}</strong><span>${evo?'MERGE: Combine into an ascended form with a +35% power spike. ':''}${u.type==='weapon'?WEP[u.id].desc:u.desc}</span></button>`;
  }).join('');
  document.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>{
    applyUpgrade(choices[Number(b.dataset.choice)]);finishChoice();
  });
  $('#rerollCount').textContent=rerolls;
}
function applyUpgrade(u){
  if(u.type==='weapon'){
    if(weaponMap[u.id]){
      weaponMap[u.id]=Math.min(5,weaponMap[u.id]+1);
      if(weaponMap[u.id]===5&&!weaponMap[u.id+'_evo']){weaponMap[u.id+'_evo']=1;toast('WEAPON EVOLVED',WEP[u.id].name.toUpperCase()+' // MERGED & ASCENDED');addShake(8)}
    }else weaponMap[u.id]=1;
  }
  else if(u.id==='damage')player.damage*=1.22;
  else if(u.id==='speed')player.speed*=1.18;
  else if(u.id==='health'){player.max+=15;player.hp=Math.min(player.max,player.hp+45)}
  else if(u.id==='cooldown')player.fireRate*=1.16;
  else if(u.id==='area')player.range*=1.18;
  else if(u.id==='armor')player.armor=Math.min(.65,player.armor+.12);
  renderWeapons();updateHud();
}
function showUpgrade(){
  if(mode!=='playing')return;
  mode='upgrade';renderChoices(getChoices());show('#upgradeOverlay',true);
}
function reroll(){
  if(mode!=='upgrade'||rerolls<=0)return;
  rerolls--;renderChoices(getChoices());
}
function finishChoice(){
  if(mode!=='upgrade')return;
  show('#upgradeOverlay',false);mode='playing';last=performance.now();
  if(player.xp>=player.next)levelUp();
}
function levelUp(){
  if(mode!=='playing')return;
  player.xp-=player.next;player.level++;player.next=Math.floor(player.next*1.25+3);
  showUpgrade();
}
function forceLevel(){
  if(mode!=='playing')return;
  player.level++;player.next=Math.floor(player.next*1.2+3);
  showUpgrade();
}
function collect(g){
  player.xp+=g.val;setProgress('gems',g.val);addParticles(g.x,g.y,'#9b69ff',4,45);
  if(player.xp>=player.next)levelUp();
}
function chestLoot(c){
  const gold=8+Math.floor(RND()*15),roll=RND();runCoins+=gold;
  addParticles(c.x,c.y,'#ffe27a',26,190);
  addEffect({kind:'ring',x:c.x,y:c.y,r:60,maxR:120,color:'#ffe27a',life:.32,maxLife:.32});
  if(roll<.42){toast('TREASURE CACHE',`◆ ${gold} credits`)}
  else if(roll<.7){const heal=Math.min(player.max-player.hp,Math.ceil(player.max*.3));player.hp+=heal;addParticles(c.x,c.y,'#7dffb0',14,110);toast('TREASURE CACHE',`♥ +${heal} core integrity · ◆ ${gold}`)}
  else{const opts=getChoices(),u=opts[Math.floor(RND()*opts.length)];applyUpgrade(u);toast('TREASURE CACHE',`${u.title.toUpperCase()} · ◆ ${gold}`)}
}
function renderWeapons(){
  $('#weaponList').innerHTML=Object.entries(weaponMap).filter(([id])=>WEP[id]).sort((a,b)=>WEAPON_IDS.indexOf(a[0])-WEAPON_IDS.indexOf(b[0])).map(([id,lv])=>
    `<div class="weapon" style="${lv>=5?'border-color:'+WEP[id].color+'88':''}"><strong style="color:${WEP[id].color}">${WEP[id].icon} ${lv>=5?'★':'0'+lv}</strong><br>${WEP[id].short}</div>`
  ).join('');
}

// ───────────────────────────── DAMAGE TO PLAYER ─────────────────────────────
function hurt(n){
  if(mode!=='playing'||invuln>0)return;
  invuln=.38;
  player.hp-=n*(1-player.armor);
  addShake(5);addParticles(player.x,player.y,'#ff4a6e',8,90);
  $('#gameScreen').style.filter='brightness(1.45) saturate(1.3)';
  setTimeout(()=>{$('#gameScreen').style.filter=''},80);
  if(player.hp<=0){player.hp=0;endRun(false)}
}

// ───────────────────────────── UPDATE ─────────────────────────────
function update(dt){
  if(mode!=='playing')return;
  dt=Math.min(dt,.035);
  elapsed+=dt;invuln=Math.max(0,invuln-dt);screenShake=Math.max(0,screenShake-dt*22);chestCd=Math.max(0,chestCd-dt);
  if(elapsed>=MAX_TIME){endRun(true);return}
  hudTimer-=dt;if(hudTimer<=0){hudTimer=.08;updateHud()}

  // forced level every 15 seconds
  upgradeDue-=dt;
  if(upgradeDue<=0){upgradeDue+=15;forceLevel();if(mode!=='playing')return}

  // player movement
  let mx=joy.x,my=joy.y;
  if(!joy.active){mx=(keys['arrowright']||keys.d?1:0)-(keys['arrowleft']||keys.a?1:0);my=(keys['arrowdown']||keys.s?1:0)-(keys['arrowup']||keys.w?1:0)}
  const mag=Math.hypot(mx,my);if(mag>1){mx/=mag;my/=mag}
  player.x+=mx*player.speed*dt;player.y+=my*player.speed*dt;

  // spawning
  spawnClock-=dt;
  const target=Math.min(124,12+Math.floor(elapsed*.46));
  const interval=Math.max(.12,.5-elapsed*.0013);
  if(spawnClock<=0&&enemies.length<target+8){
    spawnClock=interval;
    const deficit=target-enemies.length;
    const regular=1+Math.floor(elapsed/55);
    const count=Math.min(18,deficit>0?Math.max(regular,Math.ceil(deficit*.3)):regular);
    for(let i=0;i<count&&enemies.length<target+8;i++)spawnAtEdge();
  }
  surgeClock-=dt;
  if(surgeClock<=0&&elapsed<285){
    surgeClock=30;
    const n=Math.min(16,Math.max(6,target+14-enemies.length));
    for(let i=0;i<n&&enemies.length<128;i++)spawnAtEdge();
    toast('SWARM SURGE','A fresh wave enters the void');addShake(4);
  }

  // boss every 60 seconds
  bossClock-=dt;
  if(bossClock<=0&&!boss){
    bossClock=60;
    const b=spawnAtEdge('boss');
    b.speed=36;b.attackTimer=2.2;
    toast('VOID TITAN INBOUND','Watch the red warning zones');addShake(8);
  }
  if(boss&&enemies.includes(boss)){
    $('#bossFill').style.width=Math.max(0,boss.hp/boss.max*100)+'%';
    if(boss.strike){
      boss.strike.t-=dt;
      if(boss.strike.t<=0){
        const s=boss.strike;boss.strike=null;
        addEffect({kind:'ring',x:s.x,y:s.y,r:s.r,maxR:s.r+26,color:'#ff315b',life:.32,maxLife:.32});
        addParticles(s.x,s.y,'#ff315b',24,190);addShake(10);
        if(Math.hypot(player.x-s.x,player.y-s.y)<s.r+4){hurt(18);if(mode!=='playing')return}
      }
    }
    boss.attackTimer-=dt;
    if(boss.attackTimer<=0&&!boss.strike){
      boss.attackTimer=4.2;
      boss.strike={x:player.x,y:player.y,r:84,t:1.2,max:1.2};
      addEffect({kind:'warning',x:boss.strike.x,y:boss.strike.y,r:84,life:1.2,maxLife:1.2});
    }
  }

  // enemies
  for(const e of [...enemies]){
    if(!enemies.includes(e))continue;
    const dx=player.x-e.x,dy=player.y-e.y,d=Math.hypot(dx,dy)||1;
    let vx=dx/d,vy=dy/d;
    if(e.type==='zigzag'){const z=Math.sin(elapsed*7+e.phase)*.85;const tx=-vy,ty=vx;vx+=tx*z;vy+=ty*z}
    if(e.type==='boss'){vx*=.7;vy*=.7}
    e.x+=vx*e.speed*dt;e.y+=vy*e.speed*dt;
    if(e.hit>0)e.hit=Math.max(0,e.hit-dt);
    if(e.contact>0)e.contact-=dt;
    if(d<e.r+13&&e.contact<=0){
      e.contact=.75;
      hurt(e.type==='boss'?8:e.type==='tank'?6:e.type==='exploder'?4:3);
      if(mode!=='playing')return;
    }
  }

  // weapons
  for(const [id,lv] of Object.entries(weaponMap)){
    if(!WEP[id])continue;
    attack(id,lv,dt);
    if(mode!=='playing')return;
  }

  // delayed explosions
  for(let i=pending.length-1;i>=0;i--){
    const b=pending[i];b.t-=dt;
    if(b.t<=0){
      pending.splice(i,1);
      addEffect({kind:'ring',x:b.x,y:b.y,r:b.r,maxR:b.r+22,color:b.color,life:.28,maxLife:.28});
      addParticles(b.x,b.y,b.color,16,190);addShake(5);
      for(const e of [...enemies])if(Math.hypot(e.x-b.x,e.y-b.y)<b.r+e.r){
        const crit=RND()<.1;damage(e,b.dmg*(crit?2:1),crit);
      }
      if(mode!=='playing')return;
    }
  }

  // gems
  const magnet=180*player.range*(1+(weaponMap.magnet||0)*.35)*(1+(save.shop.magnet||0)*.18)*(save.character==='echo'?1.35:1);
  for(let i=gems.length-1;i>=0;i--){
    const g=gems[i],d=Math.hypot(g.x-player.x,g.y-player.y);
    if(d<magnet){const pull=Math.min(1,dt*(4.5+8*Math.max(0,1-d/magnet)));g.x+=(player.x-g.x)*pull;g.y+=(player.y-g.y)*pull}
    if(d<22){collect(g);gems.splice(i,1);if(mode!=='playing')return}
    else if((g.life-=dt)<=0)gems.splice(i,1);
  }

  // chests
  for(let i=chests.length-1;i>=0;i--){
    const c=chests[i];c.glow+=dt;
    if(Math.hypot(c.x-player.x,c.y-player.y)<44){chestLoot(c);chests.splice(i,1);if(mode!=='playing')return}
  }

  // particles + numbers
  for(let i=particles.length-1;i>=0;i--){
    const p=particles[i];p.life-=dt;
    if(p.life<=0){particles.splice(i,1);continue}
    p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=.94;p.vy*=.94;
  }
  for(let i=numbers.length-1;i>=0;i--){numbers[i].life-=dt;if(numbers[i].life<=0)numbers.splice(i,1)}
  for(let i=effects.length-1;i>=0;i--){effects[i].life-=dt;if(effects[i].life<=0)effects.splice(i,1)}
}

// ───────────────────────────── HUD ─────────────────────────────
function fmtTime(t){return `${String(Math.floor(t/60)).padStart(2,'0')}:${String(Math.floor(t%60)).padStart(2,'0')}`}
function updateHud(){
  $('#hpFill').style.width=Math.max(0,Math.min(100,player.hp/player.max*100))+'%';
  $('#hpText').textContent=`${Math.ceil(player.hp)} / ${player.max}`;
  $('#timer').innerHTML=`${fmtTime(elapsed)} <small>/ 05:00</small>`;
  $('#levelText').textContent=`LVL ${player.level} · ${kills} KILLS`;
  $('#xpFill').style.width=Math.min(100,Math.max(0,player.xp/player.next*100))+'%';
  $('#coinHud').textContent=save.coins+runCoins;
}

// ───────────────────────────── RENDER SPRITES ─────────────────────────────
const ENEMY_COLORS={boss:'#ff3dca',tank:'#ff9b4a',exploder:'#ff5a5a',zigzag:'#b68bff',swarm:'#55eaff'};
const SPR=buildSprites();
function buildSprites(){
  const out={};
  for(const type of Object.keys(ENEMY_COLORS)){
    const r=type==='boss'?31:type==='tank'?17:type==='exploder'?11:type==='zigzag'?10:9;
    const pad=24,size=Math.ceil((r+pad)*2);
    const c=document.createElement('canvas');c.width=size*2;c.height=size*2;
    const g=c.getContext('2d');g.scale(2,2);
    const cx=size/2,cy=size/2,col=ENEMY_COLORS[type];
    // glow halo
    const grd=g.createRadialGradient(cx,cy,r*.2,cx,cy,r+pad*.72);
    grd.addColorStop(0,col+'cc');grd.addColorStop(.34,col+'55');grd.addColorStop(1,col+'00');
    g.fillStyle=grd;g.fillRect(0,0,size,size);
    // body
    g.fillStyle=col;g.strokeStyle='#e8fdff';g.lineWidth=type==='boss'?2.6:1.3;g.lineJoin='round';
    g.beginPath();
    if(type==='boss'){
      g.moveTo(cx,cy-r);g.lineTo(cx+r*.82,cy-r*.36);g.lineTo(cx+r,cy+r*.42);g.lineTo(cx,cy+r);g.lineTo(cx-r,cy+r*.42);g.lineTo(cx-r*.82,cy-r*.36);g.closePath();
    }else if(type==='tank'){g.rect(cx-r,cy-r,r*2,r*2)}
    else if(type==='zigzag'){g.moveTo(cx,cy-r);g.lineTo(cx+r,cy);g.lineTo(cx,cy+r);g.lineTo(cx-r,cy);g.closePath()}
    else if(type==='exploder'){
      for(let i=0;i<8;i++){const a=i*TAU/8,rr=i%2?r*.68:r;g.lineTo(cx+Math.cos(a)*rr,cy+Math.sin(a)*rr)}g.closePath();
    }else{g.arc(cx,cy,r,0,TAU)}
    g.fill();g.stroke();
    // inner accents
    g.strokeStyle='rgba(5,12,24,.55)';g.lineWidth=type==='boss'?2:1.5;
    g.beginPath();g.arc(cx,cy,r*.55,0,TAU);g.stroke();
    g.fillStyle='#06101c';g.beginPath();g.arc(cx,cy,type==='boss'?5.5:2.8,0,TAU);g.fill();
    out[type]={canvas:c,size};
  }
  return out;
}

// ───────────────────────────── RENDER ─────────────────────────────
function draw(){
  const camX=player.x,camY=player.y;
  ctx.save();
  if(screenShake>.2)ctx.translate((RND()-.5)*screenShake*1.6,(RND()-.5)*screenShake*1.6);
  // background
  ctx.fillStyle='#050812';ctx.fillRect(-30,-30,w+60,h+60);
  ctx.save();ctx.translate(w/2,h/2);ctx.fillStyle=glowGrad;ctx.fillRect(-w,-h,w*2,h*2);ctx.restore();
  // neon grid
  const grid=56,ox=((w/2-camX)%grid+grid)%grid,oy=((h/2-camY)%grid+grid)%grid;
  ctx.strokeStyle='#162740';ctx.lineWidth=1;ctx.beginPath();
  for(let x=ox;x<w;x+=grid){ctx.moveTo(x,0);ctx.lineTo(x,h)}
  for(let y=oy;y<h;y+=grid){ctx.moveTo(0,y);ctx.lineTo(w,y)}
  ctx.stroke();
  ctx.fillStyle='#2b4668';
  for(let x=ox;x<w;x+=grid)for(let y=oy;y<h;y+=grid)ctx.fillRect(x-1,y-1,2,2);
  // drifting stars
  for(let i=0;i<42;i++){
    const x=((i*197+Math.sin(i*18+elapsed*.16)*26)%w+w)%w,y=((i*113+Math.cos(i*13+elapsed*.11)*34)%h+h)%h;
    ctx.globalAlpha=.16+(i%5)*.055;ctx.fillStyle=i%3?'#7ecaff':'#ff7bde';ctx.fillRect(x,y,1.6,1.6);
  }
  ctx.globalAlpha=1;
  const sx=x=>x-camX+w/2,sy=y=>y-camY+h/2;

  // chests
  for(const c of chests){
    if(Math.abs(c.x-camX)>w/2+34||Math.abs(c.y-camY)>h/2+34)continue;
    const x=sx(c.x),y=sy(c.y),bob=Math.sin(c.glow*4)*3;
    ctx.save();ctx.translate(x,y+bob);
    ctx.globalCompositeOperation='lighter';ctx.fillStyle='rgba(255,220,90,.2)';ctx.beginPath();ctx.arc(0,0,24+Math.sin(c.glow*6)*4,0,TAU);ctx.fill();
    ctx.globalCompositeOperation='source-over';
    ctx.fillStyle='#ffd95a';ctx.strokeStyle='#fff6c2';ctx.lineWidth=1.4;ctx.beginPath();ctx.rect(-10,-8,20,16);ctx.fill();ctx.stroke();
    ctx.fillStyle='#7a4a08';ctx.fillRect(-10,-2,20,3);ctx.fillStyle='#fff7cf';ctx.fillRect(-2.5,-4,5,7);
    ctx.restore();
  }
  // gems
  for(const g of gems){
    if(Math.abs(g.x-camX)>w/2+24||Math.abs(g.y-camY)>h/2+24)continue;
    const x=sx(g.x),y=sy(g.y),pulse=1+Math.sin(elapsed*7+g.x*.1)*.14;
    ctx.save();ctx.translate(x,y);ctx.globalCompositeOperation='lighter';
    ctx.fillStyle=g.val>1?'rgba(255,201,92,.25)':'rgba(170,104,255,.24)';ctx.beginPath();ctx.arc(0,0,(g.r+6)*pulse,0,TAU);ctx.fill();
    ctx.globalCompositeOperation='source-over';ctx.rotate(Math.PI/4);
    ctx.fillStyle=g.val>1?'#ffc95c':'#b476ff';ctx.fillRect(-g.r/2,-g.r/2,g.r,g.r);
    ctx.fillStyle='#f3e8ff';ctx.fillRect(-g.r/2,-g.r/2,g.r*.36,g.r*.36);
    ctx.restore();
  }

  // effects behind enemies
  drawEffects(sx,sy,false);

  // enemies
  for(const e of enemies){
    const x=sx(e.x),y=sy(e.y),sp=SPR[e.type];
    if(x<-60||x>w+60||y<-60||y>h+60)continue;
    ctx.drawImage(sp.canvas,x-sp.size/2,y-sp.size/2,sp.size,sp.size);
    if(e.hit>0){
      ctx.save();ctx.globalAlpha=Math.min(.75,e.hit*7);ctx.fillStyle='#fff';
      ctx.beginPath();ctx.arc(x,y,e.r*.82,0,TAU);ctx.fill();ctx.restore();
    }
    if(e.type==='boss'){
      const bw=64;ctx.fillStyle='#1a0c1a';ctx.fillRect(x-bw/2,y-e.r-14,bw,4);
      ctx.fillStyle=ENEMY_COLORS.boss;ctx.fillRect(x-bw/2,y-e.r-14,bw*Math.max(0,e.hp/e.max),4);
    }
  }

  // player core
  const plx=w/2,ply=h/2,blink=invuln>0&&Math.floor(invuln*30)%2===0;
  if(!blink||mode!=='playing'){
    ctx.save();ctx.translate(plx,ply);
    ctx.globalCompositeOperation='lighter';
    const pulse=22+Math.sin(elapsed*5)*2;
    const pg=ctx.createRadialGradient(0,0,2,0,0,pulse*2.4);
    pg.addColorStop(0,'rgba(90,245,255,.42)');pg.addColorStop(1,'rgba(90,245,255,0)');
    ctx.fillStyle=pg;ctx.beginPath();ctx.arc(0,0,pulse*2.4,0,TAU);ctx.fill();
    ctx.strokeStyle='rgba(76,244,255,.85)';ctx.lineWidth=2;ctx.setLineDash([7,5]);ctx.lineDashOffset=-elapsed*26;
    ctx.beginPath();ctx.arc(0,0,pulse,0,TAU);ctx.stroke();ctx.setLineDash([]);
    ctx.globalCompositeOperation='source-over';
    ctx.rotate(Math.sin(elapsed*2.2)*.06);
    ctx.fillStyle='#e6ffff';ctx.strokeStyle='#4cf4ff';ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(0,-15);ctx.lineTo(11,10);ctx.lineTo(0,6);ctx.lineTo(-11,10);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.fillStyle='#ff3dca';ctx.beginPath();ctx.arc(0,1,3,0,TAU);ctx.fill();
    ctx.restore();
  }

  // effects in front (lasers, lines)
  drawEffects(sx,sy,true);

  // particles (additive)
  ctx.save();ctx.globalCompositeOperation='lighter';
  for(const p of particles){
    ctx.globalAlpha=Math.max(0,p.life/p.max);ctx.fillStyle=p.color;
    const s=p.size*1.7;ctx.fillRect(sx(p.x)-s/2,sy(p.y)-s/2,s,s);
  }
  ctx.restore();

  // floating damage numbers
  ctx.textAlign='center';ctx.textBaseline='middle';
  for(const n of numbers){
    const t=1-n.life/.72;ctx.globalAlpha=Math.min(1,n.life*3.2);
    ctx.font=`900 ${n.size+(n.size>12?Math.sin(t*9)*1.5:0)}px system-ui,sans-serif`;
    ctx.lineWidth=3;ctx.strokeStyle='rgba(4,8,16,.85)';
    const x=sx(n.x),y=sy(n.y)-30*t-8;
    ctx.strokeText(n.text,x,y);ctx.fillStyle=n.color;ctx.fillText(n.text,x,y);
  }
  ctx.globalAlpha=1;
  ctx.restore();
}

function drawEffects(sx,sy,front){
  for(const e of effects){
    const isFront=e.kind==='line'||e.kind==='laser'||e.kind==='rocket';
    if(isFront!==front)continue;
    const t=Math.max(0,e.life/(e.maxLife||e.life));
    ctx.save();
    if(e.kind==='line'){
      const x1=sx(e.x1),y1=sy(e.y1),x2=sx(e.x2),y2=sy(e.y2),wdt=e.width||2;
      ctx.globalCompositeOperation='lighter';ctx.lineCap='round';ctx.strokeStyle=e.color;
      ctx.beginPath();ctx.moveTo(x1,y1);
      if(e.jag){
        const seg=4;
        for(let i=1;i<=seg;i++){const p=i/seg,off=i===seg?0:Math.sin(elapsed*45+i*2.7+e.x2)*9;ctx.lineTo(x1+(x2-x1)*p+(y2-y1)*off*.03,y1+(y2-y1)*p-(x2-x1)*off*.03)}
      }else ctx.lineTo(x2,y2);
      ctx.globalAlpha=t*.22;ctx.lineWidth=wdt*3.4;ctx.stroke();
      ctx.globalAlpha=Math.min(1,t*1.6);ctx.lineWidth=wdt;ctx.stroke();
      ctx.strokeStyle='#fff';ctx.lineWidth=Math.max(1,wdt*.42);ctx.stroke();
    }else if(e.kind==='laser'){
      const x1=sx(e.x1),y1=sy(e.y1),x2=sx(e.x2),y2=sy(e.y2),wdt=(e.width||6)*(.4+t*.8);
      ctx.globalCompositeOperation='lighter';ctx.lineCap='round';ctx.strokeStyle=e.color;
      ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);
      ctx.globalAlpha=t*.25;ctx.lineWidth=wdt*3.4;ctx.stroke();
      ctx.globalAlpha=t*.85;ctx.lineWidth=wdt;ctx.stroke();
      ctx.strokeStyle='#fff';ctx.lineWidth=Math.max(1,wdt*.36);ctx.stroke();
    }else if(e.kind==='rocket'){
      const p=1-t,x1=sx(e.x1),y1=sy(e.y1),x2=sx(e.x2),y2=sy(e.y2),rx=x1+(x2-x1)*p,ry=y1+(y2-y1)*p;
      ctx.globalCompositeOperation='lighter';ctx.globalAlpha=.7;
      ctx.strokeStyle=e.color;ctx.lineWidth=2;ctx.setLineDash([5,7]);
      ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(rx,ry);ctx.stroke();ctx.setLineDash([]);
      ctx.globalAlpha=.25;ctx.fillStyle=e.color;ctx.beginPath();ctx.arc(rx,ry,11,0,TAU);ctx.fill();
      ctx.globalAlpha=1;ctx.fillStyle=e.color;ctx.beginPath();ctx.arc(rx,ry,4.2,0,TAU);ctx.fill();
      ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(rx,ry,1.9,0,TAU);ctx.fill();
    }else if(e.kind==='blade'){
      const x=sx(e.x),y=sy(e.y);ctx.translate(x,y);ctx.rotate(elapsed*9+e.a);
      ctx.globalCompositeOperation='lighter';ctx.globalAlpha=Math.min(1,t+.35);
      ctx.strokeStyle=e.color;ctx.lineWidth=3.2;ctx.lineCap='round';
      ctx.beginPath();ctx.arc(0,0,10,.2,2.4);ctx.stroke();
      ctx.beginPath();ctx.arc(0,0,10,3.34,5.54);ctx.stroke();
      ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(0,0,2.2,0,TAU);ctx.fill();
    }else if(e.kind==='fire'){
      const x=sx(e.x),y=sy(e.y),r=e.r*(1+Math.sin(elapsed*10+e.x)*.03);
      ctx.globalCompositeOperation='lighter';ctx.globalAlpha=t*(.34+Math.sin(elapsed*13)*.04);
      ctx.save();ctx.translate(x,y);ctx.scale(r,r);ctx.fillStyle=fireGrad;
      ctx.beginPath();ctx.arc(0,0,1,0,TAU);ctx.fill();ctx.restore();
      ctx.globalAlpha=t*.55;ctx.strokeStyle=e.color;ctx.lineWidth=1.5;ctx.setLineDash([6,9]);ctx.lineDashOffset=elapsed*40;
      ctx.beginPath();ctx.arc(x,y,r*.86,0,TAU);ctx.stroke();
    }else if(e.kind==='ring'){
      const x=sx(e.x),y=sy(e.y),rr=Math.max(1,e.r+(e.maxR-e.r)*(1-t));
      ctx.globalCompositeOperation='lighter';ctx.strokeStyle=e.color;
      ctx.globalAlpha=t*.28;ctx.lineWidth=7+t*7;ctx.beginPath();ctx.arc(x,y,rr,0,TAU);ctx.stroke();
      ctx.globalAlpha=t;ctx.lineWidth=2+t*2.5;ctx.beginPath();ctx.arc(x,y,rr,0,TAU);ctx.stroke();
    }else if(e.kind==='warning'){
      const x=sx(e.x),y=sy(e.y),prog=1-t,r=e.r;
      ctx.globalCompositeOperation='lighter';
      ctx.globalAlpha=.12+.14*(1+Math.sin(elapsed*22))/2;ctx.fillStyle='#ff274f';ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
      ctx.globalAlpha=.22+.1*Math.sin(elapsed*26);ctx.beginPath();ctx.arc(x,y,r*Math.max(.05,prog),0,TAU);ctx.fill();
      ctx.globalAlpha=.95;ctx.strokeStyle='#ff3b5f';ctx.lineWidth=2.4;ctx.setLineDash([10,7]);ctx.lineDashOffset=-elapsed*30;
      ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.stroke();ctx.setLineDash([]);
      ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x-r*.3,y);ctx.lineTo(x+r*.3,y);ctx.moveTo(x,y-r*.3);ctx.lineTo(x,y+r*.3);ctx.stroke();
    }
    ctx.restore();
  }
}

// ───────────────────────────── LOOP ─────────────────────────────
function loop(now){
  raf=requestAnimationFrame(loop);
  const dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;
  if(mode==='playing')update(dt);
  if(mode!=='menu')draw();
}

// ───────────────────────────── INPUT ─────────────────────────────
const joyEl=$('#joystick'),knob=$('#joyknob'),joyZone=$('#joyzone');
function moveJoy(e){
  let dx=e.clientX-joy.cx,dy=e.clientY-joy.cy;const d=Math.hypot(dx,dy),max=39;
  if(d>max){dx=dx/d*max;dy=dy/d*max}
  joy.x=dx/max;joy.y=dy/max;knob.style.transform=`translate(${dx}px,${dy}px)`;
}
function endJoy(e){
  if(!joy.active||(e&&e.pointerId!==joy.id))return;
  joy.active=false;joy.x=0;joy.y=0;joy.id=null;knob.style.transform='';
  joyEl.style.left='';joyEl.style.top='';joyEl.style.bottom='';
}
function beginJoy(e,floating){
  e.preventDefault();
  if(floating){
    const pad=64,jx=Math.max(pad,Math.min(w-pad,e.clientX)),jy=Math.max(pad,Math.min(h-pad,e.clientY));
    joyEl.style.left=(jx-58)+'px';joyEl.style.top=(jy-58)+'px';joyEl.style.bottom='auto';
    joy.cx=jx;joy.cy=jy;
  }else{
    const r=joyEl.getBoundingClientRect();joy.cx=r.left+r.width/2;joy.cy=r.top+r.height/2;
  }
  joy.active=true;joy.id=e.pointerId;
  try{(floating?joyZone:joyEl).setPointerCapture(e.pointerId)}catch(err){}
  moveJoy(e);
}
joyZone.addEventListener('pointerdown',e=>beginJoy(e,true));
joyEl.addEventListener('pointerdown',e=>{e.stopPropagation();beginJoy(e,false)});
addEventListener('pointermove',e=>{if(joy.active&&e.pointerId===joy.id)moveJoy(e)});
addEventListener('pointerup',endJoy);addEventListener('pointercancel',endJoy);
addEventListener('keydown',e=>{
  const k=e.key.toLowerCase();keys[k]=true;
  if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k))e.preventDefault();
  if(k==='escape'&&(mode==='playing'||mode==='paused'))pause();
  if(mode==='upgrade'&&(k==='1'||k==='2'||k==='3')){const b=document.querySelector(`[data-choice="${Number(k)-1}"]`);if(b)b.click()}
});
addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false});
addEventListener('blur',()=>{for(const k in keys)keys[k]=false;endJoy()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='playing')pause()});
addEventListener('pagehide',persist);

// boot
window.__ncs=()=>({mode,elapsed,enemies:enemies.length,kills,level:player.level,hp:player.hp,coins:runCoins,weapons:{...weaponMap},boss:!!boss,warning:!!(boss&&boss.strike),pending:pending.length});
window.__ncsWarp=(t,map,o={})=>{if(mode!=='playing')return;elapsed=t;bossClock=o.boss??20;surgeClock=5;spawnClock=0;Object.assign(weaponMap,map);player.damage=o.dmg??2.2;player.fireRate=o.rate??1.5;player.range=o.range??1.25;player.max=o.hp??300;player.hp=player.max;player.level=20;player.xp=0;player.next=40;upgradeDue=999;renderWeapons()};
updateSaveUI();raf=requestAnimationFrame(loop);
})();
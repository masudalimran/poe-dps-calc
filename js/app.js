(function(){
const TYPES=['physical','fire','cold','lightning','chaos'];
const NAMES={physical:'Physical',fire:'Fire',cold:'Cold',lightning:'Lightning',chaos:'Chaos'};
const DOT={physical:'phys',fire:'fire',cold:'cold',lightning:'lightning',chaos:'chaos'};
const ELEM=['fire','cold','lightning'];
const $=id=>document.getElementById(id);
const ASSEMBLE_ENABLED=false;
const STORAGE_KEY='poe-dps-calc-state-v1';
let snackbarTimer,storageUnavailable=false;
function notify(kind,message){
  const snackbar=$('snackbar'),tone=kind==='warn'?'error':kind==='ok'?'success':kind;
  clearTimeout(snackbarTimer);
  $('snackbarMessage').textContent=message;
  snackbar.className='snackbar '+tone;
  snackbar.setAttribute('role',tone==='error'?'alert':'status');
  snackbar.setAttribute('aria-live',tone==='error'?'assertive':'polite');
  snackbar.hidden=false;
  snackbarTimer=setTimeout(()=>{snackbar.hidden=true},4500);
}
const fmt=(n,d=0)=>(isFinite(n)?n:0).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const cv=t=>`var(--${DOT[t]})`;
const ICONS={
  physical:'<path d="M19 5 9 15"/><path d="M19 5h-4M19 5v4"/><path d="M6.5 12.5l5 5"/><path d="M9 15l-4 4"/>',
  fire:'<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.2 2-4.2.2 1.2.8 2 1.6 2.4C10.4 8.5 11 5.5 12 3z"/>',
  cold:'<path d="M12 3v18"/><path d="M4.2 7.5l15.6 9"/><path d="M4.2 16.5l15.6-9"/><path d="M9.5 4.5 12 7l2.5-2.5"/><path d="M9.5 19.5 12 17l2.5 2.5"/>',
  lightning:'<path d="M13 2 5 13.5h6L10 22l9-12h-6z"/>',
  chaos:'<path d="M12 12a1.5 1.5 0 0 1 3 0a3 3 0 0 1-6 0a4.5 4.5 0 0 1 9 0a6 6 0 0 1-12 0"/>'
};
const icon=(t,size=20)=>`<svg class="ico" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[t]}</svg>`;
const reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- forms ---------- */
// prefix '' is the weapon form, 'i-' is the other item form
function rangeRows(prefix){
  return TYPES.map(t=>`
  <div class="dmgwrap" id="w-${prefix}${t}">
    <div class="dmg" style="--c:${cv(t)}">
      <span class="nm">${icon(t,20)}${NAMES[t]}</span>
      <input id="${prefix}${t}-min" type="number" step="any" min="0" inputmode="decimal" aria-label="${NAMES[t]} minimum">
      <span class="to">to</span>
      <input id="${prefix}${t}-max" type="number" step="any" min="0" inputmode="decimal" aria-label="${NAMES[t]} maximum">
      <span class="avgb" id="avg-${prefix}${t}"></span>
    </div>
    <div class="err" id="err-${prefix}${t}"></div>
  </div>`).join('');
}
$('rangesW').innerHTML=rangeRows('');
$('rangesI').innerHTML=rangeRows('i-');
const idsW=[...TYPES.flatMap(t=>[t+'-min',t+'-max']),'aps','crit','critMulti'];
const idsI=TYPES.flatMap(t=>['i-'+t+'-min','i-'+t+'-max']);
const val=id=>$(id).value.trim();
const num=id=>val(id)===''?0:Number(val(id));
const isEmpty=ids=>ids.every(id=>val(id)===''&&!($(id).validity&&$(id).validity.badInput));

function setRanges(prefix,v){TYPES.forEach(t=>{$(prefix+t+'-min').value=v[t][0]||'';$(prefix+t+'-max').value=v[t][1]||''})}
function readRanges(prefix){const v={};TYPES.forEach(t=>v[t]=[num(prefix+t+'-min'),num(prefix+t+'-max')]);return v}
const randInt=(min,max)=>Math.floor(Math.random()*(max-min+1))+min;
const randomFrom=items=>items[randInt(0,items.length-1)];
function randomRareName(){
  const first=['Ashen','Dusk','Frost','Gale','Silent','Storm'];
  const second=['Bite','Crest','Echo','Pact','Rift','Whorl'];
  return randomFrom(first)+' '+randomFrom(second);
}
function randomAddedDamage(type,minLimit,maxBonus){
  const min=randInt(1,minLimit);
  return `Adds ${min} to ${min+randInt(2,maxBonus)} ${NAMES[type]} Damage to Attacks`;
}
function randomWeaponSample(){
  const physicalMin=randInt(70,140),physicalMax=physicalMin+randInt(60,140);
  const crit=(randInt(50,95)/10).toFixed(1),aps=(randInt(110,190)/100).toFixed(2);
  const prefixes=ELEM.map(t=>randomAddedDamage(t,20,90));
  const suffixes=[`+${randInt(10,30)} to Strength`,`+${randInt(12,30)}% to Fire Resistance`,`+${randInt(12,30)}% to Cold Resistance`];
  const raw=`Item Class: Bows
Rarity: Rare
${randomRareName()}
${randomFrom(['Short Bow','Thicket Bow','Long Bow'])}
--------
Physical Damage: ${physicalMin}-${physicalMax}
Critical Strike Chance: ${crit}%
Attacks per Second: ${aps}
--------
${prefixes.join('\n')}
--------
${suffixes.join('\n')}`;
  const info=makeTip(parseChunk(raw));
  info.sampleGroups={1:'Prefixes',2:'Suffixes'};
  info.used=Object.fromEntries(prefixes.map(line=>[line,{type:line.match(/ (Physical|Fire|Cold|Lightning|Chaos) Damage /i)[1].toLowerCase()}]));
  return info;
}
function randomItemSample(){
  const prefixes=[
    randomAddedDamage('physical',5,18),
    randomAddedDamage(randomFrom(ELEM),12,36),
    `+${randInt(30,85)} to maximum Life`
  ];
  const suffixes=[
    `+${randInt(12,28)}% to Fire Resistance`,
    `+${randInt(12,28)}% to Cold Resistance`,
    `+${randInt(8,20)}% to all Elemental Resistances`
  ];
  const raw=`Item Class: Rings
Rarity: Rare
${randomRareName()}
${randomFrom(['Iron Ring','Sapphire Ring','Topaz Ring','Two-Stone Ring'])}
--------
${prefixes.join('\n')}
--------
${suffixes.join('\n')}`;
  const info=makeTip(parseChunk(raw));
  info.sampleGroups={0:'Prefixes',1:'Suffixes'};
  return info;
}
// [hard limit, warning threshold]
const LIM={W:{dmg:[10000,3000],aps:[10,4]},I:{dmg:[3000,600]},crit:[100,15],cm:[2000,700]};
const badIn=id=>!!($(id).validity&&$(id).validity.badInput);
function fieldMsg(id,err,warn){
  const e=$('err-'+id),i=$(id);
  e.textContent=err||warn||'';e.classList.toggle('warn',!err&&!!warn);
  i.classList.toggle('bad',!!err);i.classList.toggle('caution',!err&&!!warn);
}
function checkRanges(prefix,v){
  const lim=prefix?LIM.I.dmg:LIM.W.dmg,who=prefix?'item':'weapon';
  const errs={},warns={};
  TYPES.forEach(t=>{
    const [a,b]=v[t];
    if(badIn(prefix+t+'-min')||badIn(prefix+t+'-max')||!isFinite(a)||!isFinite(b))errs[t]='Numbers only.';
    else if(a<0||b<0)errs[t]='No negatives.';
    else if(a>b)errs[t]='Min exceeds max.';
    else if(b>lim[0])errs[t]='Max '+fmt(lim[0])+'.';
    else if(b>lim[1])warns[t]='High for '+who+'.';
  });
  TYPES.forEach(t=>{
    const m=errs[t]||'',w=warns[t]||'',[a,b]=v[t];
    const e=$('err-'+prefix+t);e.textContent=m||w;e.classList.toggle('warn',!m&&!!w);
    $('w-'+prefix+t).classList.toggle('bad',!!m);
    $('w-'+prefix+t).classList.toggle('caution',!m&&!!w);
    [prefix+t+'-min',prefix+t+'-max'].forEach(id=>{$(id).classList.toggle('bad',!!m);$(id).classList.toggle('caution',!m&&!!w)});
    $('avg-'+prefix+t).textContent=(!m&&(a||b))?'avg '+fmt((a+b)/2,1):'';
  });
  return {errs,warns:Object.keys(warns).length};
}
function clearErrors(prefix){TYPES.forEach(t=>{
  const e=$('err-'+prefix+t);e.textContent='';e.classList.remove('warn');
  $('w-'+prefix+t).classList.remove('bad','caution');$('avg-'+prefix+t).textContent='';
  [prefix+t+'-min',prefix+t+'-max'].forEach(id=>$(id).classList.remove('bad','caution'));
})}

/* ---------- result building blocks ---------- */
const pct=(x,t)=>t>0?x/t*100:0;
const sumOf=(o,ks)=>ks.reduce((a,t)=>a+o[t],0);
function dominant(vals){return TYPES.reduce((b,t)=>vals[t]>vals[b]?t:b,TYPES[0])}
function stackBar(vals){
  return `<div class="stack" aria-hidden="true">${TYPES.filter(t=>vals[t]>0).map(t=>`<span style="flex-grow:${vals[t]};background:${cv(t)}"></span>`).join('')}</div>`;
}
function donut(vals,total){
  const R=42,C=2*Math.PI*R,act=TYPES.filter(t=>vals[t]>0);
  let off=0;
  const parts=act.map(t=>{
    const len=vals[t]/total*C,gap=act.length>1?Math.min(1.6,len*0.25):0;
    const el=`<circle cx="62" cy="62" r="${R}" fill="none" style="stroke:${cv(t)}" stroke-width="20" stroke-dasharray="${(len-gap).toFixed(3)} ${(C-len+gap).toFixed(3)}" stroke-dashoffset="${(-off).toFixed(3)}"/>`;
    off+=len;return el;
  });
  const d=dominant(vals);
  const label='Damage split: '+act.map(t=>NAMES[t]+' '+fmt(pct(vals[t],total),1)+'%').join(', ');
  return `<div class="donutw"><svg viewBox="0 0 124 124" width="124" height="124" role="img" aria-label="${label}"><circle cx="62" cy="62" r="${R}" fill="none" stroke="#090b0e" stroke-width="20"/><g transform="rotate(-90 62 62)">${parts.join('')}</g></svg><div class="dc"><b style="color:${cv(d)}">${fmt(pct(vals[d],total),0)}%</b><span>${NAMES[d]}</span></div></div>`;
}
function split(vals,fmtVal){
  const total=sumOf(vals,TYPES);
  const rows=TYPES.filter(t=>vals[t]>0).map(t=>{
    const p=pct(vals[t],total);
    return `<div class="lrow" style="--c:${cv(t)}"><span class="tn">${icon(t,16)}${NAMES[t]}</span><span class="v">${fmtVal(vals[t])}</span><span class="p">${fmt(p,1)}%</span><span class="track"><span style="width:${p.toFixed(2)}%"></span></span></div>`;
  }).join('');
  return `<div class="split">${donut(vals,total)}<div class="legend">${rows}</div></div>`;
}
function tiles(list){
  return `<div class="tiles">${list.map(x=>`<div class="tile" style="--stripe:${x.stripe}"><span class="tl">${x.label}</span><b>${x.value}</b><span class="tl">${x.sub}</span>${x.extra||''}</div>`).join('')}</div>`;
}
function elemMini(vals){
  const act=ELEM.filter(t=>vals[t]>0);
  return act.length>1?`<div class="mini" aria-hidden="true">${act.map(t=>`<span style="flex-grow:${vals[t]};background:${cv(t)}"></span>`).join('')}</div>`:'';
}
const ELEM_STRIPE='linear-gradient(var(--fire),var(--cold),var(--lightning))';
const SAMPLE_W='<div class="empty"><p>Enter the weapon’s damage ranges and attack speed, or paste a weapon above.</p><button type="button" class="ghost" data-sample="W">Try a sample weapon</button></div>';
const NODPS='<div class="empty"><p><b>No DPS calculation possible.</b><br>This item has no added damage that counts, such as flat damage added to attacks.</p></div>';
const SAMPLE_I='<div class="empty"><p>Enter the added damage on a ring, gloves, amulet or other item, or paste the item above.</p><button type="button" class="ghost" data-sample="I">Try a sample ring</button></div>';

/* count-up on the big number */
const lastBig={};
function animateBig(key){
  const el=document.querySelector('[data-big="'+key+'"]');if(!el)return;
  const to=parseFloat(el.dataset.v),from=lastBig[key];lastBig[key]=to;
  if(reduce||from==null||!isFinite(from)||from===to)return;
  const sign=el.dataset.sign||'',t0=performance.now(),dur=260;
  (function step(now){
    const k=Math.min(1,(now-t0)/dur),e=1-Math.pow(1-k,3);
    el.textContent=sign+fmt(from+(to-from)*e,1);
    if(k<1)requestAnimationFrame(step);
  })(t0);
}

/* ---------- item tooltip ---------- */
const RARITY={normal:'#c8c8c8',magic:'#8888ff',rare:'#ffff77',unique:'#af6025'};
const SLOT_SVG={
  ring:'<circle cx="12" cy="14.5" r="6"/><path d="M9.5 6.5 12 3l2.5 3.5L12 9.5z"/>',
  amulet:'<path d="M5 3.5c0 6.5 3.4 8.5 7 8.5s7-2 7-8.5"/><path d="M12 12v2"/><path d="M12 14l3.5 3.5L12 22l-3.5-4.5z"/>',
  gloves:'<path d="M7 21v-6l-2-4.5"/><path d="M7 15V8"/><path d="M10 14.5V4.5"/><path d="M13 14.5V5.5"/><path d="M16 15V9"/><path d="M16 15l1 6"/><path d="M7 21h10"/>',
  boots:'<path d="M8 3h6v8l5 3.5V20H5v-4l3-2z"/><path d="M5 16h14"/>',
  body:'<path d="M8.5 3 3 6l2 4.5 2-1V21h10V9.5l2 1L21 6l-5.5-3c-.6 1.6-1.9 2.5-3.5 2.5S9.1 4.6 8.5 3z"/>',
  belt:'<rect x="2.5" y="9" width="19" height="6" rx="1"/><rect x="9.5" y="7.5" width="5" height="9" rx="1"/>',
  helmet:'<path d="M5 16v-5a7 7 0 0 1 14 0v5l-2 4h-3v-4h-4v4H7z"/>',
  shield:'<path d="M12 3 4.5 5.5v6c0 5 3.5 8.2 7.5 9.5 4-1.3 7.5-4.5 7.5-9.5v-6z"/><path d="M12 3v18"/>',
  jewel:'<path d="M7 4h10l4 5-9 11L3 9z"/><path d="M3 9h18"/><path d="M9 4 7 9l5 11M15 4l2 5-5 11"/>',
  quiver:'<path d="M8 6l8 14"/><path d="M6.5 5l3-2 2 3"/><path d="M13 9l3-2M15 13l3-2"/>',
  bow:'<path d="M6 3c9 4 9 14 0 18"/><path d="M6 3v18"/><path d="M6 12h14"/><path d="M17 9l3 3-3 3"/>',
  staff:'<path d="M5 21 17 7"/><circle cx="18.5" cy="5.5" r="2.5"/>',
  wand:'<path d="M4 20 15 9"/><path d="M17 3v5M14.5 5.5h5"/>',
  claw:'<path d="M6 21c0-8 4-14 10-17"/><path d="M10 21c0-6 3-10 8-12"/><path d="M14 21c0-4 2-7 6-8"/>',
  dagger:'<path d="M18 5 10 13"/><path d="M18 5h-3.5M18 5v3.5"/><path d="M7.5 11.5l5 5"/><path d="M10 13l-4 5"/>',
  sword:'<path d="M20 4 9.5 14.5"/><path d="M20 4h-4.5M20 4v4.5"/><path d="M6.5 11.5l6 6"/><path d="M9.5 14.5 5 19"/>',
  axe:'<path d="M8 21 16 4"/><path d="M13.5 5.5c3-1.5 6 0 7 3-3 1.5-6 .5-7.5-1.5z"/>',
  mace:'<path d="M5 20l8-8"/><circle cx="16.5" cy="7.5" r="4"/>',
  generic:'<path d="M12 3 21 12 12 21 3 12z"/>'
};
function slotKey(cls){
  const c=(cls||'').toLowerCase();
  const tests=[['ring',/\brings?\b/],['amulet',/amulet/],['gloves',/glove/],['boots',/boot/],['body',/body/],['belt',/belt/],['helmet',/helmet/],['shield',/shield/],['jewel',/jewel/],['quiver',/quiver/],['bow',/\bbows?\b/],['staff',/staff|staves/],['wand',/wand/],['claw',/claw/],['dagger',/dagger/],['axe',/\baxes?\b/],['mace',/mace|sceptre/],['sword',/sword/]];
  for(const [k,r] of tests)if(r.test(c))return k;
  return 'generic';
}
function parseTooltip(raw){
  const secs=[];let cur=[];
  raw.split(/\r?\n/).map(x=>x.trim()).forEach(l=>{
    if(/^-{4,}$/.test(l)){secs.push(cur);cur=[]}else if(l!=='')cur.push(l);
  });
  secs.push(cur);
  const head=secs.shift()||[];
  let rarity='normal',cls='';const names=[];
  head.forEach(l=>{
    let m;
    if(m=l.match(/^Item Class:\s*(.+)$/i))cls=m[1];
    else if(m=l.match(/^Rarity:\s*(.+)$/i))rarity=m[1].toLowerCase();
    else if(!/^\{/.test(l))names.push(l);
  });
  return {cls,rarity,names,secs:secs.filter(x=>x.length)};
}
function makeTip(it){
  const used={};
  if(it.lines)it.lines.forEach(l=>{used[l.text]=l});
  return {tip:parseTooltip(it.raw),used,w:it.kind==='weapon'?it.w:null,edited:false,src:it,slot:it.kind==='weapon'?'W':'I'};
}
function socketsHTML(str){
  const COL={R:'#d9423a',G:'#3fbf55',B:'#4a6cf0',W:'#ececec',A:'#8d8d8d',D:'#8d8d8d'};
  let out='';
  for(const ch of str.trim()){
    if(ch==='-')out+='<i class="lnk"></i>';
    else if(ch===' ')out+='<i class="sgap"></i>';
    else out+=`<i class="sock" style="--sc:${COL[ch]||'#aaa'}"></i>`;
  }
  return `<span class="sockets" role="img" aria-label="Sockets ${esc(str)}">${out}</span>`;
}
const W_USED={'Physical Damage':'physical','Fire Damage':'fire','Cold Damage':'cold','Lightning Damage':'lightning','Chaos Damage':'chaos','Elemental Damage':'gold','Critical Strike Chance':'gold','Critical Hit Chance':'gold','Attacks per Second':'gold'};
function tipLine(raw,si,isLast,info){
  if(/^\{/.test(raw))return '';
  const cr=cmpOf(raw,info);
  const t=info.tip;
  let kind='',l=raw.replace(/\s+[—–-]\s*Unscalable Value.*$/i,'').replace(/\((?:\d+(?:\.\d+)?)[-–](?:\d+(?:\.\d+)?)\)/g,'');
  const tg=l.match(/\s*\((implicit|crafted|fractured|enchant|enchanted|scourge|corrupted)\)\s*$/i);
  if(tg){kind=tg[1].toLowerCase();l=l.replace(tg[0],'')}
  l=l.replace(/\s+/g,' ').trim();
  let m;
  if(m=l.match(/^Sockets:\s*(.+)$/i))return socketsHTML(m[1]);
  if(/^(Corrupted|Mirrored|Unidentified|Split|Synthesised Item|Fractured Item)$/i.test(l))return `<span class="tl corr">${esc(l)}</span>`;
  if(m=l.match(/^([A-Za-z' ]+):\s*(.*)$/)){
    const label=m[1],aug=/\((augmented|unmet)\)/i.test(m[2]);
    const value=m[2].replace(/\s*\((augmented|unmet)\)/ig,'');
    let vhtml=`<span class="pv${aug?' aug':''}">${esc(value)}</span>`;
    let cls='tl'+(cr?cr.cls:''),style='';
    if(info.w&&W_USED[label]){
      const c=W_USED[label]==='gold'?'var(--gold)':cv(W_USED[label]);
      cls+=' u';style=` style="--c:${c}"`;
      if(label==='Elemental Damage'){
        const types=ELEM.filter(x=>info.w[x][1]>0);
        const parts=value.match(/\d+(?:\.\d+)?\s*-\s*\d+(?:\.\d+)?/g)||[];
        if(parts.length&&parts.length===types.length)vhtml=parts.map((r,i)=>`<span class="pv" style="color:${cv(types[i])}">${esc(r.replace(/\s/g,''))}</span>`).join(', ');
      }
    }
    if(info.cmpRes)return `<span class="${cls} trow"${style}><span class="tx"><span class="pl">${esc(label)}:</span> ${vhtml}</span>${cr?cr.chip:''}</span>`;
    return `<span class="${cls}"${style}><span class="pl">${esc(label)}:</span> ${vhtml}${cr?cr.chip:''}</span>`;
  }
  if(si===0&&!kind&&!/[\d%+]/.test(l)&&info.w)return `<span class="tl pl">${esc(l)}</span>`;
  if(t.rarity==='unique'&&isLast&&!/\d/.test(l))return `<span class="tl flav">${esc(l)}</span>`;
  const u=info.used&&info.used[raw.replace(/\s*\((?:implicit|crafted|fractured|enchant|enchanted|corrupted|scourge)\)\s*$/i,'').replace(/\s+[—–-]\s*Unscalable Value.*$/i,'').replace(/\((?:\d+(?:\.\d+)?)[-–](?:\d+(?:\.\d+)?)\)/g,'').replace(/\s+/g,' ').trim()];
  const mc='tl tm'+(kind==='crafted'||kind==='enchant'||kind==='enchanted'?' crafted':kind==='fractured'?' fractured':'');
  if(u&&u.skip)return `<span class="${mc} sk">${esc(l)}<small>not counted</small></span>`;
  if(u&&info.cmpRes)return `<span class="${mc} u${cr?cr.cls:''} trow" style="--c:${cv(u.type)}"><span class="tx">${esc(l).replace(/(\d+(?:\.\d+)?)/g,'<b class="nv">$1</b>')}</span>${cr?cr.chip:''}</span>`;
  if(u)return `<span class="${mc} u" style="--c:${cv(u.type)}">${esc(l)}</span>`;
  if(info.cmpRes)return `<span class="${mc}${cr?cr.cls:''} trow"><span class="tx">${esc(l).replace(/(\d+(?:\.\d+)?)/g,'<b class="nv">$1</b>')}</span>${cr?cr.chip:''}</span>`;
  return `<span class="${mc}${cr?cr.cls:''}">${esc(l)}${cr?cr.chip:''}</span>`;
}
function dpsHead(info,label){return info?`<div class="sec">${label}</div>`:''}
function addBtn(info){
  if(!info.src)return '';
  const has=cmpList.some(c=>c.raw===info.src.raw),full=cmpList.length>=CMAX;
  const issue=compareIssue(info.src);
  const label=has?'In compare list':full?'Compare full':issue?'Wrong type':'Add to compare';
  return `<button type="button" class="ghost addc" data-addc="${info.slot}" title="${esc(issue||label)}">${label}</button>`;
}
function tipHTML(info){
  if(!info)return '';
  const t=info.tip,rc=RARITY[t.rarity]||RARITY.normal;
  if(info.cmpRes)info.seen=new Set();
  const names=t.names.length?t.names:['Pasted item'];
  const last=t.secs.length-1;
  const body=t.secs.map((sec,si)=>{
    if(/^Requirements:?$/i.test(sec[0])){
      const parts=[];
      sec.slice(1).forEach(x=>{
        const m=x.match(/^(Level|Str|Dex|Int):\s*(\d+)/i);
        if(m)parts.push(/level/i.test(m[1])?`Level <b>${m[2]}</b>`:`<b>${m[2]}</b> ${m[1]}`);
      });
      return parts.length?`<div class="tsec"><span class="tl req">Requires ${parts.join(', ')}</span></div>`:'';
    }
    const lines=sec.map(l=>tipLine(l,si,si===last,info)).join('');
    const group=info.sampleGroups&&info.sampleGroups[si];
    return lines?`<div class="tsec">${group?`<div class="sample-mod-label">${group}</div>`:''}${lines}</div>`:'';
  }).join('');
  const cap=info.edited?'The fields were edited after pasting, so the numbers below may differ from this item.':info.nodps?'No added damage on this item, so there is nothing to calculate.':(info.w?'Coloured lines are the values used for the DPS below.':'Coloured lines are the added damage counted below.');
  return (info.bare?'':'<div class="sec secrow">Item'+addBtn(info)+'</div>')+`<div class="tip" style="--rc:${rc}"><div class="tiph"><span class="tipi"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SLOT_SVG[slotKey(t.cls)]}</svg></span><div class="tipn">${names.map(n=>`<b>${esc(n)}</b>`).join('')}</div></div>${body}</div>`+(info.bare?'':`<div class="tcap${info.nodps&&!info.edited?' warn':''}">${cap}</div>`);
}
let pastedW=null,pastedI=null;

/* ---------- other offence stats on an item ---------- */
const GRAD='linear-gradient(90deg,var(--fire),var(--lightning),var(--cold))';
const OFF=[
  {k:'aspd',label:'Attack speed',re:/^\+?(\d+(?:\.\d+)?)% increased (?:Attack Speed|Attack and Cast Speed)$/i,unit:'%',col:'var(--gold)'},
  {k:'phys',label:'Physical damage',re:/^\+?(\d+(?:\.\d+)?)% increased (?:Global )?Physical Damage$/i,unit:'%',col:'var(--phys)',ico:'physical'},
  {k:'ele',label:'Elemental damage',re:/^\+?(\d+(?:\.\d+)?)% increased Elemental Damage(?: with Attack Skills)?$/i,unit:'%',col:'grad'},
  {k:'fire',label:'Fire damage',re:/^\+?(\d+(?:\.\d+)?)% increased Fire Damage$/i,unit:'%',col:'var(--fire)',ico:'fire'},
  {k:'cold',label:'Cold damage',re:/^\+?(\d+(?:\.\d+)?)% increased Cold Damage$/i,unit:'%',col:'var(--cold)',ico:'cold'},
  {k:'light',label:'Lightning damage',re:/^\+?(\d+(?:\.\d+)?)% increased Lightning Damage$/i,unit:'%',col:'var(--lightning)',ico:'lightning'},
  {k:'chaos',label:'Chaos damage',re:/^\+?(\d+(?:\.\d+)?)% increased Chaos Damage$/i,unit:'%',col:'var(--chaos)',ico:'chaos'},
  {k:'dmg',label:'Increased damage',re:/^\+?(\d+(?:\.\d+)?)% increased Damage$/i,unit:'%',col:'var(--text)'},
  {k:'melee',label:'Melee damage',re:/^\+?(\d+(?:\.\d+)?)% increased Melee Damage$/i,unit:'%',col:'var(--text)'},
  {k:'attack',label:'Attack damage',re:/^\+?(\d+(?:\.\d+)?)% increased Attack Damage$/i,unit:'%',col:'var(--text)'},
  {k:'crit',label:'Critical strike chance',re:/^\+?(\d+(?:\.\d+)?)% increased (?:Global )?Critical Strike Chance$/i,unit:'%',col:'var(--gold)'},
  {k:'cmult',label:'Critical strike multiplier',re:/^\+?(\d+(?:\.\d+)?)% to Global Critical Strike Multiplier$/i,unit:'%',col:'var(--gold)'},
  {k:'acc',label:'Accuracy rating',re:/^\+(\d+(?:\.\d+)?) to Accuracy Rating$/i,unit:'',col:'var(--text)'},
  {k:'accp',label:'Accuracy rating',re:/^\+?(\d+(?:\.\d+)?)% increased Accuracy Rating$/i,unit:'%',col:'var(--text)'}
];
function offenceStats(info){
  if(!info||!info.tip)return [];
  const sums={};
  info.tip.secs.forEach(sec=>{
    if(/^Requirements:?$/i.test(sec[0]))return;
    sec.forEach(raw=>{
      if(/^\{/.test(raw))return;
      const l=strip(raw).replace(/\((?:augmented|unmet)\)/ig,'').replace(/\s+/g,' ').trim();
      for(const o of OFF){const m=l.match(o.re);if(m){const e=sums[o.k]||(sums[o.k]={o,v:0,n:0});e.v+=+m[1];e.n++;break}}
    });
  });
  return OFF.map(o=>sums[o.k]).filter(Boolean);
}
function offHTML(info){
  const st=offenceStats(info);
  if(!st.length)return '';
  const rows=st.map(e=>{
    const o=e.o,style=o.col==='grad'?`background:${GRAD};-webkit-background-clip:text;background-clip:text;color:transparent`:`color:${o.col}`;
    const ico=o.ico?icon(o.ico,18):'';
    return `<div class="orow"><span class="on" style="${style}">${ico}${esc(o.label)}</span><span class="ov" style="${style}">+${nf(e.v)}${o.unit}</span></div>`;
  }).join('');
  return `<div class="sec">Other offence stats</div><div class="ostats">${rows}</div><p class="hint" style="margin:8px 0 0">Added together from the pasted item. These are not included in the added damage above.</p>`;
}
const RESISTANCE_RE=/^([+-]?\d+(?:\.\d+)?)% to (Fire|Cold|Lightning|Chaos) Resistance$/i;
const PAIR_RESISTANCE_RE=/^([+-]?\d+(?:\.\d+)?)% to (Fire|Cold|Lightning) and (Fire|Cold|Lightning) Resistances$/i;
const ALL_ELEM_RESISTANCE_RE=/^([+-]?\d+(?:\.\d+)?)% to all Elemental Resistances$/i;
const ALL_RESISTANCE_RE=/^([+-]?\d+(?:\.\d+)?)% to all Resistances$/i;
const STRENGTH_MODS=[
  /^\+?(\d+(?:\.\d+)?) to Strength$/i,
  /^\+?(\d+(?:\.\d+)?) to all Attributes$/i,
  /^\+?(\d+(?:\.\d+)?) to Strength and (?:Dexterity|Intelligence)(?: and (?:Dexterity|Intelligence))?$/i,
  /^\+?(\d+(?:\.\d+)?) to Strength, Dexterity and Intelligence$/i
];
const DEFENCE_PROPERTIES=[
  {k:'armour',label:'Armour',re:/^(?:Armour|Armor):\s*([\d,]+)/i},
  {k:'evasion',label:'Evasion Rating',re:/^Evasion Rating:\s*([\d,]+)/i},
  {k:'es',label:'Energy Shield',re:/^Energy Shield:\s*([\d,]+)/i},
  {k:'spirit',label:'Spirit',re:/^Spirit:\s*([\d,]+)/i}
];
const DEFENCE_MODS=[
  {k:'life',label:'Maximum Life',re:/^\+?(\d+(?:\.\d+)?) to maximum Life$/i,unit:''},
  {k:'lifePct',label:'Increased maximum Life',re:/^\+?(\d+(?:\.\d+)?)% increased maximum Life$/i,unit:'%'},
  {k:'mana',label:'Maximum Mana',re:/^\+?(\d+(?:\.\d+)?) to maximum Mana$/i,unit:''},
  {k:'es',label:'Maximum Energy Shield',re:/^\+?(\d+(?:\.\d+)?) to maximum Energy Shield$/i,unit:''},
  {k:'armour',label:'Armour',re:/^\+?(\d+(?:\.\d+)?) to (?:Armour|Armor)$/i,unit:''},
  {k:'armourPct',label:'Increased Armour',re:/^\+?(\d+(?:\.\d+)?)% increased (?:Armour|Armor)$/i,unit:'%'},
  {k:'evasion',label:'Evasion Rating',re:/^\+?(\d+(?:\.\d+)?) to Evasion Rating$/i,unit:''},
  {k:'evasionPct',label:'Increased Evasion Rating',re:/^\+?(\d+(?:\.\d+)?)% increased Evasion Rating$/i,unit:'%'},
  {k:'esPct',label:'Increased Energy Shield',re:/^\+?(\d+(?:\.\d+)?)% increased (?:maximum )?Energy Shield$/i,unit:'%'},
  {k:'spirit',label:'Spirit',re:/^\+?(\d+(?:\.\d+)?) to Spirit$/i,unit:''}
];
function gameFor(info){
  const selected=$('gameMode').value;
  if(selected!=='auto')return selected;
  const raw=info.src&&info.src.raw||'';
  const poe1=/^Critical Strike Chance:/im.test(raw);
  const poe2=/^Critical Hit Chance:/im.test(raw)||/^Item Class:\s*(?:Crossbows?|Quarterstaves|Spears?)\b/im.test(raw);
  return poe1===poe2?null:poe2?'poe2':'poe1';
}
function readDefensiveData(info){
  if(!info||!info.tip)return null;
  const res={fire:0,cold:0,lightning:0,chaos:0},resPresent={fire:false,cold:false,lightning:false,chaos:false},sums={},properties={};
  let hasRes=false,strength=0;
  info.tip.secs.forEach(sec=>{
    if(/^Requirements:?$/i.test(sec[0]))return;
    sec.forEach(raw=>{
      if(/^\{/.test(raw))return;
      const l=strip(raw).replace(/\((?:augmented|unmet)\)/ig,'').replace(/\s+/g,' ').trim();
      let m;
      for(const p of DEFENCE_PROPERTIES){
        if(m=l.match(p.re)){properties[p.k]={label:p.label,value:Number(m[1].replace(/,/g,''))};return}
      }
      m=l.match(RESISTANCE_RE);
      if(m){const t=m[2].toLowerCase();res[t]+=+m[1];resPresent[t]=true;hasRes=true;return}
      if(m=l.match(PAIR_RESISTANCE_RE)){
        const a=m[2].toLowerCase(),b=m[3].toLowerCase();
        res[a]+=+m[1];res[b]+=+m[1];resPresent[a]=true;resPresent[b]=true;hasRes=true;return;
      }
      if(m=l.match(ALL_ELEM_RESISTANCE_RE)){
        ELEM.forEach(t=>{res[t]+=+m[1];resPresent[t]=true});hasRes=true;return;
      }
      if(m=l.match(ALL_RESISTANCE_RE)){
        TYPES.slice(1).forEach(t=>{res[t]+=+m[1];resPresent[t]=true});hasRes=true;return;
      }
      for(const re of STRENGTH_MODS){
        if(m=l.match(re)){strength+=+m[1];return}
      }
      for(const d of DEFENCE_MODS){
        if(m=l.match(d.re)){const e=sums[d.k]||(sums[d.k]={d,v:0});e.v+=+m[1];break}
      }
    });
  });
  return {res,resPresent,sums,properties,hasRes,strength};
}
function defensiveTotals(info,data=readDefensiveData(info)){
  if(!data)return {life:'0',resistance:0};
  const directLife=data.sums.life?data.sums.life.v:0;
  const game=data.strength?gameFor(info):null;
  const strengthLife=data.strength&&game?data.strength*(game==='poe2'?2:0.5):0;
  const totalLife=directLife+strengthLife;
  const hasLife=!!(directLife||data.strength||data.sums.lifePct);
  const life=directLife||data.strength
    ?data.strength&&!game?'Select game':'+'+fmt(totalLife,Number.isInteger(totalLife)?0:1)
    :data.sums.lifePct?'+'+fmt(data.sums.lifePct.v,Number.isInteger(data.sums.lifePct.v)?0:1)+'%'
    :'0';
  return {life,resistance:sumOf(data.res,TYPES.slice(1)),game,directLife,strengthLife,totalLife,hasLife};
}
function defensiveStats(info){
  const data=readDefensiveData(info);
  if(!data)return '';
  const {res,resPresent,sums,properties,hasRes,strength}=data;
  const totals=defensiveTotals(info,data);
  const lines=[];
  let strengthNote='';
  const directLife=totals.directLife;
  const game=totals.game;
  if(hasRes){
    const resistances=TYPES.slice(1).map(t=>`<b class="def-res" style="color:${cv(t)}">${resPresent[t]?fmt(res[t])+'%':'-'}</b>`).join('<span class="def-sep" aria-hidden="true">/</span>');
    const total=fmt(sumOf(res,TYPES.slice(1)));
    const aria=TYPES.slice(1).map(t=>NAMES[t]+' '+(resPresent[t]?fmt(res[t])+'%':'no resistance')).join(', ')+`, Total Resistance ${total}%`;
    lines.push(`<div class="def-line resistance-line"><b class="def-label">Resistances</b><div class="def-items" aria-label="${esc(aria)}">${resistances}<span class="def-res-total">(${total}%)</span></div></div>`);
  }
  const item=(label,value)=>`<span class="def-item"><span>${esc(label)}</span><b>${esc(value)}</b></span>`;
  const lifeItems=[];
  if(directLife)lifeItems.push(item('Maximum Life','+'+fmt(directLife,Number.isInteger(directLife)?0:1)));
  if(sums.lifePct)lifeItems.push(item('Increased Life','+'+fmt(sums.lifePct.v,Number.isInteger(sums.lifePct.v)?0:1)+'%'));
  if(strength){
    const strengthValue='+'+fmt(strength,Number.isInteger(strength)?0:1);
    lifeItems.push(item('Strength',strengthValue));
    if(game){
      const life=strength*(game==='poe2'?2:0.5);
      lifeItems.push(item('From Strength','+'+fmt(life,Number.isInteger(life)?0:1)));
      strengthNote=`Calculated using ${game==='poe2'?'PoE 2 (+2 Life per Strength)':'PoE 1 (+1 Life per 2 Strength)'} rules; only Strength on this item is included.`;
    }else{
      lifeItems.push(item('From Strength','Select game'));
      strengthNote='This item does not identify the game version. Select PoE 1 or PoE 2 above to calculate Life from Strength.';
    }
  }
  if(directLife||strength||sums.lifePct){
    const lifeValue=totals.life;
    const lifeLabel=directLife||strength?'Total Life':'Increased Life';
    lines.push(`<div class="def-line life-line"><b class="def-label">Life</b><div class="def-items"><span class="def-item total life-total" title="${esc(lifeLabel+' '+lifeValue)}" aria-label="${esc(lifeLabel+' '+lifeValue)}"><b>${esc(lifeValue)}</b></span><details class="life-details"><summary title="Show Life details" aria-label="Show Life details">i</summary><div class="life-popover" role="tooltip"><div class="life-breakdown">${lifeItems.join('')}</div>${strengthNote?`<p class="life-note">${esc(strengthNote)}</p>`:''}</div></details></div></div>`);
  }
  const otherItems=[];
  DEFENCE_PROPERTIES.forEach(p=>{const e=properties[p.k];if(e)otherItems.push(item(e.label,fmt(e.value)))});
  DEFENCE_MODS.forEach(d=>{
    const e=sums[d.k];
    if(e&&!properties[d.k]&&d.k!=='life'&&d.k!=='lifePct')otherItems.push(item(d.label,'+'+fmt(e.v,Number.isInteger(e.v)?0:1)+d.unit));
  });
  if(otherItems.length)lines.push(`<div class="def-line"><b class="def-label">Other</b><div class="def-items">${otherItems.join('')}</div></div>`);
  if(!lines.length)return '';
  return `<div class="sec">Defensive stats</div><div class="defstats">${lines.join('')}</div>`;
}

/* ---------- compare ---------- */
const CMAX=4;
let cmpList=[];
let assembleItems=[],nextAssemblyId=1;
const NUM=/[+-]?\d+(?:\.\d+)?/g;
const nf=x=>String(+(+x).toFixed(2));
const SKIP_PROP=/^(Item Level|Level|Str|Dex|Int|Requirements|Limited to|Sockets|Weapon Range|Radius|Item Class|Rarity|Stack Size)$/i;
function cmpKey(raw){
  if(/^\{/.test(raw)||/^-{4,}$/.test(raw))return null;
  const l=strip(raw).replace(/\((?:augmented|unmet)\)/ig,'').replace(/(\d)\s*-\s*(?=\d)/g,'$1 ').replace(/\s+/g,' ').trim();
  let m,body=l,pre='';
  if(m=l.match(/^([A-Za-z' ]+):\s*(.*)$/)){
    if(SKIP_PROP.test(m[1]))return null;
    pre='P:'+m[1]+':';body=m[2];
  }
  const nums=(body.match(NUM)||[]).map(Number);
  if(!nums.length)return null;
  let mean=nums.reduce((a,b)=>a+b,0)/nums.length;
  if(/^P:(Physical|Elemental|Chaos) Damage:/.test(pre)&&nums.length%2===0){mean=0;for(let i=0;i<nums.length;i+=2)mean+=(nums[i]+nums[i+1])/2}
  return {key:pre+body.replace(NUM,'#'),mean};
}
function cmpOf(raw,info){
  if(!info.cmpRes)return null;
  const k=cmpKey(raw);if(!k)return null;
  const r=info.cmpRes[k.key];if(!r)return null;
  const first=!info.seen.has(k.key);info.seen.add(k.key);
  return {cls:' c-'+r.cls,chip:first&&r.delta?`<em class="dl">${r.delta}</em>`:''};
}
// values: array (holes allowed) -> {index:{cls,delta}} for entries when 2+ have a value
function rankVals(values){
  const idx=[];values.forEach((v,i)=>{if(v!=null)idx.push(i)});
  if(idx.length<2)return {};
  const vs=idx.map(i=>values[i]),mx=Math.max(...vs),mn=Math.min(...vs),out={};
  const same=mx-mn<1e-9;
  idx.forEach(i=>{
    const v=values[i];
    if(same)out[i]={cls:'eq',delta:''};
    else if(v>mx-1e-9)out[i]={cls:'hi',delta:'▲ Best'};
    else out[i]={cls:v<mn+1e-9?'lo':'mid',delta:'▼ −'+nf(mx-v)};
  });
  return out;
}
function cmpMetric(it){
  if(it.kind==='weapon'){
    const v=TYPES.reduce((a,t)=>a+(it.w[t][0]+it.w[t][1])/2,0)*it.w.aps;
    return {label:'Total DPS',type:'W',v};
  }
  const v=TYPES.reduce((a,t)=>a+(it.sums[t][0]+it.sums[t][1])/2,0);
  return {label:'Added damage',type:'I',v};
}
function compareCategory(it){
  if(it.kind==='weapon')return 'weapon';
  const itemClass=it.raw.match(/^Item Class:\s*(.+)$/im)?.[1].trim().toLowerCase().replace(/\s+/g,' ');
  if(!itemClass)return null;
  if(/\bjewels?\b/.test(itemClass))return 'jewel';
  const common={rings:'ring',amulets:'amulet',belts:'belt',helmets:'helmet',gloves:'glove',boots:'boot',jewels:'jewel','body armours':'body armour','body armors':'body armor'};
  return common[itemClass]||itemClass;
}
function compareIssue(it){
  const category=compareCategory(it);
  if(!category)return 'Item Class missing.';
  if(cmpList.length&&cmpList[0].category!==category)return 'Compare only matching types.';
  return '';
}
function cmpPrep(it){
  const tip=parseTooltip(it.raw),vals={};
  tip.secs.forEach(sec=>{
    if(/^Requirements:?$/i.test(sec[0]))return;
    sec.forEach(raw=>{const k=cmpKey(raw);if(k)vals[k.key]=(vals[k.key]||0)+k.mean});
  });
  const mt=makeTip(it);
  return {name:it.name,raw:it.raw,tip,vals,metric:cmpMetric(it),used:mt.used,w:mt.w,category:compareCategory(it)};
}
function storeTip(info){
  if(!info||!info.src||typeof info.src.raw!=='string')return null;
  return {raw:info.src.raw,edited:!!info.edited,nodps:!!info.nodps,sampleGroups:info.sampleGroups||null};
}
function restoreTip(saved,kind){
  if(!saved||typeof saved.raw!=='string')return null;
  const it=parseItems(saved.raw).find(item=>item.kind===kind);
  if(!it)return null;
  const info=makeTip(it);
  info.edited=!!saved.edited;info.nodps=!!saved.nodps;
  if(saved.sampleGroups&&typeof saved.sampleGroups==='object'&&!Array.isArray(saved.sampleGroups)){
    const groups={};
    Object.entries(saved.sampleGroups).forEach(([index,label])=>{if(/^\d+$/.test(index)&&['Prefixes','Suffixes'].includes(label))groups[index]=label});
    if(Object.keys(groups).length)info.sampleGroups=groups;
  }
  return info;
}
function saveState(){
  const fields={};
  [...idsW,...idsI].forEach(id=>{fields[id]=$(id).value});
  const imported={weapon:storeTip(pastedW),item:storeTip(pastedI)};
  const compared=cmpList.map(item=>item.raw),pasteDraft=$('paste').value,gameMode=$('gameMode').value;
  const state={
    version:1,tab,gameMode,fields,pasteDraft,imported,compared
  };
  const hasData=Object.values(fields).some(value=>value!=='')||!!(imported.weapon||imported.item)||compared.length>0||!!pasteDraft||gameMode!=='auto';
  try{
    if(hasData)window.localStorage.setItem(STORAGE_KEY,JSON.stringify(state));
    else window.localStorage.removeItem(STORAGE_KEY);
    storageUnavailable=false;
  }catch{
    if(!storageUnavailable)notify('warn','Local save unavailable.');
    storageUnavailable=true;
  }
}
function restoreState(){
  let raw;
  try{raw=window.localStorage.getItem(STORAGE_KEY)}catch{
    storageUnavailable=true;notify('warn','Local storage unavailable.');return;
  }
  if(!raw)return;
  let state;
  try{state=JSON.parse(raw)}catch{
    notify('warn','Saved data is unreadable.');
    try{window.localStorage.removeItem(STORAGE_KEY)}catch{notify('warn','Could not clear invalid save.')}
    return;
  }
  if(!state||state.version!==1||typeof state!=='object'){notify('warn','Saved data is incompatible.');return}
  if(state.fields&&typeof state.fields==='object'&&!Array.isArray(state.fields)){
    [...idsW,...idsI].forEach(id=>{
      const value=state.fields[id];
      if(typeof value==='string'||typeof value==='number')$(id).value=String(value);
    });
  }
  if(typeof state.pasteDraft==='string')$('paste').value=state.pasteDraft;
  if(['auto','poe1','poe2'].includes(state.gameMode)){
    const option=gameModeOptions().find(item=>item.dataset.value===state.gameMode);
    if(option){
      $('gameMode').value=state.gameMode;
      $('gameModeValue').textContent=option.textContent.trim();
      gameModeOptions().forEach(item=>{const selected=item===option;item.setAttribute('aria-selected',selected);item.tabIndex=selected?0:-1});
    }
  }
  if(['W','I','C'].includes(state.tab))tab=state.tab;
  let skipped=false;
  if(state.imported&&typeof state.imported==='object'){
    pastedW=restoreTip(state.imported.weapon,'weapon');
    pastedI=restoreTip(state.imported.item,'gear');
    skipped=!!(state.imported.weapon&&!pastedW||state.imported.item&&!pastedI);
  }
  cmpList=[];
  if(Array.isArray(state.compared)){
    state.compared.forEach(itemRaw=>{
      if(typeof itemRaw!=='string'||cmpList.length>=CMAX){skipped=true;return}
      const item=parseItems(itemRaw).find(parsed=>parsed.kind==='weapon'||parsed.kind==='gear');
      if(!item||compareIssue(item)||cmpList.some(compared=>compared.raw===item.raw)){skipped=true;return}
      cmpList.push(cmpPrep(item));
    });
  }else if(state.compared!=null)skipped=true;
  if(skipped)notify('warn','Some saved items were skipped.');
}
const SAMPLE_RINGS=[
`Item Class: Rings
Rarity: Rare
Dread Loop
Prismatic Ring
--------
Requirements:
Level: 64
--------
Item Level: 84
--------
+9% to all Elemental Resistances (implicit)
--------
Adds 7 to 14 Physical Damage to Attacks
Adds 3 to 51 Lightning Damage to Attacks
+78 to maximum Life
+36% to Cold Resistance`,
`Item Class: Rings
Rarity: Rare
Doom Twist
Prismatic Ring
--------
Requirements:
Level: 66
--------
Item Level: 86
--------
+8% to all Elemental Resistances (implicit)
--------
Adds 5 to 11 Physical Damage to Attacks
Adds 6 to 40 Lightning Damage to Attacks
+92 to maximum Life
+29% to Cold Resistance
+24% to Fire Resistance`];
const EMPTY_C='<div class="empty"><p>Paste up to 4 items to compare them side by side. Modifiers with the same wording get a colour: green for the highest value, red for the lowest.</p><button type="button" class="ghost" data-sample="C">Try two sample rings</button></div>';
function updateCompare(){
  const res=$('cmpResult');
  $('tabC').textContent='Compare'+(cmpList.length?' ('+cmpList.length+')':'');
  $('cmpCount').textContent=cmpList.length?cmpList.length+' / '+CMAX:'';
  if(!cmpList.length){res.innerHTML=EMPTY_C;return}
  const keys={};
  cmpList.forEach((c,i)=>Object.keys(c.vals).forEach(k=>{(keys[k]=keys[k]||[])[i]=c.vals[k]}));
  const maps=cmpList.map(()=>({}));
  Object.keys(keys).forEach(k=>{
    const r=rankVals(Array.from(keys[k]));
    Object.keys(r).forEach(i=>{maps[i][k]=r[i]});
  });
  const mm=cmpList.map(()=>null);
  ['W','I'].forEach(ty=>{
    const r=rankVals(cmpList.map(c=>c.metric&&c.metric.type===ty?c.metric.v:undefined));
    Object.keys(r).forEach(i=>{mm[i]=r[i]});
  });
  const legend=cmpList.length>1?'<div class="clegend"><span class="c-hi">Highest</span>'+(cmpList.length>2?'<span class="c-mid">In between</span>':'')+'<span class="c-lo">Lowest</span><small>The right-hand number is measured against the highest value: ▲ Best, or ▼ how far behind it is. Modifiers found on only one item are not coloured.</small></div>':'';
  res.innerHTML=legend+'<div class="cgrid">'+cmpList.map((c,i)=>{
    const info={tip:c.tip,used:c.used,w:c.w,bare:true,cmpRes:maps[i]};
    const defenses=defensiveTotals({tip:c.tip,src:{raw:c.raw}});
    const m=mm[i];
    const metric=c.metric.v===0?'0':fmt(c.metric.v,1);
    const st=`<div class="cstat${m?' c-'+m.cls:''}"><span>${c.metric.label}</span><b>${metric}</b>${m&&m.delta?`<em class="dl">${m.delta}</em>`:''}</div>`;
    return `<div class="ccard">${st}<div class="tw"><button type="button" class="rm" data-rm="${i}" aria-label="Remove ${esc(c.name)}">×</button>${tipHTML(info)}</div><div class="cdef"><div><span>Total Life</span><b>${esc(defenses.life)}</b></div><div><span>Total Resistance</span><b>${fmt(defenses.resistance)}%</b></div></div></div>`;
  }).join('')+'</div>';
}
const ASSEMBLE_SLOTS=[
  {id:'mainHand',label:'Main Hand',className:'slot-main',limit:1},
  {id:'offHand',label:'Off-hand',className:'slot-off',limit:1},
  {id:'helmet',label:'Helmet',className:'slot-helmet',limit:1},
  {id:'body',label:'Body Armour',className:'slot-body',limit:1},
  {id:'gloves',label:'Gloves',className:'slot-gloves',limit:1},
  {id:'boots',label:'Boots',className:'slot-boots',limit:1},
  {id:'belt',label:'Belt',className:'slot-belt',limit:1},
  {id:'amulet',label:'Amulet',className:'slot-amulet',limit:1},
  {id:'ring1',label:'Ring 1',className:'slot-ring1',limit:1},
  {id:'ring2',label:'Ring 2',className:'slot-ring2',limit:1},
  {id:'jewels',label:'Jewels',limit:null,group:true},
  {id:'misc',label:'Other Items',limit:null,group:true},
  {id:'custom',label:'Custom Mods',limit:null,group:true}
];
function itemClassText(it){
  return it.raw.match(/^Item Class:\s*(.+)$/im)?.[1].trim()||'';
}
function assemblySlot(it){
  const occupied=id=>assembleItems.some(e=>e.slot===id);
  const className=itemClassText(it).toLowerCase();
  if(it.kind==='weapon'){
    if(!occupied('mainHand'))return {id:'mainHand'};
    if(!occupied('offHand'))return {id:'offHand'};
    return {error:'Weapon slots are full.'};
  }
  if(/\b(?:quivers?|shields?|foci|focus)\b/.test(className)){
    return occupied('offHand')?{error:'Off-hand is full.'}:{id:'offHand'};
  }
  if(/\brings?\b/.test(className)){
    if(!occupied('ring1'))return {id:'ring1'};
    if(!occupied('ring2'))return {id:'ring2'};
    return {error:'Both ring slots are full.'};
  }
  const fixed=[
    [/\bamulets?\b/,'amulet','Amulet'],
    [/\bbelts?\b/,'belt','Belt'],
    [/\bhelmets?\b/,'helmet','Helmet'],
    [/\bbody\s+armou?rs?\b/,'body','Body Armour'],
    [/\bgloves?\b/,'gloves','Gloves'],
    [/\bboots?\b/,'boots','Boots']
  ];
  for(const [re,id,label] of fixed){
    if(!re.test(className))continue;
    return occupied(id)?{error:`${label} slot is full.`}:{id};
  }
  if(/\bjewels?\b/.test(className))return {id:'jewels'};
  return {id:'misc'};
}
function addAssemble(text,say){
  if(!/Item Class:|Rarity:/i.test(text)){say('warn','Unrecognized item text.');return}
  const added=[],errors=[];
  parseItems(text).forEach(it=>{
    const target=assemblySlot(it);
    if(target.error){errors.push(target.error);return}
    const item=cmpPrep(it);
    assembleItems.push({...item,id:nextAssemblyId++,slot:target.id,kind:it.kind,added:it.added,sums:it.sums});
    added.push(it.name+' → '+ASSEMBLE_SLOTS.find(s=>s.id===target.id).label);
  });
  if(!added.length){say('warn',errors[0]||'No readable item found.');return}
  $('paste').value='';
  say(errors.length?'warn':'ok','Added '+added.length+' item'+(added.length===1?'':'s')+'.'+(errors.length?' '+errors[0]:''));
  update();
}
function addCustomMods(){
  const text=$('customMods').value.trim();
  if(!text){notify('warn','Enter custom modifiers.');return}
  const raw=`Item Class: Miscellaneous
Rarity: Normal
Custom Mods
--------
${text}`;
  const it=parseItems(raw)[0];
  if(!it){notify('warn','No valid modifiers found.');return}
  const item=cmpPrep(it);
  assembleItems.push({...item,id:nextAssemblyId++,slot:'custom',kind:'gear',sums:it.sums});
  $('customMods').value='';
  notify('ok','Custom modifiers added.');
  update();
}
function assemblyGame(){
  return gameFor({src:{raw:assembleItems.map(i=>i.raw).join('\n')}});
}
function assembleTotals(){
  const damage={};TYPES.forEach(t=>damage[t]=[0,0]);
  const res={fire:0,cold:0,lightning:0,chaos:0},other={};
  let directLife=0,strength=0,lifePct=0;
  assembleItems.forEach(item=>{
    const ranges=item.kind==='weapon'?item.added:item.sums;
    if(ranges)TYPES.forEach(t=>{damage[t][0]+=ranges[t][0];damage[t][1]+=ranges[t][1]});
    const data=readDefensiveData({tip:item.tip,src:{raw:item.raw}});
    if(!data)return;
    TYPES.slice(1).forEach(t=>res[t]+=data.res[t]);
    directLife+=data.sums.life?data.sums.life.v:0;
    lifePct+=data.sums.lifePct?data.sums.lifePct.v:0;
    strength+=data.strength;
    DEFENCE_PROPERTIES.forEach(p=>{
      const property=data.properties[p.k];
      if(property){
        const stat=other[p.k]||(other[p.k]={label:p.label,value:0,unit:''});
        stat.value+=property.value;
      }
    });
    DEFENCE_MODS.forEach(d=>{
      if(d.k==='life'||d.k==='lifePct')return;
      const value=data.sums[d.k]?data.sums[d.k].v:0;
      if(!value)return;
      const stat=other[d.k]||(other[d.k]={label:d.label,value:0,unit:d.unit});
      stat.value+=value;
    });
  });
  const avg={};TYPES.forEach(t=>avg[t]=(damage[t][0]+damage[t][1])/2);
  const game=strength?assemblyGame():null;
  const strengthLife=strength&&game?strength*(game==='poe2'?2:0.5):0;
  const totalLife=directLife+strengthLife;
  const lifeValue=strength&&!game
    ?'Select game'
    :directLife||strength?'+'+fmt(totalLife,Number.isInteger(totalLife)?0:1):'0';
  return {damage,avg,totalAdded:sumOf(avg,TYPES),res,other,directLife,strength,strengthLife,lifePct,totalLife,lifeValue,game};
}
function assembleSlotHTML(slot){
  if(slot.group)return '';
  const item=assembleItems.find(i=>i.slot===slot.id);
  const content=item
    ?gearPieceHTML(item)
    :`<div class="gear-empty">Empty ${esc(slot.label)}</div>`;
  return `<section class="gear-slot ${slot.className}" aria-label="${esc(slot.label)}">${content}</section>`;
}
function gearPieceHTML(item){
  const name=item.tip.names[0]||item.name;
  const info=tipHTML({tip:item.tip,used:item.used,w:item.w,bare:true});
  return `<div class="gear-piece"><button type="button" class="gear-remove" data-assemble-remove="${item.id}" aria-label="Remove ${esc(name)}">×</button>${info}</div>`;
}
function assembleGroupHTML(slot){
  const items=assembleItems.filter(i=>i.slot===slot.id);
  if(!items.length)return '';
  const pieces=items.map(gearPieceHTML).join('');
  return `<section class="gear-extra-group"><h3>${esc(slot.label)} <span>· ${items.length}</span></h3><div class="gear-extra-items ${slot.id==='misc'?'other-items':slot.id}">${pieces}</div></section>`;
}
function updateAssemble(){
  const total=assembleTotals(),lifeDetail=[];
  if(total.directLife)lifeDetail.push('+'+fmt(total.directLife,Number.isInteger(total.directLife)?0:1)+' flat Life');
  if(total.strength)lifeDetail.push(total.game
    ?'+'+fmt(total.strength)+' Strength → +'+fmt(total.strengthLife,Number.isInteger(total.strengthLife)?0:1)+' Life'
    :'+'+fmt(total.strength)+' Strength · select a game version to calculate its Life');
  if(total.lifePct)lifeDetail.push('+'+fmt(total.lifePct,Number.isInteger(total.lifePct)?0:1)+'% increased maximum Life');
  const resistance=TYPES.slice(1).map(t=>{
    const endgame=total.res[t]-60;
    return `<div class="assemble-res" style="--stat-color:${cv(t)}"><span>${NAMES[t]}</span><b>${fmt(endgame,Number.isInteger(endgame)?0:1)}%</b><small>${fmt(total.res[t],Number.isInteger(total.res[t])?0:1)}% from items − 60%</small></div>`;
  }).join('');
  const other=Object.values(total.other).filter(s=>s.value).map(s=>`<span>${esc(s.label)} +${fmt(s.value,Number.isInteger(s.value)?0:1)}${s.unit}</span>`).join('');
  const totalDamage=total.totalAdded?fmt(total.totalAdded,1):'0';
  const damageChart=total.totalAdded>0?split(total.avg,v=>fmt(v,1)):`<div class="assemble-empty"><div class="assemble-zero-donut"><svg viewBox="0 0 124 124" aria-hidden="true"><circle cx="62" cy="62" r="42" fill="none" stroke="#282c33" stroke-width="20"/></svg><div class="dc"><b>0</b><span>Added</span></div></div><span>No added damage found on equipped items.</span></div>`;
  const inventory=`<div class="gear-inventory"><div class="gear-board" role="group" aria-label="Equipped gear">${ASSEMBLE_SLOTS.map(assembleSlotHTML).join('')}</div><div class="gear-extras">${ASSEMBLE_SLOTS.filter(slot=>slot.group).map(assembleGroupHTML).join('')}</div></div>`;
  $('assembleResult').innerHTML=`${inventory}<div class="assemble-summary">
    <section class="assemble-card assemble-damage"><h3>Total Added Damage</h3><div class="assemble-total"><b>${totalDamage}</b><span>average per hit · type breakdown</span></div>${damageChart}</section>
    <section class="assemble-card"><h3>Total Resistances · Endgame −60%</h3><div class="assemble-res-grid">${resistance}</div><p class="assemble-note">Shown after the endgame penalty; values are not capped.</p></section>
    <section class="assemble-card"><h3>Total Added Life</h3><div class="assemble-total"><b>${esc(total.lifeValue)}</b><span>from equipped items</span></div><div class="assemble-life-detail">${lifeDetail.length?lifeDetail.map(x=>`<span class="assemble-note">${esc(x)}</span>`).join(''):'<span class="assemble-note">No Life modifiers found.</span>'}</div></section>
    ${other?`<section class="assemble-card" style="grid-column:1/-1"><h3>Other Defensive Stats</h3><div class="assemble-other">${other}</div></section>`:''}
  </div>`;
}
function addCompare(text,say){
  if(!/Item Class:|Rarity:/i.test(text)){say('warn','Unrecognized item text.');return}
  const items=parseItems(text);
  if(!items.length){say('warn','No readable item found.');return}
  const added=[];let full=false,issue='';
  items.forEach(it=>{
    if(cmpList.length>=CMAX){full=true;return}
    const problem=compareIssue(it);
    if(problem){issue=problem;return}
    cmpList.push(cmpPrep(it));added.push(it.name);
  });
  if(!added.length){say('warn',issue||'Compare limit: '+CMAX+' items.');return}
  $('paste').value='';
  say(full||issue?'warn':'ok','Added '+added.length+' item'+(added.length===1?'':'s')+'.'+(issue?' '+issue:full?' Compare limit reached; rest skipped.':''));
  update();
}

/* ---------- weapon ---------- */
let barW='0',barI='0',tab='W';
function updateWeapon(){
  const res=$('result');
  if(isEmpty(idsW)){
    clearErrors('');['aps','crit','critMulti'].forEach(k=>fieldMsg(k,'',''));
    res.innerHTML=tipHTML(pastedW)+SAMPLE_W+defensiveStats(pastedW);barW='0';lastBig.W=null;return;
  }
  const v=readRanges(''),aps=num('aps'),crit=num('crit');
  const cm=val('critMulti')===''?150:Number(val('critMulti'));
  const {errs,warns}=checkRanges('',v);
  let w=warns,ae='',aw='',ce='',cw='',me='',mw='';
  if(badIn('aps')||!isFinite(aps)||aps<=0)ae='Must be above 0.';
  else if(aps>LIM.W.aps[0])ae='Max '+LIM.W.aps[0]+' APS.';
  else if(aps>LIM.W.aps[1]){aw='High value; check.';w++}
  if(badIn('crit')||!isFinite(crit)||crit<0||crit>LIM.crit[0])ce='Use 0–100%.';
  else if(crit>LIM.crit[1]){cw='High value; check.';w++}
  if(badIn('critMulti')||!isFinite(cm)||cm<100)me='Min 100%.';
  else if(cm>LIM.cm[0])me='Max '+fmt(LIM.cm[0])+'%.';
  else if(cm>LIM.cm[1]){mw='High value; check.';w++}
  fieldMsg('aps',ae,aw);fieldMsg('crit',ce,cw);fieldMsg('critMulti',me,mw);
  if(Object.keys(errs).length||ae||ce||me){
    res.innerHTML=tipHTML(pastedW)+'<div class="problem">Correct highlighted fields.</div>'+defensiveStats(pastedW);
    barW='–';return;
  }
  const avg={};TYPES.forEach(t=>avg[t]=(v[t][0]+v[t][1])/2);
  const hit=sumOf(avg,TYPES);
  if(hit<=0){res.innerHTML=tipHTML(pastedW)+'<div class="problem">Enter damage values.</div>'+defensiveStats(pastedW);barW='0';return}
  const dps={};TYPES.forEach(t=>dps[t]=avg[t]*aps);
  const total=sumOf(dps,TYPES),pD=dps.physical,eD=sumOf(dps,ELEM),cD=dps.chaos;
  const mult=cm/100,factor=1+crit/100*(mult-1),critTotal=total*factor;
  const critsPerSec=aps*crit/100;
  const tl=[{label:'pDPS',value:fmt(pD,1),sub:'physical',stripe:'var(--phys)'},
            {label:'eDPS',value:fmt(eD,1),sub:'elemental',stripe:ELEM_STRIPE,extra:elemMini(dps)}];
  if(cD>0)tl.push({label:'cDPS',value:fmt(cD,1),sub:'chaos',stripe:'var(--chaos)'});
  tl.push({label:'With crits',value:fmt(critTotal,1),sub:'total, +'+fmt((factor-1)*100,1)+'%',stripe:'var(--gold)'});
  const crW=Math.max(0,Math.min(100,crit));
  const notice=w?'<div class="notice">Check amber values.</div>':'';
  res.innerHTML=tipHTML(pastedW)+dpsHead(pastedW,'Weapon DPS')+notice+`
    <div class="hero" style="--glow:${cv(dominant(dps))}">
      <div class="lbl">Total DPS</div>
      <div class="big" data-big="W" data-v="${total}">${fmt(total,1)}</div>
      ${stackBar(dps)}
    </div>
    ${tiles(tl)}
    <div class="sec">Damage split</div>
    ${split(dps,x=>fmt(x,1))}
    <div class="sec">Critical strikes</div>
    <div class="meter"><div class="mh"><span class="cl">Crit chance</span><span class="mtrack" role="img" aria-label="Crit chance ${fmt(crit,2)} percent"><span style="width:${crW}%"></span></span><b style="text-align:right">${fmt(crit,2)}%</b></div></div>
    <div class="cmp">
      <div class="cbar"><span class="cl">Normal hit</span><span class="mtrack"><span style="width:${(100/mult).toFixed(1)}%;background:var(--muted)"></span></span><b>${fmt(hit,1)}</b></div>
      <div class="cbar"><span class="cl">With crits</span><span class="mtrack"><span style="width:${(factor/mult*100).toFixed(1)}%;background:var(--gold-dim)"></span></span><b>${fmt(hit*factor,1)}</b></div>
      <div class="cbar"><span class="cl">Crit hit</span><span class="mtrack"><span style="width:100%"></span></span><b>${fmt(hit*mult,1)}</b></div>
    </div>
    <div class="chips">
      <span class="chip gain">+${fmt(critTotal-total,1)} DPS from crits</span>
      <span class="chip">${fmt(cm,0)}% multiplier</span>
      <span class="chip">${critsPerSec>0?'a crit every '+fmt(1/critsPerSec,1)+' s':'no crits'}</span>
    </div>`+defensiveStats(pastedW);
  animateBig('W');
  barW=fmt(total,1);
}

/* ---------- other item ---------- */
function updateItem(){
  const res=$('itemResult');
  if(isEmpty(idsI)){
    barI='0';clearErrors('i-');res.innerHTML=tipHTML(pastedI)+(pastedI?NODPS+offHTML(pastedI)+defensiveStats(pastedI):SAMPLE_I);lastBig.I=null;return;
  }
  const v=readRanges('i-'),{errs,warns}=checkRanges('i-',v);
  if(Object.keys(errs).length){res.innerHTML=tipHTML(pastedI)+'<div class="problem">Correct highlighted fields.</div>'+defensiveStats(pastedI);barI='–';return}
  const avg={};TYPES.forEach(t=>avg[t]=(v[t][0]+v[t][1])/2);
  const tAvg=sumOf(avg,TYPES);
  if(tAvg<=0){res.innerHTML=tipHTML(pastedI)+'<div class="problem">Enter damage values.</div>'+defensiveStats(pastedI);barI='0';return}
  const lo=TYPES.reduce((a,t)=>a+v[t][0],0),hi=TYPES.reduce((a,t)=>a+v[t][1],0);
  const eAvg=sumOf(avg,ELEM);
  const tl=[{label:'Physical',value:fmt(avg.physical,1),sub:'average',stripe:'var(--phys)'},
            {label:'Elemental',value:fmt(eAvg,1),sub:'average',stripe:ELEM_STRIPE,extra:elemMini(avg)}];
  if(avg.chaos>0)tl.push({label:'Chaos',value:fmt(avg.chaos,1),sub:'average',stripe:'var(--chaos)'});
  barI=fmt(tAvg,1);
  const notice=warns?'<div class="notice">Check amber values.</div>':'';
  res.innerHTML=tipHTML(pastedI)+dpsHead(pastedI,'Added damage')+notice+`
    <div class="hero" style="--glow:${cv(dominant(avg))}">
      <div class="lbl">Average damage added per hit</div>
      <div class="big" data-big="I" data-v="${tAvg}">${fmt(tAvg,1)}</div>
      ${stackBar(avg)}
    </div>
    <p class="hint" style="margin:12px 0 0">Ranges from ${fmt(lo,1)} to ${fmt(hi,1)} before increased and more modifiers.</p>
    ${tiles(tl)}
    <div class="sec">Average damage by type</div>
    ${split(avg,x=>fmt(x,1))}`+offHTML(pastedI)+defensiveStats(pastedI);
  animateBig('I');
}

function paintBar(){
  $('barDps').textContent=tab==='W'?barW:tab==='I'?barI:tab==='C'?cmpList.length+' / '+CMAX:assembleItems.length+' items';
  $('barLbl').textContent=tab==='W'?'Weapon DPS':tab==='I'?'Average damage added':tab==='C'?'Items compared':'Assembled items';
}
function setTab(t){
  if(!ORDER.includes(t))return;
  tab=t;
  document.querySelector('.cols').classList.toggle('wide',t==='C'||t==='A');
  document.body.classList.toggle('cmpmode',t==='C');
  document.body.classList.toggle('assemblemode',t==='A');
  ORDER.forEach(k=>{
    const on=(k===t);
    $('panel'+k).hidden=!on;$('res'+k).hidden=!on;
    $('tab'+k).setAttribute('aria-selected',on);$('tab'+k).tabIndex=on?0:-1;
  });
  paintBar();
  saveState();
}
function update(){updateWeapon();updateItem();updateCompare();if(ASSEMBLE_ENABLED)updateAssemble();paintBar();saveState()}

/* ---------- item text reader ---------- */

function strip(l){
  return l.replace(/\s*\((?:implicit|crafted|fractured|enchant|enchanted|corrupted|scourge)\)\s*$/i,'')
    .replace(/\s+[—–-]\s*Unscalable Value.*$/i,'')
    .replace(/\((?:\d+(?:\.\d+)?)[-–](?:\d+(?:\.\d+)?)\)/g,'')
    .replace(/\s+/g,' ').trim();
}
const ADDS=/^Adds (\d+(?:\.\d+)?) to (\d+(?:\.\d+)?) (Physical|Fire|Cold|Lightning|Chaos) Damage(?: (.*))?$/i;
function parseChunk(chunk){
  const lines=chunk.split(/\r?\n/).map(x=>x.trim()).filter(x=>x&&!/^-{4,}$/.test(x));
  if(!lines.length)return null;
  const isWeapon=/^Attacks per Second:/m.test(chunk)||/^Item Class:.*\b(?:Bows?|Crossbows?|Wands?|Staves|Quarterstaves|Spears?|Swords?|Axes?|Maces?|Daggers?|Claws?|Sceptres?|Fishing Rods?)\b/im.test(chunk);
  let name='Pasted item';
  const ri=lines.findIndex(l=>/^Rarity:/i.test(l));
  if(ri>=0){
    const nm=[],max=/Rare|Unique/i.test(lines[ri])?2:1;
    for(let i=ri+1;i<lines.length&&nm.length<max;i++){if(/:|%|^Adds /.test(lines[i]))break;nm.push(lines[i])}
    if(nm.length)name=nm.join(' · ');
  }
  const adds=[];
  lines.forEach(l=>{
    if(/^[A-Za-z' ]+:\s/.test(l)||/^\{/.test(l))return;
    const m=strip(l).match(ADDS);
    if(!m)return;
    adds.push({text:strip(l),type:m[3].toLowerCase(),min:+m[1],max:+m[2],tail:(m[4]||'').trim()});
  });
  if(isWeapon){
    const w={physical:[0,0],fire:[0,0],cold:[0,0],lightning:[0,0],chaos:[0,0],crit:0,aps:0,guessed:false};
    const added={};TYPES.forEach(t=>added[t]=[0,0]);
    adds.filter(a=>!/spells?/i.test(a.tail)&&!/\b(if|while|when|against|per|recently|for each)\b/i.test(a.tail)).forEach(a=>{
      added[a.type][0]+=a.min;added[a.type][1]+=a.max;
    });
    let m;
    if(m=chunk.match(/^Physical Damage:\s*(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/m))w.physical=[+m[1],+m[2]];
    if(m=chunk.match(/^Chaos Damage:\s*(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/m))w.chaos=[+m[1],+m[2]];
    const namedElem=new Set();
    ELEM.forEach(t=>{
      const label=NAMES[t];
      const re=new RegExp('^'+label+' Damage:\\s*(\\d+(?:\\.\\d+)?)\\s*-\\s*(\\d+(?:\\.\\d+)?)','im');
      const range=chunk.match(re);
      if(range){w[t]=[+range[1],+range[2]];namedElem.add(t)}
    });
    const el=chunk.match(/^Elemental Damage:\s*(.+)$/m);
    if(el){
      const ranges=[...el[1].matchAll(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/g)].map(x=>[+x[1],+x[2]]);
      const order=adds.filter(a=>ELEM.includes(a.type)&&!/spells?/i.test(a.tail)&&!/\b(if|while|when|against|per|recently|for each)\b/i.test(a.tail)).map(a=>a.type);
      let types=order;
      if(order.length!==ranges.length){
        if(namedElem.size)types=[];
        else{types=ELEM.slice(0,ranges.length);w.guessed=true}
      }
      ranges.forEach((r,i)=>{if(types[i]&&!namedElem.has(types[i]))w[types[i]]=r});
    }else{
      adds.filter(a=>ELEM.includes(a.type)&&!/spells?/i.test(a.tail)&&!/\b(if|while|when|against|per|recently|for each)\b/i.test(a.tail)).forEach(a=>{
        if(!namedElem.has(a.type)){w[a.type][0]+=a.min;w[a.type][1]+=a.max}
      });
    }
    if(m=chunk.match(/^Critical (?:Strike|Hit) Chance:\s*([\d.]+)%/m))w.crit=+m[1];
    if(m=chunk.match(/^Attacks per Second:\s*([\d.]+)/m))w.aps=+m[1];
    return {kind:'weapon',name,w,added,raw:chunk};
  }
  const sums={};TYPES.forEach(t=>sums[t]=[0,0]);
  const shown=adds.map(a=>{
    let skip='';
    if(/\bspells?\b/i.test(a.tail))skip='spell damage, not counted';
    else if(/\b(if|while|when|against|per|recently|for each)\b/i.test(a.tail))skip='conditional, not counted';
    if(!skip){sums[a.type][0]+=a.min;sums[a.type][1]+=a.max}
    const wt=a.tail.match(/\bwith (.+)$/i);
    return {text:a.text,skip,type:a.type,note:(!skip&&wt)?'only applies with '+wt[1]:''};
  });
  return {kind:'gear',name,sums,lines:shown,raw:chunk};
}
function parseItems(text){
  const chunks=/Item Class:/i.test(text)?text.split(/^(?=\s*Item Class:)/m).filter(c=>c.trim()):[text];
  return chunks.map(parseChunk).filter(Boolean);
}

function pasteItem(){
  const text=$('paste').value,say=notify;
  if(!text.trim()){say('warn','Paste an item first.');return}
  if(tab==='C'){addCompare(text,say);return}
  if(tab==='A'){addAssemble(text,say);return}
  const items=parseItems(text);
  const weapons=items.filter(i=>i.kind==='weapon'),gear=items.filter(i=>i.kind==='gear'&&i.lines.some(l=>!l.skip));
  if(!weapons.length&&!gear.length){
    const it=items[items.length-1];
    if(!/Item Class:|Rarity:/i.test(text)||!it||it.kind!=='gear'){say('warn','Unrecognized item text.');return}
    idsI.forEach(id=>$(id).value='');
    pastedI=makeTip(it);pastedI.nodps=true;
    $('paste').value='';setTab('I');
    say('ok','Loaded '+it.name+'. No supported added damage.');
    update();return;
  }
  const msgs=[];let guessed=false;
  if(weapons.length){
    const it=weapons[weapons.length-1];
    setRanges('',it.w);$('aps').value=it.w.aps||'';$('crit').value=it.w.crit||'';
    guessed=it.w.guessed;pastedW=makeTip(it);
    msgs.push('Weapon: '+it.name+(guessed?' (check damage types)':''));
  }
  if(gear.length){
    const g=gear[gear.length-1];
    setRanges('i-',g.sums);pastedI=makeTip(g);
    msgs.push('Other item: '+g.name);
    if(gear.length>1)msgs.push('Skipped '+(gear.length-1)+' item'+(gear.length>2?'s':''));
  }
  $('paste').value='';
  setTab(weapons.length?'W':'I');
  say(guessed||gear.length>1?'warn':'ok',msgs.join(' · '));
  update();
}

/* ---------- wiring ---------- */
function gameModeOptions(){return [...document.querySelectorAll('.game-option')]}
function focusGameModeOption(index){
  const options=gameModeOptions(),selected=options[(index+options.length)%options.length];
  options.forEach((option,i)=>option.tabIndex=i===(index+options.length)%options.length?0:-1);
  selected.focus();
}
function openGameModeMenu(){
  const menu=$('gameModeOptions'),button=$('gameModeButton'),options=gameModeOptions();
  menu.hidden=false;button.setAttribute('aria-expanded','true');
  focusGameModeOption(Math.max(0,options.findIndex(option=>option.dataset.value===$('gameMode').value)));
}
function closeGameModeMenu(returnFocus=false){
  $('gameModeOptions').hidden=true;
  $('gameModeButton').setAttribute('aria-expanded','false');
  if(returnFocus)$('gameModeButton').focus();
}
function chooseGameMode(option){
  if(!option)return;
  const value=option.dataset.value;
  $('gameMode').value=value;
  $('gameModeValue').textContent=option.textContent.trim();
  gameModeOptions().forEach(item=>{
    const selected=item===option;
    item.setAttribute('aria-selected',String(selected));
    item.tabIndex=selected?0:-1;
  });
  closeGameModeMenu(true);
  $('gameMode').dispatchEvent(new Event('change',{bubbles:true}));
}
$('gameModeButton').addEventListener('click',()=>{
  if($('gameModeButton').getAttribute('aria-expanded')==='true')closeGameModeMenu();
  else openGameModeMenu();
});
$('gameModeButton').addEventListener('keydown',e=>{
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();openGameModeMenu()}
});
$('gameModeOptions').addEventListener('click',e=>chooseGameMode(e.target.closest('.game-option')));
$('gameModeOptions').addEventListener('keydown',e=>{
  const option=e.target.closest('.game-option'),options=gameModeOptions(),index=options.indexOf(option);
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();focusGameModeOption(index+(e.key==='ArrowDown'?1:-1))}
  else if(e.key==='Home'){e.preventDefault();focusGameModeOption(0)}
  else if(e.key==='End'){e.preventDefault();focusGameModeOption(options.length-1)}
  else if(e.key==='Enter'||e.key===' '){e.preventDefault();chooseGameMode(option)}
  else if(e.key==='Escape'){e.preventDefault();closeGameModeMenu(true)}
  else if(e.key==='Tab')closeGameModeMenu();
});
idsW.forEach(id=>$(id).addEventListener('input',()=>{if(pastedW)pastedW.edited=true;update()}));
idsI.forEach(id=>$(id).addEventListener('input',()=>{if(pastedI)pastedI.edited=true;update()}));
$('btnPaste').addEventListener('click',pasteItem);
if(ASSEMBLE_ENABLED)$('addCustomMods').addEventListener('click',addCustomMods);
$('gameMode').addEventListener('change',update);
$('paste').addEventListener('input',saveState);
$('paste').addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();pasteItem()}});
$('clearW').addEventListener('click',()=>{idsW.forEach(id=>$(id).value='');pastedW=null;update()});
$('clearI').addEventListener('click',()=>{idsI.forEach(id=>$(id).value='');pastedI=null;update()});
const ORDER=ASSEMBLE_ENABLED?['W','I','C','A']:['W','I','C'];
if(ASSEMBLE_ENABLED)$('tabA').hidden=false;
ORDER.forEach((k,i)=>{
  $('tab'+k).addEventListener('click',()=>setTab(k));
  $('tab'+k).addEventListener('keydown',e=>{
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();const n=ORDER[(i+(e.key==='ArrowRight'?1:-1)+ORDER.length)%ORDER.length];setTab(n);$('tab'+n).focus()}
  });
});
$('clearC').addEventListener('click',()=>{cmpList=[];update()});
if(ASSEMBLE_ENABLED)$('clearA').addEventListener('click',()=>{assembleItems=[];nextAssemblyId=1;$('customMods').value='';update()});
$('cmpResult').addEventListener('click',e=>{const b=e.target.closest('[data-rm]');if(!b)return;cmpList.splice(+b.dataset.rm,1);update()});
if(ASSEMBLE_ENABLED)$('assembleResult').addEventListener('click',e=>{const b=e.target.closest('[data-assemble-remove]');if(!b)return;assembleItems=assembleItems.filter(i=>i.id!==+b.dataset.assembleRemove);update()});
$('snackbarDismiss').addEventListener('click',()=>{clearTimeout(snackbarTimer);$('snackbar').hidden=true});
$('bar').addEventListener('click',()=>{const el=$('res'+tab);try{el.scrollIntoView({behavior:reduce?'auto':'smooth',block:'start'})}catch(e){el.scrollIntoView()}});
document.addEventListener('click',e=>{
  if(!e.target.closest('.life-details'))document.querySelectorAll('.life-details[open]').forEach(details=>{details.open=false});
  if(!e.target.closest('.game-select'))closeGameModeMenu();
  const a=e.target.closest('[data-addc]');
  if(a){
    const info=a.dataset.addc==='W'?pastedW:pastedI;
    if(!info||!info.src){notify('warn','Import an item first.');return}
    if(cmpList.some(c=>c.raw===info.src.raw)){notify('info','Already in compare.');return}
    if(cmpList.length>=CMAX){notify('warn','Compare limit: '+CMAX+' items.');return}
    const issue=compareIssue(info.src);
    if(issue){notify('warn',issue);return}
    cmpList.push(cmpPrep(info.src));
    notify('ok','Added to compare.');
    update();return;
  }
  const b=e.target.closest('[data-sample]');if(!b)return;
  if(b.dataset.sample==='W'){
    pastedW=randomWeaponSample();
    setRanges('',pastedW.w);
    $('aps').value=pastedW.w.aps;$('crit').value=pastedW.w.crit;$('critMulti').value='';
  }else if(b.dataset.sample==='C'){
    cmpList=[];SAMPLE_RINGS.forEach(t=>parseItems(t).forEach(it=>cmpList.push(cmpPrep(it))));
  }else{
    pastedI=randomItemSample();
    setRanges('i-',pastedI.src.sums);
  }
  update();
});
restoreState();
setTab(tab);
update();
})();

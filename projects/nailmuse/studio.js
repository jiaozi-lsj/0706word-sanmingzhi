'use strict';
const $=id=>document.getElementById(id);
const fingers={thumb:'拇指',index:'食指',middle:'中指',ring:'无名指',pinky:'小指'};
const shapes={squoval:'方圆',almond:'杏仁',round:'圆形',square:'方形',oval:'椭圆',ballerina:'芭蕾'};
const lengths={short:'S 短',daily:'M 日常',long:'L 中长',extra:'XL 长'};
const finishes={jelly:'果冻透',solid:'纯色',cat:'月光猫眼',french:'微法式',ombre:'渐变',blush:'腮红',mirror:'魔镜粉',matte:'磨砂',glitter:'细闪'};
const decors={none:'无装饰',heart:'手绘爱心',flower:'五瓣花',line:'金属细线',pearl:'珍珠'};
const colors={'#873c51':'酒渍玫瑰','#be8090':'藕粉','#e4b4ba':'樱花乳','#a4424d':'莓果红','#65273e':'黑樱桃','#c99583':'奶茶杏','#966e5d':'榛果棕','#e9d8bf':'燕麦白','#a3b4a7':'鼠尾草','#96acc2':'雾蓝','#baafcc':'芋泥紫','#54515d':'石墨灰'};
const books=[
  {title:'酒渍玫瑰',en:'Rose Réserve',bg:'#f1e3e6',colors:['#873c51','#a4424d','#873c51','#be8090','#873c51'],effects:['jelly','jelly','solid','blush','jelly']},
  {title:'雾蓝鸳鸯猫眼',en:'Blue Hour',bg:'#e6ecf0',colors:['#96acc2','#e4b4ba','#96acc2','#baafcc','#e4b4ba'],effects:['cat','cat','cat','cat','cat']},
  {title:'燕麦微法式',en:'Crème de Lin',bg:'#f0e8da',colors:['#e9d8bf','#c99583','#e9d8bf','#e9d8bf','#c99583'],effects:['french','jelly','french','french','jelly']}
];
const initial=()=>({shape:'squoval',length:'daily',color:'#873c51',effect:'jelly',decor:'none',patch:null});
const handState=()=>({img:null,im:null,geometry:{},styles:Object.fromEntries(Object.keys(fingers).map(f=>[f,initial()])),sample:true,version:0,detecting:false});
const hands={left:handState(),right:handState()};
let active='left',finger='all',mode='design',tab='finish',compare=false,fit=false,full=false,drag=null,firstPoint=null;
let ref=null,refVersion=0,refFirst=null,refFinger='middle',referenceMarks={},viewMap=null,refMap=null,noticeTimer;
const current=()=>hands[active];
const handLabel=side=>side==='left'?'左手':'右手';
const selected=()=>finger==='all'?Object.keys(fingers):[finger];
const clone=v=>JSON.parse(JSON.stringify(v));
function notify(text){$('notice').textContent=text;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').textContent='',3400)}
function buttons(id,options,fn,markup){
  const parent=$(id);Object.entries(options).forEach(([key,label])=>{
    const b=document.createElement('button');b.dataset.value=key;b.title=label;b.setAttribute('aria-label',label);
    if(markup)markup(b,key,label);else b.textContent=label;
    b.onclick=()=>fn(key);parent.append(b);
  });
}
function mark(selector,value,field='value'){
  document.querySelectorAll(selector).forEach(b=>{const on=b.dataset[field]===value;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on))});
}
function sync(){
  const s=current().styles[finger==='all'?'middle':finger];
  mark('[data-hand]',active,'hand');mark('[data-mode]',mode,'mode');mark('[data-tab]',tab,'tab');mark('#fingers button',finger);
  for(const [id,value] of [['shapes',s.shape],['lengths',s.length],['colors',s.patch?'':s.color],['finishes',s.patch?'':s.effect],['decors',s.decor]])mark('#'+id+' button',value);
  $('colorName').textContent=s.patch?'取自参考图':colors[s.color];$('polish').style.background=s.patch?'#bd8f9e':s.color;
  $('recipe').textContent=[shapes[s.shape]+'甲',lengths[s.length],s.patch?'参考图纹样':finishes[s.effect],s.decor==='none'?'':decors[s.decor]].filter(Boolean).join(' · ');
  $('design').hidden=mode!=='design';$('transfer').hidden=mode!=='transfer';$('finishes').hidden=tab!=='finish';$('decors').hidden=tab!=='decor';
  $('stage').classList.toggle('adjusting',fit);$('calibrate').classList.toggle('active',fit);$('calibrate').textContent=fit?'✓　完成校准':'⌖　校准甲缘';
  $('compare').classList.toggle('active',compare);$('compare').textContent=compare?'◐　返回试戴':'◐　查看原图';
  const h=current();$('fitHint').hidden=!fit&&!h.detecting;
  $('fitHint').textContent=h.detecting?'正在定位手指，可以先手动校准。':h.geometry[finger]?'拖动圆点贴合甲缘，或选择另一根手指。':'为'+(fingers[finger]||'当前手指')+'点选'+(firstPoint?'甲根中心。':'甲尖中心，再点甲根中心。');
  $('export').disabled=!h.img;paint();
}
function change(prop,key){for(const f of selected()){const s=current().styles[f];s[prop]=key;if(prop==='effect'||prop==='color')s.patch=null}compare=false;fit=false;sync()}
function brush(ctx,hand){for(const f of Object.keys(fingers)){if(hand.geometry[f])NailPaint.draw(ctx,hand.im,hand.geometry[f],hand.styles[f]);}}
function mapping(w,h,iw,ih,cover=false,focus=.4){
  const scale=(cover?Math.max:Math.min)(w/iw,h/ih);
  return {scale,x:(w-iw*scale)/2,y:(h-ih*scale)*focus};
}
function contextFor(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(devicePixelRatio||1,2);
  if(!w||!h)return null;
  if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}
  const ctx=canvas.getContext('2d');ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);return {ctx,w,h};
}
function paint(){
  const canvas=$('view'),v=contextFor(canvas),hand=current();if(!v||!hand.img)return;
  const {ctx,w,h}=v,iw=hand.im.width,ih=hand.im.height;
  viewMap=mapping(w,h,iw,ih,!full&&hand.sample,.32);
  if(!hand.sample&&full){
    const pts=Object.values(hand.geometry).flat(),cx=pts.length?pts.reduce((s,p)=>s+p[0],0)/pts.length:iw/2,cy=pts.length?pts.reduce((s,p)=>s+p[1],0)/pts.length:ih/2;
    viewMap.scale*=1.45;viewMap.x=w/2-cx*viewMap.scale;viewMap.y=h/2-cy*viewMap.scale;
  }
  // Keep the top and bottom nail in view even on a very wide desktop.
  if(!full&&hand.sample){const coords=Object.values(hand.geometry).flat(),ys=coords.map(p=>p[1]);if(ys.length){const y0=Math.min(...ys)-75,y1=Math.max(...ys)+95;
    viewMap.scale=Math.min(viewMap.scale,h/(y1-y0));viewMap.x=(w-iw*viewMap.scale)/2;viewMap.y=Math.min(0,Math.max(h-ih*viewMap.scale,-y0*viewMap.scale));}}
  ctx.save();ctx.translate(viewMap.x,viewMap.y);ctx.scale(viewMap.scale,viewMap.scale);ctx.drawImage(hand.img,0,0);
  if(!compare&&!fit)brush(ctx,hand);
  if(fit){if(hand.geometry[finger])guides(ctx,hand.geometry[finger],viewMap.scale,true);if(firstPoint)dot(ctx,firstPoint,5/viewMap.scale);}
  ctx.restore();
}
function dot(ctx,p,r){ctx.beginPath();ctx.arc(...p,r,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill();ctx.strokeStyle='#8c3756';ctx.stroke()}
function guides(ctx,points,scale,handles){ctx.strokeStyle='#9c3457';ctx.lineWidth=1.5/scale;ctx.setLineDash([4/scale,3/scale]);ctx.stroke(NailPaint.curve(points));ctx.setLineDash([]);if(handles)points.forEach(p=>dot(ctx,p,4.4/scale));}
function imagePoint(canvas,e,map){
  const b=canvas.getBoundingClientRect();return [(e.clientX-b.left-map.x)/map.scale,(e.clientY-b.top-map.y)/map.scale];
}
const inside=(p,im)=>p[0]>=0&&p[0]<im.width&&p[1]>=0&&p[1]<im.height;
function editFit(on){fit=on;firstPoint=null;drag=null;compare=false;if(on&&finger==='all')finger='middle';sync()}
const view=$('view');
view.onpointerdown=e=>{
  if(!fit||!viewMap)return;const p=imagePoint(view,e,viewMap),hand=current();if(!inside(p,hand.im))return;
  hand.version++;hand.detecting=false;
  const pts=hand.geometry[finger];
  if(!pts){
    if(!firstPoint)firstPoint=p;
    else if(Math.hypot(p[0]-firstPoint[0],p[1]-firstPoint[1])*viewMap.scale>7){hand.geometry[finger]=NailPaint.axisPoints(firstPoint,p);firstPoint=null}
    sync();return;
  }
  const distances=pts.map(q=>Math.hypot(q[0]-p[0],q[1]-p[1]));
  const idx=distances.indexOf(Math.min(...distances));if(distances[idx]*viewMap.scale>16)return;
  drag={idx,id:e.pointerId};view.setPointerCapture(e.pointerId);
};
view.onpointermove=e=>{if(!drag||drag.id!==e.pointerId)return;const p=imagePoint(view,e,viewMap);if(inside(p,current().im)){current().geometry[finger][drag.idx]=p;paint()}};
view.onpointerup=view.onpointercancel=()=>{drag=null};
async function imageFrom(src){
  const img=new Image();img.src=src;await img.decode();return img;
}
async function fileImage(file){
  const url=URL.createObjectURL(file);try{
    let img=await imageFrom(url);
    const ratio=Math.min(1,1800/Math.max(img.naturalWidth,img.naturalHeight));
    if(ratio<1){const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*ratio));c.height=Math.max(1,Math.round(img.naturalHeight*ratio));c.getContext('2d').drawImage(img,0,0,c.width,c.height);img=await imageFrom(c.toDataURL('image/jpeg',.96))}
    return img;
  }finally{URL.revokeObjectURL(url)}
}
async function autoPoints(img){
  let timer;try{
    const result=await Promise.race([window.NailMuseAI.analyze(img),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),20000)})]);
    if(!result.landmarks?.length)throw Error('no hand');
    return NailPaint.fromLandmarks(result.landmarks[0],img.naturalWidth,img.naturalHeight);
  }finally{clearTimeout(timer)}
}
async function loadHand(side,file){
  const hand=hands[side],version=++hand.version;
  try{
    const img=file?await fileImage(file):await imageFrom('./assets/hand-'+side+'-nude.png');
    if(hand.version!==version)return;
    Object.assign(hand,{img,im:NailPaint.pixels(img),sample:!file,geometry:file?{}:clone(sampleContours[side]),detecting:Boolean(file)});
    if(active===side){firstPoint=null;drag=null;sync()}if(!file)return;
    try{const points=await autoPoints(img);if(hand.version!==version)return;hand.geometry=points;}
    catch{if(hand.version!==version)return;if(active===side)notify('请在照片上点选甲尖与甲根来定位。')}
    hand.detecting=false;if(active===side){editFit(true);}
  }catch{if(hand.version===version){hand.detecting=false;notify('无法读取这张图片，请选择 JPG、PNG 或 WebP 照片。');sync()}}
}
function switchHand(side){active=side;finger='all';fit=false;firstPoint=null;drag=null;compare=false;full=false;sync()}
function renderRef(){
  if(!ref)return;const v=contextFor($('refCanvas'));if(!v)return;
  refMap=mapping(v.w,v.h,ref.im.width,ref.im.height,false,.5);const {ctx}=v;
  ctx.save();ctx.translate(refMap.x,refMap.y);ctx.scale(refMap.scale,refMap.scale);ctx.drawImage(ref.img,0,0);
  if(referenceMarks[refFinger])guides(ctx,referenceMarks[refFinger],refMap.scale,false);
  if(refFirst)dot(ctx,refFirst,4/refMap.scale);ctx.restore();
  const count=Object.keys(referenceMarks).length;$('applyRef').disabled=!count;
  $('refHint').textContent=refFirst?'再点这枚指甲的甲根。':referenceMarks[refFinger]?'已选中'+fingers[refFinger]+'。可调宽度或重新标点。':ref.loading?'正在定位，也可以直接点甲尖开始取样。':'在参考图上点甲尖，再点甲根。';
  $('applyRef').textContent=count===1?'将这枚纹样套用到选中手指':count?'套用已取样的 '+count+' 枚纹样':'套用到当前手';
}
$('refFile').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;const seq=++refVersion;
  try{const img=await fileImage(file);if(seq!==refVersion)return;ref={img,im:NailPaint.pixels(img),loading:true};referenceMarks={};refFirst=null;$('refEditor').hidden=false;renderRef();
    try{const points=await autoPoints(img);if(seq!==refVersion)return;referenceMarks=points;}
    catch{if(seq!==refVersion)return;}
    ref.loading=false;renderRef();
  }catch{notify('无法读取参考图，请尝试 JPG 或 PNG。')}
};
function manualRef(){refVersion++;ref.loading=false}
$('refCanvas').onpointerdown=e=>{
  if(!ref||!refMap)return;const p=imagePoint($('refCanvas'),e,refMap);if(!inside(p,ref.im))return;manualRef();
  if(!refFirst){refFirst=p;delete referenceMarks[refFinger]}
  else if(Math.hypot(refFirst[0]-p[0],refFirst[1]-p[1])*refMap.scale>5){referenceMarks[refFinger]=NailPaint.axisPoints(refFirst,p,+$('refWidth').value/100);refFirst=null}renderRef();
};
$('refWidth').oninput=()=>{const p=referenceMarks[refFinger];if(p)referenceMarks[refFinger]=NailPaint.axisPoints(p[0],p[4],+$('refWidth').value/100);renderRef()};
$('refReset').onclick=()=>{manualRef();delete referenceMarks[refFinger];refFirst=null;renderRef()};
$('refFinger').onchange=e=>{refFinger=e.target.value;refFirst=null;const p=referenceMarks[refFinger];if(p){const f=NailPaint.frame(p);$('refWidth').value=Math.round(100*f.w/f.h)}renderRef()};
$('applyRef').onclick=()=>{
  const keys=Object.keys(referenceMarks);if(!keys.length)return;
  const targets=keys.length===1?selected():selected().filter(f=>referenceMarks[f]);
  if(!targets.length){notify('请选择已有取样的手指，或切换为全手。');return}
  for(const f of targets){const pts=referenceMarks[keys.length===1?keys[0]:f];const s=current().styles[f];s.patch=NailPaint.referencePatch(ref.im,pts);s.effect='solid';s.decor='none'}
  fit=false;compare=false;sync();notify('已将参考图纹样套用到'+handLabel(active)+'的 '+targets.length+' 枚指甲');
};
buttons('fingers',{all:'全手',...fingers},f=>{if(f==='all'&&fit)fit=false;finger=f;firstPoint=null;sync()});
buttons('shapes',shapes,k=>change('shape',k),(b,k,label)=>{const tip=document.createElement('i');tip.className='tip '+k;b.append(tip,label)});
buttons('lengths',lengths,k=>change('length',k));buttons('colors',colors,k=>change('color',k),(b,k)=>b.style.setProperty('--c',k));
buttons('finishes',finishes,k=>change('effect',k));buttons('decors',decors,k=>change('decor',k));
document.querySelectorAll('[data-hand]').forEach(b=>b.onclick=()=>switchHand(b.dataset.hand));
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;sync();renderRef()});
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;sync()});
Object.entries(fingers).forEach(([k,label])=>$('refFinger').add(new Option(label,k)));$('refFinger').value=refFinger;
$('calibrate').onclick=()=>editFit(!fit);$('compare').onclick=()=>{fit=false;compare=!compare;sync()};
$('zoom').onclick=()=>{full=!full;paint()};
$('reset').onclick=()=>{selected().forEach(f=>current().styles[f]=initial());fit=false;compare=false;sync()};
$('upload').onclick=()=>$('uploadDialog').showModal();$('closeDialog').onclick=()=>$('uploadDialog').close();
$('restore').onclick=()=>{$('uploadDialog').close();switchHand(active);loadHand(active,null)};
document.querySelectorAll('[data-upload]').forEach(input=>input.onchange=()=>{const file=input.files[0];input.value='';if(!file)return;$('uploadDialog').close();switchHand(input.dataset.upload);loadHand(active,file)});
$('export').onclick=()=>{
  const side=active,hand=hands[side];if(!hand.img)return;
  const c=document.createElement('canvas');c.width=hand.im.width;c.height=hand.im.height;const ctx=c.getContext('2d');ctx.drawImage(hand.img,0,0);brush(ctx,hand);
  c.toBlob(blob=>{if(!blob){notify('导出失败，请重试。');return}const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Nailmuse-'+handLabel(side)+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);notify('效果图已导出')},'image/png');
};
books.forEach(book=>{
  const b=document.createElement('button');b.className='look';b.style.setProperty('--bg',book.bg);const label=document.createElement('div'),small=document.createElement('small'),title=document.createElement('b'),set=document.createElement('span');set.className='set';small.textContent=book.en;title.textContent=book.title;label.append(small,title);
  book.colors.forEach(c=>{const nail=document.createElement('i');nail.style.background='linear-gradient(115deg,'+c+' 8%,color-mix(in srgb,'+c+',white 53%) 43%,'+c+' 66%)';set.append(nail)});
  b.append(label,set);b.onclick=()=>{Object.keys(fingers).forEach((f,i)=>current().styles[f]={...initial(),color:book.colors[i],effect:book.effects[i]});finger='all';mode='design';fit=false;compare=false;sync();$('studio').scrollIntoView({behavior:'smooth'});notify('已试戴「'+book.title+'」')};$('looks').append(b);
});
new ResizeObserver(()=>{paint();renderRef()}).observe($('stage'));
sync();loadHand('left',null);loadHand('right',null);

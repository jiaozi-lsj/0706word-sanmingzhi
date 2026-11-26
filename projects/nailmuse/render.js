/* Work in the photograph's coordinate system. The local y axis runs from the tip to the cuticle. */
const NailPaint = (() => {
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const mix = (a,b,t) => a+(b-a)*t;
  function frame(points) {
    const [x,y]=points[0], [bx,by]=points[4];
    const h=Math.max(1,Math.hypot(bx-x,by-y)), dx=(bx-x)/h,dy=(by-y)/h;
    const project=([px,py])=>[(px-x)*dy-(py-y)*dx,(px-x)*dx+(py-y)*dy];
    const local=points.map(project);
    const w=Math.max(1,...local.map(p=>p[0]))-Math.min(-1,...local.map(p=>p[0]));
    return {x,y,h,w,dx,dy,local};
  }
  function outline(points,style){
    const {x,y,dx,dy,h,local}=frame(points);
    const length={short:-.06,daily:0,long:.25,extra:.49}[style.length]||0;
    const taper={squoval:1,almond:.54,round:.82,square:1.07,oval:.76,ballerina:.72}[style.shape]||1;
    return local.map(([u,v],i)=>{
      const tip=clamp(1-v/(h*.64),0,1);
      u*=1+(taper-1)*tip;
      v-=h*length*tip;
      if(i===1||i===7){if(style.shape==='almond')v+=h*.09; if(style.shape==='square'||style.shape==='ballerina')v-=h*.035}
      return [x+dy*u+dx*v,y-dx*u+dy*v];
    });
  }
  function curve(points) {
    const p=new Path2D(), n=points.length;
    p.moveTo(...points[0]);
    for(let i=0;i<n;i++){
      const a=points[(i+n-1)%n],b=points[i],c=points[(i+1)%n],d=points[(i+2)%n];
      p.bezierCurveTo(b[0]+(c[0]-a[0])/6,b[1]+(c[1]-a[1])/6,c[0]-(d[0]-b[0])/6,c[1]-(d[1]-b[1])/6,...c);
    }p.closePath();return p;
  }
  function pixels(img){
    const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
    const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);
    return ctx.getImageData(0,0,c.width,c.height);
  }
  function read(im,x,y){
    const i=(clamp(Math.round(y),0,im.height-1)*im.width+clamp(Math.round(x),0,im.width-1))*4;
    return [im.data[i],im.data[i+1],im.data[i+2]];
  }
  function axisPoints(tip,base,widthRatio=.58){
    const dx=base[0]-tip[0],dy=base[1]-tip[1];
    return [[0,0],[.36,.1],[.5,.48],[.42,.85],[0,1],[-.42,.85],[-.5,.48],[-.36,.1]].map(([u,v])=>[tip[0]+dx*v+dy*u*widthRatio,tip[1]+dy*v-dx*u*widthRatio]);
  }
  function fromLandmarks(lm,width,height){
    const result={};Object.entries({thumb:4,index:8,middle:12,ring:16,pinky:20}).forEach(([k,n])=>{
      const x=lm[n].x*width,y=lm[n].y*height,dx=x-lm[n-1].x*width,dy=y-lm[n-1].y*height;
      result[k]=axisPoints([x+dx*.25,y+dy*.25],[x-dx*.55,y-dy*.55],k==='thumb'?.66:.57);
    });return result;
  }
  // Map a reference nail to a normalized rectangle, staying inside both sidewalls at each row.
  function referencePatch(im,points){
    const f=frame(points),w=80,h=100,data=new Uint8ClampedArray(w*h*3);
    const edge=(side,v)=>{
      for(let i=1;i<side.length;i++){const [a,b]=[side[i-1],side[i]];if(v<=b[1])return mix(a[0],b[0],clamp((v-a[1])/(b[1]-a[1]||1),0,1));}return 0;
    };
    const left=[0,7,6,5,4].map(i=>f.local[i]),right=[0,1,2,3,4].map(i=>f.local[i]);
    for(let j=0;j<h;j++){const v=f.h*(.055+.89*j/(h-1)),a=edge(left,v)*.94,b=edge(right,v)*.94;
      for(let i=0;i<w;i++){const u=mix(a,b,i/(w-1));data.set(read(im,f.x+f.dy*u+f.dx*v,f.y-f.dx*u+f.dy*v),(j*w+i)*3);}
    }
    return {w,h,data};
  }
  function draw(ctx,im,raw,style){
    const points=outline(raw,style),f=frame(points),base=frame(raw);
    const tex=document.createElement('canvas'), tw=96,th=128;tex.width=tw;tex.height=th;
    const tx=tex.getContext('2d'),buf=tx.createImageData(tw,th),color=style.color.match(/\w\w/g).map(s=>parseInt(s,16));
    const lum=p=>p[0]*.25+p[1]*.62+p[2]*.13;
    const mid=lum(read(im,base.x+base.dx*base.h*.58,base.y+base.dy*base.h*.58));
    const patch=style.patch;
    for(let j=0;j<th;j++)for(let i=0;i<tw;i++){
      const u=(i+.5)/tw*1.3-.65,v=(j+.5)/th*1.12-.06;
      const off=(j*tw+i)*4;
      const surface=read(im,base.x+base.dy*u*base.w+base.dx*clamp(v,.05,.96)*base.h,base.y-base.dx*u*base.w+base.dy*clamp(v,.05,.96)*base.h);
      const delta=clamp((lum(surface)-mid)/110,-.48,.61);
      let pigment=color,coverage=.91;
      const effect=style.effect;
      if(patch){
        const px=clamp(Math.round((u+.5)*(patch.w-1)),0,patch.w-1),py=clamp(Math.round(v*(patch.h-1)),0,patch.h-1),idx=(py*patch.w+px)*3;
        pigment=patch.data.subarray(idx,idx+3);coverage=.97;
      }else if(effect==='jelly')coverage=.51;
      else if(effect==='ombre')coverage=clamp(1.05-v*.83,.18,.96);
      else if(effect==='french')coverage=v<.23-u*u*.58?.96:.13;
      else if(effect==='blush')coverage=.14+.78*Math.exp(-u*u*11-(v-.5)**2*10);
      const band=effect==='cat'?.53*Math.exp(-((u+.20-v*.48)**2)*26):0;
      const mirror=effect==='mirror'?.43*Math.cos((u+.3)*14+v*1.4):0;
      const glitter=effect==='glitter'&&Math.sin(i*127.1+j*311.7)*43758.5453%1>.974?.40:0;
      const soft=effect==='matte'?.15:.34;
      const reflection=effect==='matte'||patch?0:.12*Math.exp(-((u+.21-.08*v)**2)*190-((v-.36)**2)*12);
      const glint=clamp(Math.max(delta,0)*soft+band+Math.max(mirror,0)+glitter+reflection,0,.87);
      for(let k=0;k<3;k++){
        const coated=pigment[k]*(1+delta*.62+Math.min(mirror,0)-.22*u*u);
        buf.data[off+k]=mix(mix(surface[k],coated,coverage),255,glint);
      }buf.data[off+3]=255;
    }tx.putImageData(buf,0,0);
    ctx.save();ctx.clip(curve(points));ctx.transform(f.dy,-f.dx,f.dx,f.dy,f.x,f.y);
    ctx.drawImage(tex,-f.w*.65,-f.h*.06,f.w*1.3,f.h*1.12);
    if(style.decor!=='none'){
      const s=f.w*.26;ctx.save();ctx.translate(0,f.h*.55);ctx.scale(s,s);
      ctx.fillStyle=style.decor==='pearl'?'#fff2df':'#ffebdd';ctx.strokeStyle='#a77e61';ctx.lineWidth=.035;
      if(style.decor==='heart'){ctx.beginPath();ctx.moveTo(0,.65);ctx.bezierCurveTo(-1.6,-.4,-.55,-1.15,0,-.52);ctx.bezierCurveTo(.65,-1.2,1.46,-.3,0,.65);ctx.fill();ctx.stroke();}
      else if(style.decor==='flower'){for(let k=0;k<5;k++){ctx.rotate(Math.PI*2/5);ctx.beginPath();ctx.ellipse(0,-.46,.26,.46,0,0,7);ctx.fill();}ctx.fillStyle='#c6924d';ctx.beginPath();ctx.arc(0,0,.2,0,7);ctx.fill();}
      else if(style.decor==='line'){ctx.lineWidth=.13;ctx.beginPath();ctx.moveTo(-2,1.2);ctx.quadraticCurveTo(0,-1,2,-.7);ctx.stroke();}
      else{ctx.beginPath();ctx.arc(0,0,.46,0,7);ctx.fill();ctx.stroke();}ctx.restore();
    }ctx.restore();
  }
  return {frame,outline,curve,pixels,axisPoints,fromLandmarks,referencePatch,draw};
})();

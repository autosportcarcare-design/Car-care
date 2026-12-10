/* Photo studio: recolours the paint of real car photos in the browser.
   Same calls as the old 3D viewer: ready, setLook, setSplit, sweep, view, scratch.
   Each shot is a real photo of an orange car; the paint is found by its hue and
   re-tinted while the photo's own shading, reflections and highlights are kept. */

const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const sstep=(e0,e1,x)=>{const t=clamp((x-e0)/(e1-e0),0,1);return t*t*(3-2*t)};
function hex2hsl(hex){const n=parseInt(hex.slice(1),16),r=(n>>16&255)/255,g=(n>>8&255)/255,b=(n&255)/255;
  const mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2;let h=0,s=0;
  if(mx!==mn){const d=mx-mn;s=l>.5?d/(2-mx-mn):d/(mx+mn);h=mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4;h/=6}
  return[h,s,l]}
function h2r(p,q,t){if(t<0)t+=1;if(t>1)t-=1;return t<1/6?p+(q-p)*6*t:t<.5?q:t<2/3?p+(q-p)*(2/3-t)*6:p}

/* box blur of a Float32 plane (two passes, separable) */
export function blur(src,w,h,r){const tmp=new Float32Array(w*h),out=new Float32Array(w*h),d=2*r+1;
  for(let y=0;y<h;y++){let acc=0;const o=y*w;for(let x=-r;x<=r;x++)acc+=src[o+clamp(x,0,w-1)];
    for(let x=0;x<w;x++){tmp[o+x]=acc/d;acc+=src[o+clamp(x+r+1,0,w-1)]-src[o+clamp(x-r,0,w-1)]}}
  for(let x=0;x<w;x++){let acc=0;for(let y=-r;y<=r;y++)acc+=tmp[clamp(y,0,h-1)*w+x];
    for(let y=0;y<h;y++){out[y*w+x]=acc/d;acc+=tmp[clamp(y+r+1,0,h-1)*w+x]-tmp[clamp(y-r,0,h-1)*w+x]}}
  return out}

export function analyse(img,maxW,shot){
  const[hueLo,hueHi]=shot.hue,cr=shot.crop||[0,0,1,1],bx=shot.box||[0,0,1,1];
  const sw0=img.naturalWidth*(cr[2]-cr[0]),sh0=img.naturalHeight*(cr[3]-cr[1]);
  const w=Math.round(Math.min(maxW,sw0)),h=Math.round(sh0*w/sw0);
  const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});
  x.drawImage(img,img.naturalWidth*cr[0],img.naturalHeight*cr[1],sw0,sh0,0,0,w,h);
  /* the car's box, in this canvas's pixels; outside it nothing is recoloured */
  const bx0=(bx[0]-cr[0])/(cr[2]-cr[0])*w,bx1=(bx[2]-cr[0])/(cr[2]-cr[0])*w,by0=(bx[1]-cr[1])/(cr[3]-cr[1])*h,by1=(bx[3]-cr[1])/(cr[3]-cr[1])*h,fb=Math.max(4,w*.015);const id=x.getImageData(0,0,w,h),p=id.data,N=w*h;
  const H=new Float32Array(N),S=new Float32Array(N),L=new Float32Array(N),M=new Float32Array(N);
  const lo=hueLo/360,hi=hueHi/360,fe=6/360,boxed=!!shot.box;let sl=0,ss=0,sw=0;
  for(let i=0,j=0;i<N;i++,j+=4){const r=p[j]/255,g=p[j+1]/255,b=p[j+2]/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2;let hh=0,s=0;
    if(mx!==mn){const d=mx-mn;s=l>.5?d/(2-mx-mn):d/(mx+mn);hh=mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4;hh/=6}
    H[i]=hh;S[i]=s;L[i]=l;
    const hv=hh>.9?hh-1:hh,hw=sstep(lo-fe,lo,hv)*(1-sstep(hi,hi+fe,hv));
    const px=i%w,py=(i/w)|0,bw=boxed?sstep(bx0,bx0+fb,px)*(1-sstep(bx1-fb,bx1,px))*sstep(by0,by0+fb,py)*(1-sstep(by1-fb,by1,py)):1;
    let ex=1;if(shot.not)for(const q of shot.not){const qx0=(q[0]-cr[0])/(cr[2]-cr[0])*w,qx1=(q[2]-cr[0])/(cr[2]-cr[0])*w,qy0=(q[1]-cr[1])/(cr[3]-cr[1])*h,qy1=(q[3]-cr[1])/(cr[3]-cr[1])*h;if(px>qx0&&px<qx1&&py>qy0&&py<qy1)ex=0}
    const m=ex===0||bw<.001?0:hw*bw*(boxed?sstep(.05,.18,s)*sstep(.01,.04,l):sstep(.22,.42,s)*sstep(.04,.1,l))*(1-sstep(.86,.95,l));M[i]=boxed?Math.min(1,m*1.35):m;
    if(m>.6){sl+=l*m;ss+=s*m;sw+=m}}
  /* soften the mask so panel edges do not fringe */
  const Mb=blur(M,w,h,2);for(let i=0;i<N;i++)M[i]=Math.max(M[i],Math.min(1,Mb[i]*1.15));
  return{w,h,data:id,H,S,L,M,baseL:sw?sl/sw:.45,baseS:sw?ss/sw:.8}}

export function render(A,hex,fin){
  const{w,h,H,S,L,M,baseL,baseS}=A,N=w*h,[th,ts0,tl0]=hex2hsl(hex);
  const out=new ImageData(w,h),o=out.data,src=A.data.data;
  const tl=fin==='old'?Math.min(.7,tl0*.8+.2):tl0,ts=fin==='old'?ts0*.42:ts0;
  /* new lightness of the paint, shading and highlights kept */
  const NL=new Float32Array(N);
  for(let i=0;i<N;i++){if(M[i]<.003)continue;const l=L[i],k=l/baseL;
    let nl=k<=1?tl*Math.pow(k,1.08):tl+(l-baseL)*(1-tl)/(1-baseL);
    if(tl<.12)nl+=Math.max(0,l-baseL)*.35;               /* dark paints still show reflections */
    NL[i]=clamp(nl,0,1)}
  if(fin==='satin'||fin==='matte'||fin==='old'){
    const amt=fin==='satin'?.55:fin==='matte'?.8:.7,cap=fin==='satin'?.62:fin==='matte'?.5:.68,sl=fin==='satin'?.3:.15;
    const B=blur(NL,w,h,Math.max(3,Math.round(w/220)));
    for(let i=0;i<N;i++){if(M[i]<.003)continue;let v=NL[i]*(1-amt)+B[i]*amt;if(v>cap)v=cap+(v-cap)*sl;NL[i]=v}}
  for(let i=0,j=0;i<N;i++,j+=4){const m=M[i];
    if(m<.003){o[j]=src[j];o[j+1]=src[j+1];o[j+2]=src[j+2];o[j+3]=255;continue}
    let l=NL[i],s=clamp(ts*clamp(S[i]/baseS,.55,1.25),0,1);
    if(fin==='satin')s*=.92;else if(fin==='matte')s*=.85;
    if(fin==='old'){const n=Math.sin(i*.0137)*Math.sin((i%w)*.031)*.03;l=clamp(l+n,0,1)}
    /* bright speculars lose colour, like real clear coat */
    const spec=fin==='gloss'?sstep(Math.max(.8,baseL+.12),.985,L[i]):0;s*=1-spec;l=l*(1-spec*.5)+L[i]*spec*.5;
    let r,g,b;if(s<=0){r=g=b=l}else{const q=l<.5?l*(1+s):l+s-l*s,p=2*l-q;r=h2r(p,q,th+1/3);g=h2r(p,q,th);b=h2r(p,q,th-1/3)}
    o[j]=src[j]+(r*255-src[j])*m;o[j+1]=src[j+1]+(g*255-src[j+1])*m;o[j+2]=src[j+2]+(b*255-src[j+2])*m;o[j+3]=255}
  return out}

export function mountPhotoCar(host,{shots,color='#007BA7',finish='gloss',onReady,onError,onProgress}){
  const SM=innerWidth<760,maxW=SM?1000:1800;
  const mk=cls=>{const c=document.createElement('canvas');c.className=cls;c.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block';host.prepend(c);return c};
  const cB=mk('pcB'),cA=mk('pcA');cB.style.zIndex=1;cA.style.zIndex=0;
  const fx=mk('pcF');fx.style.zIndex=2;fx.style.pointerEvents='none';fx.style.transition='opacity 1.6s ease';
  let cur=null,A=null,looks={A:{color:null,finish},B:{color:null,finish}},split=null,ok=false,anim=0;const cache=new Map(),shotData=new Map();
  const loadImg=src=>new Promise((res,rej)=>{const i=new Image();i.decoding='async';i.onload=()=>res(i);i.onerror=rej;i.src=src});
  function frame(c,look){const key=cur+'|'+look.color+'|'+look.finish;let im=look.color?cache.get(key):A.data;
    if(!im){im=render(A,look.color,look.finish);cache.set(key,im);if(cache.size>24)cache.delete(cache.keys().next().value)}
    if(c.width!==A.w||c.height!==A.h){c.width=A.w;c.height=A.h}c.getContext('2d').putImageData(im,0,0)}
  function pos(c){const s=shots.find(x=>x.id===cur);c.style.objectPosition=s&&s.pos||'50% 50%'}
  function clip(){cB.style.clipPath=split==null?'inset(0 0 0 100%)':`inset(0 0 0 ${split*100}%)`}
  async function useShot(id){const s=shots.find(x=>x.id===id);if(!s)return;
    let d=shotData.get(id);
    if(!d){const img=await loadImg(SM&&s.srcM||s.src);d=analyse(img,maxW,s);shotData.set(id,d)}
    cur=id;A=d;[cA,cB,fx].forEach(pos);frame(cA,looks.A);frame(cB,looks.B);clip()}
  (async()=>{try{onProgress&&onProgress(.3);await useShot(shots[0].id);onProgress&&onProgress(1);ok=true;onReady&&onReady()}
    catch(e){console.error(e);onError&&onError(e)}
    /* warm the other shots in the background */
    for(const s of shots.slice(1))loadImg(SM&&s.srcM||s.src).catch(()=>{})})();
  return{
    ready:()=>ok,
    setLook(side,l){looks[side]={...looks[side],...l};if(ok)frame(side==='A'?cA:cB,looks[side])},
    setSplit(u){split=u;cancelAnimationFrame(anim);clip()},
    setTint(){},spin(){},
    async view(id){if(!ok)return;host.classList.add('pc-swap');await new Promise(r=>setTimeout(r,180));await useShot(id);host.classList.remove('pc-swap')},
    /* lay a new colour over the car from left to right, like film going on */
    sweep(look,{ms=1700,onFrame,onDone}={}){if(!ok)return;cancelAnimationFrame(anim);looks.B={...look};frame(cB,looks.B);
      const t0=performance.now();const step=t=>{const k=clamp((t-t0)/ms,0,1),e=k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2;
        cB.style.clipPath=`inset(0 ${(1-e)*100}% 0 0)`;onFrame&&onFrame(e);
        if(k<1)anim=requestAnimationFrame(step);else{looks.A={...look};frame(cA,looks.A);split=null;clip();onDone&&onDone()}};
      anim=requestAnimationFrame(step)},
    /* PPF self-heal: fine swirl scratches on the paint, then they fade away with heat */
    scratch(on){if(!ok)return;const c=fx;if(c.width!==A.w){c.width=A.w;c.height=A.h}const x=c.getContext('2d');
      if(!on){c.style.opacity=0;return}
      x.clearRect(0,0,A.w,A.h);x.globalCompositeOperation='source-over';x.lineCap='round';
      let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
      for(let n=0;n<220;n++){const cx=rnd()*A.w,cy=rnd()*A.h,r=20+rnd()*A.w*.12,a0=rnd()*6.28,len=.3+rnd()*1.1;
        x.strokeStyle=`rgba(255,255,255,${.18+rnd()*.35})`;x.lineWidth=.6+rnd()*1.1;x.beginPath();x.arc(cx,cy,r,a0,a0+len);x.stroke()}
      for(let n=0;n<14;n++){const x0=rnd()*A.w,y0=rnd()*A.h,dx=(rnd()-.5)*A.w*.35,dy=(rnd()-.5)*A.h*.12;
        x.strokeStyle='rgba(255,255,255,.6)';x.lineWidth=1.2+rnd();x.beginPath();x.moveTo(x0,y0);x.lineTo(x0+dx,y0+dy);x.stroke()}
      /* keep scratches on the paint only */
      const m=new ImageData(A.w,A.h);for(let i=0,j=0;i<A.M.length;i++,j+=4){m.data[j+3]=A.M[i]*255}
      const mc=document.createElement('canvas');mc.width=A.w;mc.height=A.h;mc.getContext('2d').putImageData(m,0,0);
      x.globalCompositeOperation='destination-in';x.drawImage(mc,0,0);x.globalCompositeOperation='source-over';
      c.style.transition='none';c.style.opacity=1;void c.offsetWidth;c.style.transition='opacity 1.8s ease'},
    heal(){fx.style.opacity=0}
  }}

/* the same data the recolouring needs, from any picture and a paint mask (0..1) */
export function fromImageData(id,M){const w=id.width,h=id.height,p=id.data,N=w*h;
  const H=new Float32Array(N),S=new Float32Array(N),L=new Float32Array(N);let sl=0,ss=0,sw=0;
  for(let i=0,j=0;i<N;i++,j+=4){const r=p[j]/255,g=p[j+1]/255,b=p[j+2]/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2;let hh=0,s=0;
    if(mx!==mn){const d=mx-mn;s=l>.5?d/(2-mx-mn):d/(mx+mn);hh=mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4;hh/=6}
    H[i]=hh;S[i]=s;L[i]=l;if(M[i]>.6){sl+=l;ss+=s;sw++}}
  /* the median-ish base: mean of the middle of the paint, not its highlights */
  return{w,h,data:id,H,S,L,M,baseL:sw?Math.min(.9,sl/sw):.5,baseS:sw?Math.max(.05,ss/sw):.5}}

/* "Build your car": a car configurator on real photos.
   Pick one of our cars or upload your own, then paint the full car or chosen panels,
   change the wheels, and add stripes, logos or text. Everything runs on the phone;
   every change can be undone, and Reset goes back to the start. */
import{analyse,render,fromImageData,blur}from'./photocar.js';

const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const sstep=(e0,e1,x)=>{const t=clamp((x-e0)/(e1-e0),0,1);return t*t*(3-2*t)};
function hsl(hex){const n=parseInt(hex.slice(1),16),r=(n>>16&255)/255,g=(n>>8&255)/255,b=(n&255)/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2;let h=0,s=0;
  if(mx!==mn){const d=mx-mn;s=l>.5?d/(2-mx-mn):d/(mx+mn);h=mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4;h/=6}return[h,s,l]}
function h2r(p,q,t){if(t<0)t+=1;if(t>1)t-=1;return t<1/6?p+(q-p)*6*t:t<.5?q:t<2/3?p+(q-p)*(2/3-t)*6:p}
function toRGB(h,s,l){if(s<=0)return[l,l,l];const q=l<.5?l*(1+s):l+s-l*s,p=2*l-q;return[h2r(p,q,h+1/3),h2r(p,q,h),h2r(p,q,h-1/3)]}
const loadImg=src=>new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=src});

export function mountConfig(stage,{onChange}={}){
  const SM=innerWidth<760,MAXW=SM?900:1300;
  const view=document.createElement('canvas');view.className='cv';stage.appendChild(view);
  const vx=view.getContext('2d',{willReadFrequently:true});
  let car=null,W=0,H=0,orig=null,A=null,PM={},S=null,S0=null,hist=[],fut=[],paintKey='',paintImg=null,showOrig=false,sel=-1,boxes=[];
  const IMG={};let imgN=0;
  /* upload mode: the customer taps the paint; masks are kept by version so undo works */
  let TM=[],G=null,SMOOTH=null,tol=.45,AT=null,atKey=-1;
  const clone=o=>JSON.parse(JSON.stringify(o));
  const changed=()=>{onChange&&onChange()};

  function commit(next){hist.push(clone(S));if(hist.length>60)hist.shift();fut=[];S=next;draw();changed()}
  const edit=f=>{const n=clone(S);f(n);commit(n)};

  async function load(def,file){
    let img;if(file){const url=URL.createObjectURL(file);try{img=await loadImg(url)}finally{URL.revokeObjectURL(url)}}else img=await loadImg(SM&&def.srcM?def.srcM:def.src);
    car=def?{...def,panels:def.panels.map(p=>Array.isArray(p)?{id:p[0],poly:p[3]}:p)}:{upload:true,panels:[],wheels:[]};
    const sc=Math.min(1,MAXW/img.naturalWidth);W=Math.round(img.naturalWidth*sc);H=Math.round(img.naturalHeight*sc);
    view.width=W;view.height=H;
    const c=document.createElement('canvas');c.width=W;c.height=H;const cx=c.getContext('2d',{willReadFrequently:true});cx.drawImage(img,0,0,W,H);orig=cx.getImageData(0,0,W,H);
    PM={};LO=null;paintKey='';TM=[new Float32Array(W*H)];AT=null;atKey=-1;
    if(car.upload){A=null;edges(c)}else{A=analyse(img,W,{hue:car.hue,box:car.box,not:car.not});labels()}
    S0={paint:{hex:null,fin:'gloss',scope:'full',panels:[],tm:0},wheel:{mode:'orig',hex:'#0A0A0A',fin:'gloss',img:null},wheels:clone(car.wheels||[]),decals:[]};
    S=clone(S0);hist=[];fut=[];sel=-1;draw();changed();return{w:W,h:H}}

  /* every paint pixel belongs to one panel: draw the panel outlines, then let the
     nearest panel take any paint the outlines missed */
  function labels(){const N=W*H,lab=new Int16Array(N).fill(-1),best=new Float32Array(N);
    const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true});
    car.panels.forEach((p,k)=>{x.clearRect(0,0,W,H);x.beginPath();p.poly.forEach(([px,py],i)=>{const X=px/100*W,Y=py/100*H;i?x.lineTo(X,Y):x.moveTo(X,Y)});x.closePath();x.fillStyle='#fff';x.fill();
      const d=x.getImageData(0,0,W,H).data;for(let i=0;i<N;i++){const a=d[i*4+3];if(a>best[i]){best[i]=a;lab[i]=k}}
      /* panels with no trim on them (a bonnet, a roof): the outline itself is the paint, so dark or mirror-like paint is not missed */
      if(car.polyPaint&&car.polyPaint.includes(p.id)){const r=new Float32Array(N);for(let i=0;i<N;i++)r[i]=d[i*4+3]/255;const rb=blur(r,W,H,2);for(let i=0;i<N;i++)if(rb[i]>A.M[i])A.M[i]=rb[i]}});
    const q=new Int32Array(N);let h=0,t=0;for(let i=0;i<N;i++)if(lab[i]>=0)q[t++]=i;
    while(h<t){const i=q[h++],xx=i%W;for(const j of[xx>0?i-1:-1,xx<W-1?i+1:-1,i-W,i+W]){if(j<0||j>=N||lab[j]>=0)continue;lab[j]=lab[i];q[t++]=j}}
    car.panels.forEach((p,k)=>{const m=new Float32Array(N);for(let i=0;i<N;i++)m[i]=lab[i]===k?1:0;PM[p.id]=blur(m,W,H,1)})}

  /* ---- upload mode: tap-to-select, as before, now with undo ---- */
  function edges(c){const p=orig.data,N=W*H,Y=new Float32Array(N);const sc=document.createElement('canvas');sc.width=W;sc.height=H;const sx=sc.getContext('2d',{willReadFrequently:true});sx.filter='blur(2px)';sx.drawImage(c,0,0);SMOOTH=sx.getImageData(0,0,W,H).data;
    for(let i=0;i<N;i++)Y[i]=.299*p[i*4]+.587*p[i*4+1]+.114*p[i*4+2];const Yb=blur(Y,W,H,1);G=new Float32Array(N);
    for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;G[i]=Math.hypot(Yb[i+1]-Yb[i-1],Yb[i+W]-Yb[i-W])}}
  function fill(px,py){const p=SMOOTH,N=W*H,seen=new Uint8Array(N),out=new Uint8Array(N);
    const lab=i=>{const r=p[i*4],g=p[i*4+1],b=p[i*4+2];return[.299*r+.587*g+.114*b,r-g,b-(r+g)/2]};
    const s0=py*W+px,S0c=lab(s0),local=5+tol*14,glob=26+tol*64,gT=18+tol*30,st=[s0];seen[s0]=1;let n=0;
    while(st.length){const i=st.pop(),a=lab(i);out[i]=1;n++;const x=i%W,y=(i/W)|0;
      for(const j of[x>0?i-1:-1,x<W-1?i+1:-1,y>0?i-W:-1,y<H-1?i+W:-1]){if(j<0||seen[j])continue;seen[j]=1;const b=lab(j);
        if(Math.abs(b[0]-a[0])+Math.hypot(b[1]-a[1],b[2]-a[2])*1.4<local&&Math.abs(b[0]-S0c[0])*.35+Math.hypot(b[1]-S0c[1],b[2]-S0c[2])<glob&&G[j]<gT)st.push(j)}}
    return{out,n}}
  function closeHoles(m){const r=Math.max(4,Math.round(W/160));let b=blur(m,W,H,r);for(let i=0;i<b.length;i++)b[i]=b[i]>.42?1:0;return blur(b,W,H,1)}
  function upA(){if(atKey!==S.paint.tm){atKey=S.paint.tm;const m=TM[S.paint.tm];AT=m.some(v=>v)?fromImageData(orig,closeHoles(m)):null}return AT}
  function pt(cx,cy){const r=view.getBoundingClientRect(),sc=Math.min(r.width/W,r.height/H),ox=(r.width-W*sc)/2,oy=(r.height-H*sc)/2;return[(cx-r.left-ox)/sc,(cy-r.top-oy)/sc]}
  function tap(cx,cy){if(!car||!car.upload)return 0;const[x,y]=pt(cx,cy).map(Math.round);if(x<0||y<0||x>=W||y>=H)return 0;
    const{out,n}=fill(x,y);if(n<40)return 0;if(n>W*H*.38)return -1;
    const m=TM[S.paint.tm].slice();for(let i=0;i<out.length;i++)if(out[i])m[i]=1;TM.push(m);edit(s=>{s.paint.tm=TM.length-1});return n}
  let wipeM=null;
  function wipe(cx,cy,phase){if(!car||!car.upload)return;if(phase==='start')wipeM=TM[S.paint.tm].slice();if(!wipeM)return;
    const[x,y]=pt(cx,cy),R=Math.max(10,W*.03);for(let yy=Math.max(0,y-R|0);yy<=Math.min(H-1,y+R|0);yy++)for(let xx=Math.max(0,x-R|0);xx<=Math.min(W-1,x+R|0);xx++)if((xx-x)**2+(yy-y)**2<=R*R)wipeM[yy*W+xx]=0;
    if(phase==='end'){TM.push(wipeM);wipeM=null;edit(s=>{s.paint.tm=TM.length-1})}else{vx.save();vx.globalCompositeOperation='destination-out';vx.beginPath();vx.arc(x,y,R,0,7);vx.fill();vx.restore()}}

  /* ---- drawing ---- */
  function paintLayer(){
    const key=JSON.stringify(S.paint)+(car.upload?'':'');if(key===paintKey&&paintImg)return paintImg;paintKey=key;
    const P=S.paint;let src=car.upload?upA():A;
    if(!P.hex||!src){paintImg=new ImageData(new Uint8ClampedArray(orig.data),W,H);return paintImg}
    if(!car.upload&&P.scope==='panels'){const M=new Float32Array(W*H);for(const id of P.panels){const m=PM[id];if(!m)continue;for(let i=0;i<M.length;i++)M[i]+=m[i]}
      for(let i=0;i<M.length;i++)M[i]=Math.min(1,M[i])*src.M[i];src={...src,M}}
    paintImg=render(src,P.hex,P.fin);return paintImg}

  function wheels(img){const w=S.wheel;if(w.mode==='orig'||!S.wheels.length)return;const d=img.data;
    if(w.mode==='color'){const[th,ts,tl]=hsl(w.hex),mat=w.fin==='matte'?.55:w.fin==='satin'?.3:0;
      for(const[cx,cy,rx,ry]of S.wheels){const X=cx/100*W,Y=cy/100*H,RX=rx/100*W,RY=ry/100*H;
        for(let y=Math.max(0,Y-RY|0);y<=Math.min(H-1,Y+RY|0);y++)for(let x=Math.max(0,X-RX|0);x<=Math.min(W-1,X+RX|0);x++){
          const e=((x-X)/RX)**2+((y-Y)/RY)**2;if(e>1)continue;const a=1-sstep(.86,1,e),j=(y*W+x)*4;
          const r=d[j]/255,g=d[j+1]/255,b=d[j+2]/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),L=(mx+mn)/2,Sx=mx===mn?0:(mx-mn)/(1-Math.abs(2*L-1));
          if(Sx>.42&&L>.12)continue;                           /* brake calipers keep their colour */
          const k=Math.pow(clamp((L-.03)/.55,0,1),.7),spec=sstep(.62,.95,L)*(1-mat);
          let nl=clamp(tl*(.18+1.05*k)+spec*.45,0,1),ns=ts*(1-spec*.8);if(mat)nl=nl*(1-mat*.35)+tl*mat*.35;
          const[R2,G2,B2]=toRGB(th,ns,nl);d[j]+=(R2*255-d[j])*a;d[j+1]+=(G2*255-d[j+1])*a;d[j+2]+=(B2*255-d[j+2])*a}}}}
  function wheelImgs(ctx){const w=S.wheel;if(w.mode!=='img'||!IMG[w.img])return;const im=IMG[w.img];
    for(const[cx,cy,rx,ry]of S.wheels){const X=cx/100*W,Y=cy/100*H,RX=rx/100*W,RY=ry/100*H;ctx.save();ctx.beginPath();ctx.ellipse(X,Y,RX*.98,RY*.98,0,0,7);ctx.clip();
      const s=Math.min(im.width,im.height);ctx.drawImage(im,(im.width-s)/2,(im.height-s)/2,s,s,X-RX,Y-RY,RX*2,RY*2);ctx.restore()}}

  function decalCanvas(){const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');boxes=[];
    S.decals.forEach((d,k)=>{x.save();
      if(d.t==='stripe'){x.fillStyle=d.hex;for(const poly of d.polys){x.beginPath();poly.forEach(([px,py],i)=>{const X=px/100*W,Y=py/100*H;i?x.lineTo(X,Y):x.moveTo(X,Y)});x.closePath();x.fill()}boxes[k]=null}
      else{const X=d.x/100*W,Y=d.y/100*H,sz=d.s/100*W;x.translate(X,Y);x.rotate(d.r*Math.PI/180);x.transform(1,d.k||0,0,1,0,0);
        let bw,bh;if(d.t==='img'&&IMG[d.img]){const im=IMG[d.img];bw=sz;bh=sz*im.height/im.width;x.drawImage(im,-bw/2,-bh/2,bw,bh)}
        else if(d.t==='text'){x.font=`${d.font==='script'?'italic 700':'900'} ${sz/Math.max(3,d.text.length)*1.7}px ${d.font==='script'?'Georgia,serif':'"Archivo",system-ui,sans-serif'}`;x.textAlign='center';x.textBaseline='middle';x.fillStyle=d.hex;x.fillText(d.text,0,0);bw=x.measureText(d.text).width;bh=sz/Math.max(3,d.text.length)*1.7}
        boxes[k]=bw?{X,Y,bw,bh,r:d.r}:null}
      x.restore()});return x.getImageData(0,0,W,H)}
  /* decals are printed film: they take the light and reflections of the panel under them,
     and stay on painted metal (not on glass, tyres or the road) */
  let LO=null;function decals(img){if(!S.decals.length)return;const D=decalCanvas().data,d=img.data;let src=car.upload?upA():A;
    if(!src){if(!LO){LO=new Float32Array(W*H);const p=orig.data;for(let i=0;i<LO.length;i++){const j=i*4,mx=Math.max(p[j],p[j+1],p[j+2]),mn=Math.min(p[j],p[j+1],p[j+2]);LO[i]=(mx+mn)/510}}src={M:new Float32Array(W*H).fill(1),L:LO,baseL:.5}}
    const M=src.M,L=src.L,bL=src.baseL;
    for(let i=0,j=0;i<M.length;i++,j+=4){const a0=D[j+3];if(!a0)continue;const a=a0/255*clamp(M[i]*1.15,0,1);if(a<.01)continue;
      const sh=clamp(Math.pow(L[i]/bL,.8),.42,1.4),sp=sstep(.78,.97,L[i])*.55;
      for(let c=0;c<3;c++){const v=clamp(D[j+c]*sh,0,255)*(1-sp)+255*sp;d[j+c]+=(v-d[j+c])*a}}}

  function draw(){if(!orig)return;if(showOrig){vx.putImageData(orig,0,0);return}
    const base=paintLayer(),img=new ImageData(new Uint8ClampedArray(base.data),W,H);wheels(img);decals(img);vx.putImageData(img,0,0);wheelImgs(vx);
    if(car.upload&&TM[S.paint.tm]&&!S.paint.hex&&TM[S.paint.tm].some(v=>v)){const m=TM[S.paint.tm],o=vx.getImageData(0,0,W,H),q=o.data;for(let i=0;i<m.length;i++)if(m[i]){const j=i*4;q[j]=q[j]*.55+255*.45;q[j+1]=q[j+1]*.55+45*.45;q[j+2]=q[j+2]*.55+149*.45}vx.putImageData(o,0,0)}
    if(sel>=0&&boxes[sel]){const b=boxes[sel];vx.save();vx.translate(b.X,b.Y);vx.rotate(b.r*Math.PI/180);vx.setLineDash([6,5]);vx.lineWidth=Math.max(1.5,W/500);vx.strokeStyle='#fff';vx.strokeRect(-b.bw/2-6,-b.bh/2-6,b.bw+12,b.bh+12);vx.restore()}
    if(S.wheels.length&&car.upload&&showWheelGuides){vx.save();vx.strokeStyle='#ff2d95';vx.lineWidth=2;vx.setLineDash([6,5]);for(const[cx,cy,rx,ry]of S.wheels){vx.beginPath();vx.ellipse(cx/100*W,cy/100*H,rx/100*W,ry/100*H,0,0,7);vx.stroke()}vx.restore()}}
  let showWheelGuides=false;

  /* ---- dragging decals (and wheels on an uploaded photo) ---- */
  function hit(cx,cy){const[x,y]=pt(cx,cy);for(let k=S.decals.length-1;k>=0;k--){const b=boxes[k];if(!b)continue;const a=-b.r*Math.PI/180,dx=x-b.X,dy=y-b.Y,rx=dx*Math.cos(a)-dy*Math.sin(a),ry=dx*Math.sin(a)+dy*Math.cos(a);if(Math.abs(rx)<b.bw/2+10&&Math.abs(ry)<b.bh/2+10)return k}return -1}
  let drag=null;
  function dragStart(cx,cy,what){const[x,y]=pt(cx,cy);if(what==='decal'){const k=hit(cx,cy);sel=k;if(k<0){draw();changed();return false}const d=S.decals[k];drag={k,ox:d.x-x/W*100,oy:d.y-y/H*100,pre:clone(S),what};draw();changed();return true}
    if(what==='wheel'){let best=-1,bd=1e9;S.wheels.forEach(([wx,wy],k)=>{const dd=(wx/100*W-x)**2+(wy/100*H-y)**2;if(dd<bd){bd=dd;best=k}});if(best<0)return false;const w=S.wheels[best];drag={k:best,ox:w[0]-x/W*100,oy:w[1]-y/H*100,pre:clone(S),what};selW=best;return true}return false}
  let selW=0;
  function dragMove(cx,cy){if(!drag)return;const[x,y]=pt(cx,cy),nx=clamp(x/W*100+drag.ox,0,100),ny=clamp(y/H*100+drag.oy,0,100);
    if(drag.what==='decal'){S.decals[drag.k].x=nx;S.decals[drag.k].y=ny}else{S.wheels[drag.k][0]=nx;S.wheels[drag.k][1]=ny}draw()}
  function dragEnd(){if(!drag)return;const moved=JSON.stringify(drag.pre)!==JSON.stringify(S);if(moved){hist.push(drag.pre);fut=[]}drag=null;changed()}

  async function addImage(file){const url=URL.createObjectURL(file),im=await loadImg(url);const id='i'+(++imgN);IMG[id]=im;return id}

  return{
    load,tap,wipe,dragStart,dragMove,dragEnd,addImage,
    get state(){return S},get car(){return car},get selected(){return sel},get selWheel(){return selW},
    has:()=>!!orig,selectedArea:()=>!!(car&&car.upload&&TM[S.paint.tm].some(v=>v)),
    edit,select(k){sel=k;draw();changed()},selectWheel(k){selW=k},
    setTolerance(v){tol=v},wheelGuides(v){showWheelGuides=v;draw()},
    /* live slider moves: one undo step per drag */
    live(f){if(!this._pre)this._pre=clone(S);f(S);draw()},liveEnd(){if(this._pre){if(JSON.stringify(this._pre)!==JSON.stringify(S)){hist.push(this._pre);fut=[]}this._pre=null;changed()}},
    canUndo:()=>hist.length>0,canRedo:()=>fut.length>0,
    undo(){if(!hist.length)return;fut.push(clone(S));S=hist.pop();sel=-1;draw();changed()},
    redo(){if(!fut.length)return;hist.push(clone(S));S=fut.pop();sel=-1;draw();changed()},
    reset(){if(!S0)return;if(JSON.stringify(S)!==JSON.stringify(S0)){hist.push(clone(S));fut=[]}S=clone(S0);sel=-1;draw();changed()},
    compare(v){showOrig=v;draw()},
    toBlob(){const s=sel;sel=-1;const g=showWheelGuides;showWheelGuides=false;draw();const p=new Promise(r=>view.toBlob(r,'image/jpeg',.9));sel=s;showWheelGuides=g;setTimeout(draw,50);return p}}
}

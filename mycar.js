/* "Try it on my car": the customer's own photo, recoloured in the browser.
   They tap the paint; a fill spreads across that panel (following its shading,
   stopping at edges); the chosen colour is laid over it. Nothing is uploaded. */
import{render,fromImageData,blur}from'./photocar.js';

export function mountMyCar(stage,{onChange}={}){
  const SM=innerWidth<760,MAXW=SM?1100:1500;
  const mk=(z,pe)=>{const c=document.createElement('canvas');c.style.cssText=`position:absolute;inset:0;width:100%;height:100%;object-fit:contain;z-index:${z};${pe?'':'pointer-events:none;'}`;stage.appendChild(c);return c};
  const cBase=mk(1),cNew=mk(2),cSel=mk(3,true);
  let W=0,H=0,orig=null,mask=null,A=null,look=null,split=null,hist=[],tol=.5,mode='add';
  const ctx=c=>c.getContext('2d',{willReadFrequently:true});

  function load(file){return new Promise((res,rej)=>{const url=URL.createObjectURL(file),img=new Image();
    img.onload=()=>{const sc=Math.min(1,MAXW/Math.max(img.naturalWidth,img.naturalHeight*1.3));W=Math.round(img.naturalWidth*sc);H=Math.round(img.naturalHeight*sc);
      [cBase,cNew,cSel].forEach(c=>{c.width=W;c.height=H});ctx(cBase).drawImage(img,0,0,W,H);orig=ctx(cBase).getImageData(0,0,W,H);
      mask=new Float32Array(W*H);hist=[];edges();A=null;look=null;ctx(cNew).clearRect(0,0,W,H);ctx(cSel).clearRect(0,0,W,H);setSplit(null);URL.revokeObjectURL(url);res({w:W,h:H})};
    img.onerror=()=>{URL.revokeObjectURL(url);rej(new Error('bad image'))};img.src=url})}

  /* strong edges (panel gaps, the car's outline) stop the fill */
  let G=null,SMOOTH=null;function edges(){const p=orig.data,Y=new Float32Array(W*H);
    /* a softened copy, so fine reflections do not break the fill */
    const sc=document.createElement('canvas');sc.width=W;sc.height=H;const sx=sc.getContext('2d',{willReadFrequently:true});sx.filter='blur(2px)';sx.drawImage(cBase,0,0);SMOOTH=sx.getImageData(0,0,W,H).data;for(let i=0;i<W*H;i++)Y[i]=.299*p[i*4]+.587*p[i*4+1]+.114*p[i*4+2];
    const Yb=blur(Y,W,H,1);G=new Float32Array(W*H);
    for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x,gx=Yb[i+1]-Yb[i-1],gy=Yb[i+W]-Yb[i-W];G[i]=Math.hypot(gx,gy)}}
  /* flood fill from a tap: each step may differ a little from its neighbour,
     and the whole region may not stray too far from the tapped colour */
  function fill(px,py){const p=SMOOTH,N=W*H,seen=new Uint8Array(N),out=new Uint8Array(N);
    const lab=i=>{const r=p[i*4],g=p[i*4+1],b=p[i*4+2];return[.299*r+.587*g+.114*b,r-g,b-(r+g)/2]};
    const s0=py*W+px,S0=lab(s0),local=5+tol*14,glob=26+tol*64,gT=18+tol*30;
    const st=[s0];seen[s0]=1;let n=0;
    while(st.length){const i=st.pop(),a=lab(i);out[i]=1;n++;const x=i%W,y=(i/W)|0;
      for(const j of[x>0?i-1:-1,x<W-1?i+1:-1,y>0?i-W:-1,y<H-1?i+W:-1]){if(j<0||seen[j])continue;seen[j]=1;const b=lab(j);
        const dl=Math.abs(b[0]-a[0]),dc=Math.hypot(b[1]-a[1],b[2]-a[2]),gl=Math.abs(b[0]-S0[0])*.35,gc=Math.hypot(b[1]-S0[1],b[2]-S0[2]);
        if(dl+dc*1.4<local&&gl+gc<glob&&G[j]<gT)st.push(j)}}
    return{out,n}}

  function closeHoles(m){/* fill small gaps (badges, dust, reflections) and soften the edge */
    const r=Math.max(4,Math.round(W/160));let b=blur(m,W,H,r);for(let i=0;i<b.length;i++)b[i]=b[i]>.42?1:0;b=blur(b,W,H,1);return b}

  function tap(cx,cy){if(!orig)return 0;const r=cSel.getBoundingClientRect(),sc=Math.min(r.width/W,r.height/H),ox=(r.width-W*sc)/2,oy=(r.height-H*sc)/2;
    const x=Math.round((cx-r.left-ox)/sc),y=Math.round((cy-r.top-oy)/sc);if(x<0||y<0||x>=W||y>=H)return 0;
    const{out,n}=fill(x,y);if(n<40)return 0;
    if(n>W*H*.38)return -1;          /* leaked into the background */
    hist.push(mask.slice());for(let i=0;i<out.length;i++)if(out[i])mask[i]=1;
    A=null;showSel();if(look){if(mask.some(v=>v))paint();else ctx(cNew).clearRect(0,0,W,H)}onChange&&onChange();return n}

  function showSel(){const x=ctx(cSel),im=x.createImageData(W,H),d=im.data;
    for(let i=0,j=0;i<mask.length;i++,j+=4)if(mask[i]){d[j]=255;d[j+1]=45;d[j+2]=149;d[j+3]=110}
    x.putImageData(im,0,0);cSel.style.transition='none';cSel.style.opacity=1;clearTimeout(showSel.t);
    showSel.t=setTimeout(()=>{cSel.style.transition='opacity .9s';cSel.style.opacity=look?0:.55},900)}

  function paint(){if(!orig||!look)return;if(!mask.some(v=>v))return;
    if(!A)A=fromImageData(orig,closeHoles(mask));ctx(cNew).putImageData(render(A,look.color,look.finish),0,0);cSel.style.opacity=0;setSplit(split)}

  function setSplit(u){split=u;cNew.style.clipPath=u==null?'none':`inset(0 0 0 ${u*100}%)`}

  return{
    load,tap,
    has:()=>!!orig,selected:()=>!!(mask&&mask.some(v=>v)),
    setLook(l){look=l;paint()},
    setTolerance(v){tol=v},setMode(m){mode=m},
    /* remove mode is a brush: drag over a spill to wipe it off the selection */
    eraseStart(){if(!orig)return;hist.push(mask.slice());cSel.style.transition='none';cSel.style.opacity=.55;clearTimeout(showSel.t)},
    erase(cx,cy){if(!orig)return;const r=cSel.getBoundingClientRect(),sc=Math.min(r.width/W,r.height/H),ox=(r.width-W*sc)/2,oy=(r.height-H*sc)/2;
      const x=(cx-r.left-ox)/sc,y=(cy-r.top-oy)/sc,R=Math.max(10,W*.03),x0=Math.max(0,x-R|0),x1=Math.min(W-1,x+R|0),y0=Math.max(0,y-R|0),y1=Math.min(H-1,y+R|0);
      const xc=ctx(cSel);
      for(let yy=y0;yy<=y1;yy++)for(let xx=x0;xx<=x1;xx++)if((xx-x)**2+(yy-y)**2<=R*R)mask[yy*W+xx]=0;
      xc.clearRect(x0,y0,x1-x0+1,y1-y0+1);const im=xc.createImageData(x1-x0+1,y1-y0+1);
      for(let yy=y0;yy<=y1;yy++)for(let xx=x0;xx<=x1;xx++)if(mask[yy*W+xx]){const k=((yy-y0)*(x1-x0+1)+(xx-x0))*4;im.data[k]=255;im.data[k+1]=45;im.data[k+2]=149;im.data[k+3]=110}
      xc.putImageData(im,x0,y0);
      /* wipe the new colour there at once, so the result shows while dragging */
      ctx(cNew).clearRect(x0,y0,x1-x0+1,y1-y0+1)},
    eraseEnd(){if(!orig)return;A=null;if(look){if(mask.some(v=>v))paint();else ctx(cNew).clearRect(0,0,W,H)}showSel();onChange&&onChange()},
    undo(){if(!hist.length)return;mask=hist.pop();A=null;showSel();if(look){if(mask.some(v=>v))paint();else ctx(cNew).clearRect(0,0,W,H)}onChange&&onChange()},
    clear(){if(!orig)return;mask=new Float32Array(W*H);hist=[];A=null;ctx(cNew).clearRect(0,0,W,H);ctx(cSel).clearRect(0,0,W,H);onChange&&onChange()},
    setSplit,
    /* the finished picture, before | after if split is on */
    toBlob(){const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.drawImage(cBase,0,0);
      if(look&&A){if(split==null)x.drawImage(cNew,0,0);else{const sx=Math.round(split*W);x.drawImage(cNew,sx,0,W-sx,H,sx,0,W-sx,H);x.fillStyle='#fff';x.fillRect(sx-1,0,2,H)}}
      return new Promise(r=>c.toBlob(r,'image/jpeg',.9))}
  }}

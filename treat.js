/* "The full treatment": one real car, worked on as you scroll.
   Wash (dirty -> clean), repaint (faded -> fresh), polish (swirls -> mirror),
   PPF (film goes on), then the handover. Every picture is a real photo; the
   dirt, fading and swirls are laid onto the paint in the browser. */
import{analyse,render}from'./photocar.js';

const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const loadImg=src=>new Promise((res,rej)=>{const i=new Image();i.decoding='async';i.onload=()=>res(i);i.onerror=rej;i.src=src});

/* smooth noise: a few random pixels drawn large with smoothing on */
function noise(w,h,cells,seed){let s=seed;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;
  const c=document.createElement('canvas');c.width=cells;c.height=Math.max(2,Math.round(cells*h/w));const x=c.getContext('2d'),id=x.createImageData(c.width,c.height);
  for(let i=0;i<id.data.length;i+=4){const v=rnd()*255;id.data[i]=id.data[i+1]=id.data[i+2]=v;id.data[i+3]=255}x.putImageData(id,0,0);
  const o=document.createElement('canvas');o.width=w;o.height=h;const ox=o.getContext('2d',{willReadFrequently:true});ox.imageSmoothingQuality='high';ox.drawImage(c,0,0,w,h);
  const d=ox.getImageData(0,0,w,h).data,out=new Float32Array(w*h);for(let i=0;i<out.length;i++)out[i]=d[i*4]/255;return out}

function toCanvas(id){const c=document.createElement('canvas');c.width=id.width;c.height=id.height;c.getContext('2d').putImageData(id,0,0);return c}

/* a real week of UAE driving: the paint colour still shows, but it is dull with dust,
   dotted with dried water spots on top, and grimy low on the sills and behind the wheels */
function dirty(A,box){const{w,h,M}=A,src=A.data.data,out=new ImageData(w,h),o=out.data;
  const n1=noise(w,h,26,11),n2=noise(w,h,120,23),n3=noise(w,h,420,37);
  const[bx0,by0,bx1,by1]=box;
  /* dried water spots: small soft rings, only on the upper panels */
  const spots=new Float32Array(w*h);let sd=91;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647;
  for(let k=0;k<Math.round(w*h/2600);k++){const cx=rnd()*w,cy=(by0+(by1-by0)*rnd()*.55)*h,r=1.2+rnd()*Math.max(2,w/420);
    for(let y=Math.max(0,cy-r-1|0);y<=Math.min(h-1,cy+r+1|0);y++)for(let x=Math.max(0,cx-r-1|0);x<=Math.min(w-1,cx+r+1|0);x++){
      const d=Math.hypot(x-cx,y-cy)/r;if(d<1.1)spots[y*w+x]=Math.max(spots[y*w+x],d>.65?.9:.35)}}
  for(let i=0,j=0;i<w*h;i++,j+=4){const m=M[i],r=src[j],g=src[j+1],b=src[j+2];
    if(m<.01){o[j]=r;o[j+1]=g;o[j+2]=b;o[j+3]=255;continue}
    const y=(i/w)|0,low=clamp((y/h-by0)/(by1-by0),0,1),l=.3*r+.59*g+.11*b;
    let R=r,G=g,B=b;
    /* thin dust film: a little grey, highlights lose their snap */
    const dust=.16+.14*n1[i]+.06*n2[i];R+=(l*.6+70-R)*dust;G+=(l*.6+66-G)*dust;B+=(l*.6+60-B)*dust;
    if(l>170){const k=(l-170)/85*.35;R-=(R-l*.85)*k;G-=(G-l*.85)*k;B-=(B-l*.85)*k}
    /* water spots catch the light */
    const sp=spots[i];if(sp){R+=(225-R)*sp*.35;G+=(222-G)*sp*.35;B+=(214-B)*sp*.35}
    /* road grime: lower third, heavier at the very bottom, sprayed and patchy */
    const gr=clamp((low-.62)/.38,0,1);const grime=gr*gr*clamp(.45+.55*n2[i]+.3*(n3[i]-.5),0,1)*.85;
    if(grime>0){R+=(72+18*n1[i]-R)*grime;G+=(64+14*n1[i]-G)*grime;B+=(54+10*n1[i]-B)*grime}
    o[j]=r+(R-r)*m;o[j+1]=g+(G-g)*m;o[j+2]=b+(B-b)*m;o[j+3]=255}
  return out}

/* sun damage where the sun hits: bonnet, roof and the tops of the wings go chalky and
   patchy; the sides keep most of their colour */
function faded(A,box){const{w,h,M}=A,src=A.data.data,out=new ImageData(w,h),o=out.data,n1=noise(w,h,16,71),n2=noise(w,h,140,83);
  const[bx0,by0,bx1,by1]=box;
  for(let i=0,j=0;i<w*h;i++,j+=4){const m=M[i],r=src[j],g=src[j+1],b=src[j+2];if(m<.01){o[j]=r;o[j+1]=g;o[j+2]=b;o[j+3]=255;continue}
    const y=(i/w)|0,top=1-clamp((y/h-by0)/((by1-by0)*.5),0,1),l=.3*r+.59*g+.11*b;
    const ox=clamp((top*.9+.25)*(.55+.6*n1[i])-.15,0,.85);          /* oxidation, patchy, mostly on top */
    let R=r+(l-r)*(.25+ox*.5),G=g+(l-g)*(.25+ox*.5),B=b+(l-b)*(.25+ox*.5);
    R+=(214-R)*ox*.42;G+=(196-G)*ox*.42;B+=(184-B)*ox*.42;
    if(top>.35&&n2[i]*n1[i]>.47){R=R*.85+22;G=G*.85+20;B=B*.85+19}  /* clear coat starting to flake */
    o[j]=r+(R-r)*m;o[j+1]=g+(G-g)*m;o[j+2]=b+(B-b)*m;o[j+3]=255}
  return out}

/* fine circular swirls and a few deeper scratches on a dulled panel */
function swirled(A,hex){const{w,h,M}=A,base=render(A,hex||'#e2621e','satin'),c=toCanvas(base),x=c.getContext('2d');
  const f=document.createElement('canvas');f.width=w;f.height=h;const fx=f.getContext('2d');fx.lineCap='round';
  let s=5;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;
  const cx0=w*.6,cy0=h*.2;            /* swirls circle a light source, like holograms from a bad machine polish */
  for(let n=0;n<1400;n++){const r=20+rnd()*Math.max(w,h)*.9,a0=rnd()*6.283,len=.04+rnd()*.12;
    fx.strokeStyle=`rgba(255,255,255,${.12+rnd()*.26})`;fx.lineWidth=.6+rnd()*1.3;fx.beginPath();fx.arc(cx0,cy0,r,a0,a0+len);fx.stroke()}
  for(let n=0;n<26;n++){const x0=rnd()*w,y0=rnd()*h,dx=(rnd()-.5)*w*.4,dy=(rnd()-.5)*h*.15;
    fx.strokeStyle=`rgba(255,255,255,${.25+rnd()*.3})`;fx.lineWidth=.8+rnd()*1.2;fx.beginPath();fx.moveTo(x0,y0);fx.quadraticCurveTo(x0+dx*.5+(rnd()-.5)*40,y0+dy*.5,x0+dx,y0+dy);fx.stroke()}
  const m=new ImageData(w,h);for(let i=0;i<M.length;i++)m.data[i*4+3]=M[i]*255;
  const mc=toCanvas(m);fx.globalCompositeOperation='destination-in';fx.drawImage(mc,0,0);
  x.drawImage(f,0,0);return c}

export async function mountTreat(stage,{front,detail,film,finale,SM}){
  const maxW=SM?1000:1700;
  const ld=s=>loadImg(SM&&s.srcM||s.src);const[iF,iD,iP,iE]=await Promise.all([ld(front),ld(detail),ld(film),ld(finale)]);
  const F=analyse(iF,maxW,front),D=analyse(iD,maxW,detail),P=analyse(iP,maxW,film),E=analyse(iE,maxW,finale);
  /* the box of the car inside the cropped front picture */
  const cr=front.crop||[0,0,1,1],bx=front.box||[0,0,1,1],box=[(bx[0]-cr[0])/(cr[2]-cr[0]),(bx[1]-cr[1])/(cr[3]-cr[1]),(bx[2]-cr[0])/(cr[2]-cr[0]),(bx[3]-cr[1])/(cr[3]-cr[1])];
  const L={
    fDirty:toCanvas(dirty(F,box)),
    fClean:toCanvas(F.data),
    fFaded:toCanvas(faded(F,box)),
    fFresh:toCanvas(F.data),
    dSwirl:swirled(D,detail.hex),
    dClean:toCanvas(D.data),
    pFilm:toCanvas(P.data),
    eEnd:toCanvas(E.data)};
  const pos={fDirty:front.pos,fClean:front.pos,fFaded:front.pos,fFresh:front.pos,dSwirl:detail.pos,dClean:detail.pos,pFilm:film.pos,eEnd:finale.pos};
  const order=['fDirty','fClean','fFaded','fFresh','dSwirl','dClean','pFilm','eEnd'];
  const wrap=document.createElement('div');wrap.className='tw';
  order.forEach((k,i)=>{const c=L[k];c.className='tl';c.style.objectPosition=pos[k]||'50% 50%';c.style.zIndex=i+1;wrap.appendChild(c)});
  stage.prepend(wrap);
  return{L,wrap}}

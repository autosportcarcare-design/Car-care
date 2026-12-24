/* AUTO SPORTS platform switcher: one button on every site that opens the other platforms */
(function(){
  if(window.__asp)return;window.__asp=1;
  var s=document.currentScript||document.querySelector('script[src*="platforms.js"]');
  var root=new URL('./',s&&s.src?s.src:location.href).href;
  var here=location.pathname;
  var P=[
    {k:'store',u:'https://www.autosportuae.com/',en:'Online store',ar:'المتجر الإلكتروني',d:'Car care products and paint supplies',da:'منتجات العناية ومواد الطلاء',c:'#ffffff'},
    {k:'care',u:root,en:'Car care & paint',ar:'العناية والطلاء',d:'Paint, restoration, PPF, detailing',da:'طلاء، ترميم، حماية، تلميع',c:'#ff4a3d'},
    {k:'used',u:root+'used-cars/market.html',en:'Used cars',ar:'السيارات المستعملة',d:'Prime Motors Market: buy and sell',da:'سوق برايم موتورز: بيع وشراء',c:'#ff6a1a'},
    {k:'rent',u:root+'rental/',en:'Car rental',ar:'تأجير السيارات',d:'Daily, weekly and monthly',da:'يومي وأسبوعي وشهري',c:'#2fd3c0'}
  ];
  var cur=/\/rental\//.test(here)?'rent':/\/used-cars\//.test(here)?'used':'care';
  var ar=function(){return document.documentElement.dir==='rtl'};
  var css=document.createElement('style');
  css.textContent='.asp-b{position:fixed;left:16px;bottom:16px;z-index:75;display:flex;align-items:center;gap:8px;height:46px;padding:0 16px 0 8px;border-radius:99px;border:1px solid #ffffff2e;background:#0b0c0fe6;backdrop-filter:blur(10px);color:#fff;font:800 13px/1 Archivo,system-ui,sans-serif;letter-spacing:.04em;cursor:pointer;box-shadow:0 10px 30px #0008;transition:transform .2s,bottom .3s}'+
  '.asp-b:hover{transform:translateY(-2px)}.asp-b i{display:grid;grid-template-columns:repeat(2,8px);gap:3px}.asp-b i b{width:8px;height:8px;border-radius:2px;display:block}'+
  
  'body.hasbar .asp-b{bottom:86px}.gps{left:calc(max(4vw,16px) + 150px)!important}'+
  '.asp-p{position:fixed;left:16px;bottom:72px;z-index:76;width:min(340px,calc(100vw - 32px));background:#0d0f12f5;backdrop-filter:blur(14px);border:1px solid #ffffff22;border-radius:20px;padding:10px;box-shadow:0 20px 60px #000b;transform-origin:bottom left;animation:aspIn .28s cubic-bezier(.2,.7,.2,1) both;font-family:Archivo,"Noto Kufi Arabic",system-ui,sans-serif}'+
  'body.hasbar .asp-p{bottom:142px}'+
  '@keyframes aspIn{from{opacity:0;transform:scale(.92) translateY(10px)}to{opacity:1;transform:none}}'+
  '.asp-p h4{margin:6px 10px 8px;font-size:11px;letter-spacing:.14em;color:#9a9ea6;text-transform:uppercase}'+
  '.asp-p a{display:flex;gap:12px;align-items:center;padding:12px 10px;border-radius:14px;text-decoration:none;color:#f3f3f1}.asp-p a:hover{background:#ffffff0d}'+
  '.asp-p a.on{background:#ffffff10;outline:1px solid #ffffff22}.asp-p a span{display:grid;gap:2px}.asp-p a b{font-size:15px}.asp-p a small{font-size:12px;color:#9a9ea6}'+
  '.asp-p a em{width:10px;height:36px;border-radius:5px;flex:none}.asp-p a u{margin-inline-start:auto;text-decoration:none;font-size:11px;color:#9a9ea6;white-space:nowrap}'+
  '@media(prefers-reduced-motion:reduce){.asp-p{animation:none}}';
  document.head.appendChild(css);
  var b=document.createElement('button');b.type='button';b.className='asp-b';b.setAttribute('aria-haspopup','true');b.setAttribute('aria-expanded','false');
  b.innerHTML='<i aria-hidden="true">'+P.map(function(p){return '<b style="background:'+p.c+'"></b>'}).join('')+'</i><span></span>';
  var panel=null;
  function label(){b.querySelector('span').textContent=ar()?'منصاتنا':'AUTO SPORTS';b.setAttribute('aria-label',ar()?'منصات أوتو سبورتس':'AUTO SPORTS platforms')}
  function close(){if(panel){panel.remove();panel=null;b.setAttribute('aria-expanded','false')}}
  function open(){
    panel=document.createElement('div');panel.className='asp-p';panel.setAttribute('role','menu');
    panel.innerHTML='<h4>'+(ar()?'منصات أوتو سبورتس':'AUTO SPORTS platforms')+'</h4>'+P.map(function(p){
      var on=p.k===cur;return '<a role="menuitem" href="'+p.u+'"'+(p.k==='store'?' target="_blank" rel="noopener"':'')+(on?' class="on" aria-current="page"':'')+'><em style="background:'+p.c+'"></em><span><b>'+(ar()?p.ar:p.en)+'</b><small>'+(ar()?p.da:p.d)+'</small></span>'+(on?'<u>'+(ar()?'أنت هنا':'You are here')+'</u>':'')+'</a>'}).join('');
    document.body.appendChild(panel);b.setAttribute('aria-expanded','true');
  }
  b.onclick=function(e){e.stopPropagation();panel?close():open()};
  document.addEventListener('click',function(e){if(panel&&!panel.contains(e.target))close()});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')close()});
  new MutationObserver(function(){label();if(panel){close()}}).observe(document.documentElement,{attributes:true,attributeFilter:['dir']});
  function mount(){label();document.body.appendChild(b)}
  document.readyState==='loading'?document.addEventListener('DOMContentLoaded',mount):mount();
})();

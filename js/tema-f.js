/* TEMA F · Obyektiv və fokus. Yalnız DOM-a əlavə qatlar (canvas, overlay); mövcud elementlərə toxunmur. */
(function(){
  'use strict';
  var doc=document,root=doc.documentElement;
  var reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  var small=matchMedia('(max-width:700px)').matches;
  var CH='230,211,168',INK='243,237,226';

  /* bölmə */
  var raw=(doc.body.getAttribute('data-page')||'home');
  var page=raw.split('/')[0];
  if(page==='work')page='portfolio';
  var calm={services:1,booking:1,contact:1,about:1,home:1,reviews:1,search:1,privacy:1};
  var mode=page==='project'?'portfolio':(page==='ai-videos'||page==='drone')?'bts':page;
  if(!/^(portfolio|music|shorts|gallery|bts|studio|equipment)$/.test(mode))mode='calm';
  root.classList.add('tf-p-'+(page==='project'?'project':page));
  var imgs={portfolio:'backgrounds/portfolio',music:'backgrounds/music',shorts:'backgrounds/shorts',gallery:'backgrounds/gallery',equipment:'backgrounds/equipment',studio:'backgrounds/studio',services:'backgrounds/services',
    bts:'scenes/bts','ai-videos':'ai-videos',drone:'drone',booking:'scenes/booking',contact:'scenes/contact',home:'scenes/bts',about:'scenes/bts',reviews:'scenes/reviews',project:'backgrounds/portfolio'};
  var key=imgs[page]||'scenes/portfolio';
  if(small&&/^backgrounds/.test(key))key+='-mobile';

  /* qatlar */
  function mk(tag,cls,html){var e=doc.createElement(tag);e.className=cls;e.setAttribute('aria-hidden','true');if(html)e.innerHTML=html;return e}
  var scene=mk('div','tf-scene');scene.style.setProperty('--tf-img','url(/assets/'+key+'.webp)');
  var cv=mk('canvas','tf-cv');
  var layers=[scene,mk('div','tf-shade'),mk('div','tf-glow'),cv,mk('div','tf-zebra'),mk('div','tf-flare','<i></i><i></i>'),mk('div','tf-bars t'),mk('div','tf-bars b'),mk('div','tf-vig'),mk('div','tf-grain'),mk('div','tf-iris')];
  for(var q=layers.length-1;q>=0;q--)doc.body.prepend(layers[q]);

  var ctx=cv.getContext('2d');
  var dpr=Math.min(window.devicePixelRatio||1,small?1:1.5);
  var W=0,H=0,sy=0,mx=0,my=0,tmx=0,tmy=0,raf=0,last=0,T=0,kick=0;

  /* bokeh sprite-lər: aydınlıq dərəcəsi 0..5 (kəskin->bulanıq), forma round/hex */
  var NS=6,SP=96,sprites={};
  function sprite(shape,lv){
    var c=doc.createElement('canvas');c.width=c.height=SP;var g=c.getContext('2d'),m=SP/2,s=1-lv/(NS-1);
    if(shape==='hex'){
      g.beginPath();for(var i=0;i<7;i++){var a=i/7*6.2832-1.5708;g.lineTo(m+Math.cos(a)*m*.86,m+Math.sin(a)*m*.86)}g.closePath();
      g.fillStyle='rgba('+CH+','+(.2+.05*s)+')';
      if(g.filter!==undefined)g.filter='blur('+((1-s)*7+.6)+'px)';
      g.fill();g.lineWidth=2.2;g.strokeStyle='rgba('+CH+','+(.15+.5*s)+')';g.stroke();
    }else{
      var r=g.createRadialGradient(m,m,0,m,m,m*.94);
      r.addColorStop(0,'rgba('+CH+','+(.2+.04*s)+')');
      r.addColorStop(.55+.3*s,'rgba('+CH+','+(.22+.04*s)+')');
      r.addColorStop(.9+.05*s,'rgba('+CH+','+(.26+.5*s*s)+')');
      r.addColorStop(1,'rgba('+CH+',0)');
      g.fillStyle=r;g.fillRect(0,0,SP,SP);
    }
    return c;
  }
  function build(shape){sprites[shape]=[];for(var i=0;i<NS;i++)sprites[shape].push(sprite(shape,i))}
  var P={ /* bölmə parametrləri: say, forma, x-miqyas, sürət, ritm */
    portfolio:{n:20,shape:'round',sx:.62,v:1,pulse:0},
    music:{n:26,shape:'round',sx:1,v:1.25,pulse:1},
    shorts:{n:16,shape:'round',sx:.5,v:1,pulse:0},
    gallery:{n:16,shape:'hex',sx:1,v:.8,pulse:0},
    bts:{n:11,shape:'round',sx:1,v:.7,pulse:0},
    studio:{n:14,shape:'round',sx:1,v:.8,pulse:0},
    equipment:{n:14,shape:'round',sx:1,v:.8,pulse:0},
    calm:{n:16,shape:'round',sx:1,v:.7,pulse:0}
  }[mode];
  build(P.shape);
  var N=Math.round(P.n*(small?.6:1)),B=[],DR=[];
  function rnd(a,b){return a+Math.random()*(b-a)}
  for(var i=0;i<N;i++)B.push({x:Math.random(),y:Math.random(),d:Math.random(),r:rnd(.025,.07),vx:rnd(.4,1),a:rnd(.5,1),ph:Math.random()*6.28});
  if(mode==='calm'||mode==='bts')for(i=0;i<(small?3:6);i++)DR.push({x:Math.random(),y:Math.random(),r:rnd(10,26),v:rnd(.004,.012),ph:Math.random()*6.28});

  function resize(){W=innerWidth;H=innerHeight;cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);if(reduce)frame(0)}

  /* yardımçılar */
  function line(x1,y1,x2,y2,a,w){ctx.strokeStyle='rgba('+CH+','+a+')';ctx.lineWidth=w||1;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()}
  function ease(x){return x<.5?2*x*x:1-Math.pow(-2*x+2,2)/2}

  /* qat 1: bokeh + rack focus */
  function bokeh(t){
    var focus=.5+.5*Math.sin(t*.00011*1.0+1)+mx*.25-kick*.4;
    ctx.globalCompositeOperation='lighter';
    var sp=sprites[P.shape],pulse=0;
    if(P.pulse){var ph=(t%1000)/1000;pulse=Math.pow(Math.max(0,Math.cos(ph*6.283)),6)}
    for(var i=0;i<B.length;i++){
      var b=B[i];
      var x=((b.x+t*.000004*P.v*b.vx*(.4+b.d))%1.2+1.2)%1.2-.1;
      var y=b.y+Math.sin(t*.00007+b.ph)*.02;
      var px=x*W+mx*b.d*60,py=y*H-sy*(.03+b.d*.09)+my*b.d*36;
      py=((py%(H*1.2))+H*1.2)%(H*1.2)-H*.1;
      var blur=Math.min(1,Math.abs(b.d-focus)*2.2);
      var lv=Math.min(NS-1,Math.round(blur*(NS-1)));
      var rad=(b.r*(.6+b.d*.9))*Math.min(W,H)*(1+blur*.7);
      var al=(.28+.45*(1-blur*.6))*b.a*(1+pulse*.6*(i%3===0?1:.3));
      ctx.globalAlpha=Math.min(1,al*1.25);
      ctx.drawImage(sp[lv],px-rad*P.sx,py-rad,rad*2*P.sx,rad*2);
    }
    ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
    return focus;
  }
  /* qat 3: detallar */
  function exposure(t){ /* ISO / ekspozisiya oxu */
    var w=Math.min(300,W*.5),x0=(W-w)/2,y=H-22;
    line(x0,y,x0+w,y,.16,1);
    for(var i=0;i<=20;i++){var x=x0+w*i/20;line(x,y,x,y-(i%5===0?8:4),.18,1)}
    var m=x0+w*(.5+.28*Math.sin(t*.00023)+.06*Math.sin(t*.0009));
    ctx.fillStyle='rgba('+CH+',.55)';ctx.beginPath();ctx.moveTo(m,y-2);ctx.lineTo(m-4,y-10);ctx.lineTo(m+4,y-10);ctx.fill();
  }
  var af={x:.62,y:.4,tx:.62,ty:.4,nt:0,lock:0};
  function afBracket(t,dt,size){
    if(t>af.nt){af.tx=rnd(.2,.8);af.ty=rnd(.25,.7);af.nt=t+rnd(3800,6500);af.lock=0}
    af.x+=(af.tx-af.x)*Math.min(1,dt*.0035);af.y+=(af.ty-af.y)*Math.min(1,dt*.0035);
    var d=Math.hypot(af.tx-af.x,af.ty-af.y);af.lock+=(d<.01?1:0)*dt*.002;
    var s=size*(1+Math.max(0,.35-af.lock)*.7+.05*Math.sin(t*.003)*(d>.01?1:0)),cx=af.x*W,cy=af.y*H,k=s*.28;
    var a=d<.01?.55:.3;
    [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(function(q){var X=cx+q[0]*s,Y=cy+q[1]*s;line(X,Y,X-q[0]*k,Y,a,1.2);line(X,Y,X,Y-q[1]*k,a,1.2)});
    if(d<.01){ctx.fillStyle='rgba('+CH+',.5)';ctx.fillRect(cx-1.5,cy-1.5,3,3)}
  }
  function wave(t,y,amp,a){
    ctx.strokeStyle='rgba('+CH+','+a+')';ctx.lineWidth=1;ctx.beginPath();
    var step=small?8:4;
    for(var x=0;x<=W;x+=step){var u=x/W,v=Math.sin(x*.02+t*.002)*Math.sin(x*.0057-t*.0007)*Math.sin(x*.0013+t*.0004+2)*Math.pow(Math.sin(u*3.14),.6);
      x?ctx.lineTo(x,y+v*amp):ctx.moveTo(x,y+v*amp)}ctx.stroke();
  }
  function drops(t,dt){
    for(var i=0;i<DR.length;i++){var d=DR[i];d.y+=d.v*dt*.0006;if(d.y>1.1){d.y=-.1;d.x=Math.random()}
      var x=d.x*W+Math.sin(t*.0004+d.ph)*6,y=d.y*H;
      var g=ctx.createRadialGradient(x-d.r*.25,y-d.r*.3,d.r*.1,x,y,d.r);
      g.addColorStop(0,'rgba('+CH+',.0)');g.addColorStop(.75,'rgba(4,4,4,.12)');g.addColorStop(.92,'rgba('+CH+',.2)');g.addColorStop(1,'rgba('+CH+',0)');
      ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,d.r,0,6.283);ctx.fill();
      ctx.fillStyle='rgba('+INK+',.18)';ctx.beginPath();ctx.arc(x-d.r*.3,y-d.r*.35,d.r*.12,0,6.283);ctx.fill()}
  }
  function details(t,dt){
    var m=Math.min(W,H);
    if(mode==='portfolio'){
      /* geniş ekran: 2.39:1 çərçivə xətləri + uzun anamorfik zolaq */
      var h=Math.min(H,W/2.39),y0=(H-h)/2;
      line(0,y0,W,y0,.1,1);line(0,y0+h,W,y0+h,.1,1);
      var u=(t*.00004)%1,sx=(u*1.6-.3)*W,al=Math.sin(Math.min(1,Math.max(0,u))*3.14)*.5;
      var g=ctx.createLinearGradient(sx-W*.45,0,sx+W*.45,0);g.addColorStop(0,'rgba('+CH+',0)');g.addColorStop(.5,'rgba('+INK+','+al+')');g.addColorStop(1,'rgba('+CH+',0)');
      ctx.fillStyle=g;ctx.fillRect(sx-W*.45,H*.5-1,W*.9,2);
      ctx.globalAlpha=al*.4;var gg=ctx.createRadialGradient(sx,H*.5,0,sx,H*.5,60);gg.addColorStop(0,'rgba('+CH+',.5)');gg.addColorStop(1,'rgba('+CH+',0)');ctx.fillStyle=gg;ctx.fillRect(sx-60,H*.5-60,120,120);ctx.globalAlpha=1;
      exposure(t);
    }else if(mode==='music'){
      /* səhnə şüaları + ritm waveform */
      ctx.globalCompositeOperation='lighter';
      for(var i=0;i<5;i++){
        var bx=W*(.12+i*.19),sw=Math.sin(t*.0003+i*1.7)*W*.07,bw=W*.05;
        var gr=ctx.createLinearGradient(0,0,0,H*.85);gr.addColorStop(0,'rgba('+CH+',.14)');gr.addColorStop(1,'rgba('+CH+',0)');
        ctx.fillStyle=gr;ctx.beginPath();ctx.moveTo(bx-4,0);ctx.lineTo(bx+4,0);ctx.lineTo(bx+sw+bw,H*.85);ctx.lineTo(bx+sw-bw,H*.85);ctx.fill();
      }
      ctx.globalCompositeOperation='source-over';
      wave(t,H*.9,14,.22);exposure(t);
    }else if(mode==='shorts'){
      /* şaquli 9:16 çərçivə */
      var fh=H*.82,fw=Math.min(fh*9/16,W*.8),x0=(W-fw)/2,y0b=(H-fh)/2,k=22;
      ctx.fillStyle='rgba(0,0,0,.28)';ctx.beginPath();ctx.rect(0,0,W,H);ctx.rect(x0,y0b,fw,fh);ctx.fill('evenodd');
      [[0,0,1,1],[1,0,-1,1],[0,1,1,-1],[1,1,-1,-1]].forEach(function(c){var X=x0+c[0]*fw,Y=y0b+c[1]*fh;line(X,Y,X+c[2]*k,Y,.5,1.2);line(X,Y,X,Y+c[3]*k,.5,1.2)});
      line(x0+fw/3,y0b,x0+fw/3,y0b+fh,.07);line(x0+fw*2/3,y0b,x0+fw*2/3,y0b+fh,.07);line(x0,y0b+fh/3,x0+fw,y0b+fh/3,.07);line(x0,y0b+fh*2/3,x0+fw,y0b+fh*2/3,.07);
      var sc=((t*.00005)%1);line(x0,y0b+fh*sc,x0+fw,y0b+fh*sc,.08*Math.sin(sc*3.14));
      exposure(t);
    }else if(mode==='gallery'){
      /* diafraqma: 7 bıçaq, yavaş açılıb-bağlanır */
      var cx=W*.5,cy=H*.5,R=m*.5,o=.2+.8*(.5+.5*Math.sin(t*.00045)),r=R*(.18+.5*o),rot=t*.00004;
      ctx.lineWidth=1;
      ctx.strokeStyle='rgba('+CH+',.12)';ctx.beginPath();ctx.arc(cx,cy,R,0,6.283);ctx.stroke();
      ctx.beginPath();for(var j=0;j<=7;j++){var a=rot+j/7*6.2832;ctx.lineTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r)}ctx.strokeStyle='rgba('+CH+',.34)';ctx.stroke();
      for(j=0;j<7;j++){var a1=rot+j/7*6.2832,a2=a1+.95;line(cx+Math.cos(a1)*r,cy+Math.sin(a1)*r,cx+Math.cos(a2)*R,cy+Math.sin(a2)*R,.12)}
      afBracket(t,dt,m*.09);exposure(t);
    }else if(mode==='bts'){
      /* klaper */
      var cw=Math.min(150,W*.3),ch=cw*.68,bx2=W-cw-Math.max(24,W*.04),by=H-ch-60;
      var cyc=(t%7000)/7000,op=cyc<.55?0:cyc<.75?ease((cyc-.55)/.2):cyc<.8?1-ease((cyc-.75)/.05):0;
      ctx.strokeStyle='rgba('+CH+',.3)';ctx.lineWidth=1;ctx.strokeRect(bx2,by,cw,ch);
      line(bx2,by+ch*.28,bx2+cw,by+ch*.28,.2);line(bx2+cw*.1,by+ch*.5,bx2+cw*.9,by+ch*.5,.12);line(bx2+cw*.1,by+ch*.72,bx2+cw*.6,by+ch*.72,.12);
      ctx.save();ctx.translate(bx2,by);ctx.rotate(-op*.42);
      ctx.strokeRect(0,-ch*.2,cw,ch*.2);
      for(var s=0;s<5;s++){ctx.beginPath();ctx.moveTo(s*cw/5+cw*.07,-ch*.2);ctx.lineTo(s*cw/5+cw*.17,0);ctx.stroke()}
      ctx.restore();
      if(cyc>.75&&cyc<.82){ctx.fillStyle='rgba('+CH+','+(.1*(1-(cyc-.75)/.07))+')';ctx.fillRect(0,0,W,H)}
      drops(t,dt);exposure(t);
    }else if(mode==='studio'){
      /* taymlayn + oynatma başlığı + waveform */
      var ty=H*.82,ph=((t*.00002)%1.05);
      line(0,ty,W,ty,.14);for(var x=0;x<W;x+=24)line(x,ty,x,ty+(x%120===0?9:4),.14);
      var rows=[[.06,.2],[.3,.32],[.22,.38]];
      ctx.strokeStyle='rgba('+CH+',.14)';
      var cx0=W*.05;for(var r2=0;r2<3;r2++){var cw2=W*(.18+r2*.07),yy=ty-52+r2*17;ctx.strokeRect(cx0+r2*W*.19,yy,cw2,12)}
      wave(t,ty-110,22,.26);
      var px=W*ph;line(px,ty-130,px,ty+22,.5);ctx.fillStyle='rgba('+CH+',.6)';ctx.beginPath();ctx.moveTo(px-5,ty-130);ctx.lineTo(px+5,ty-130);ctx.lineTo(px,ty-121);ctx.fill();
    }else if(mode==='equipment'){
      /* obyektiv şüşəsi: konsentrik halqalar, əks olunma, ghost zənciri */
      var cx2=W*.74,cy2=H*.5,Rr=m*.42,rot2=t*.00008;
      for(var k2=0;k2<6;k2++){ctx.strokeStyle='rgba('+CH+','+(.05+.03*(k2%2))+')';ctx.beginPath();ctx.arc(cx2,cy2,Rr*(1-k2*.14),0,6.283);ctx.stroke()}
      ctx.lineWidth=2;
      for(k2=0;k2<3;k2++){var a0=rot2+k2*2.1;ctx.strokeStyle='rgba('+INK+','+(.12+.1*Math.sin(t*.0007+k2))+')';ctx.beginPath();ctx.arc(cx2,cy2,Rr*(.9-k2*.14),a0,a0+.5);ctx.stroke()}
      ctx.lineWidth=1;
      var lx=W*.2+Math.sin(t*.0002)*W*.04,ly=H*.25;
      ctx.globalCompositeOperation='lighter';
      for(k2=0;k2<5;k2++){var f=-.2+k2*.55,gx=lx+(cx2-lx)*(1+f)*.9,gy=ly+(cy2-ly)*(1+f)*.9,gr2=12+k2*9;
        var gg2=ctx.createRadialGradient(gx,gy,0,gx,gy,gr2);gg2.addColorStop(0,'rgba('+CH+',.0)');gg2.addColorStop(.8,'rgba('+CH+',.07)');gg2.addColorStop(1,'rgba('+CH+',0)');ctx.fillStyle=gg2;ctx.beginPath();ctx.arc(gx,gy,gr2,0,6.283);ctx.fill()}
      ctx.globalCompositeOperation='source-over';
      afBracket(t,dt,m*.06);exposure(t);
    }else{
      afBracket(t,dt,m*.075);drops(t,dt);exposure(t);
    }
  }

  function frame(dt){
    T+=dt;
    mx+=(tmx-mx)*.05;my+=(tmy-my)*.05;kick*=.96;
    ctx.clearRect(0,0,W,H);
    bokeh(T);
    details(T,dt);
  }
  var acc=0;
  function loop(now){
    raf=requestAnimationFrame(loop);
    var dt=Math.min(60,now-(last||now));last=now;
    if(small){acc+=dt;if(acc<33)return;dt=acc;acc=0}
    frame(dt);
  }
  function start(){if(!raf&&!reduce){last=0;raf=requestAnimationFrame(loop)}}
  function stop(){if(raf){cancelAnimationFrame(raf);raf=0}}
  addEventListener('resize',resize,{passive:true});
  addEventListener('scroll',function(){sy=scrollY},{passive:true});
  addEventListener('pointermove',function(e){tmx=e.clientX/innerWidth-.5;tmy=e.clientY/innerHeight-.5},{passive:true});
  var videoLayer=doc.getElementById('videoModal');
  var resumeAnimation;
  function syncMotion(){
    clearTimeout(resumeAnimation);
    if(doc.hidden || videoLayer?.getAttribute('aria-hidden')==='false')stop();
    else if(navigator.maxTouchPoints)resumeAnimation=setTimeout(function(){
      if(!doc.hidden&&videoLayer?.getAttribute('aria-hidden')!=='false')start();
    },400);
    else start();
  }
  doc.addEventListener('visibilitychange',syncMotion);
  if(videoLayer)new MutationObserver(syncMotion).observe(videoLayer,{attributes:true,attributeFilter:['aria-hidden']});
  resize();
  if(reduce){T=9000;frame(0)}else start();

  /* kartlar: fokus mötərizələri + perspektivli əyilmə */
  var sel='.scene-link,.video-card,.short-card,.service-card,.gear-card,.gear-kit,.review-card,.contact-card';
  var cur=null,pend=null,tick=false;
  function ensure(el){el.classList.add('tf-tilt');if(!el.querySelector(':scope>.tf-br')){var s=doc.createElement('span');s.className='tf-br';s.setAttribute('aria-hidden','true');el.appendChild(s)}}
  if(!reduce&&matchMedia('(hover:hover)').matches){
    var apply=function(){tick=false;if(!cur||!pend)return;var r=cur.getBoundingClientRect(),x=(pend.x-r.left)/r.width,y=(pend.y-r.top)/r.height;
      cur.style.setProperty('--tf-ry',((x-.5)*8).toFixed(2)+'deg');cur.style.setProperty('--tf-rx',((.5-y)*6).toFixed(2)+'deg')};
    var leave=function(el){el.classList.remove('tf-on');el.style.setProperty('--tf-rx','0deg');el.style.setProperty('--tf-ry','0deg')};
    doc.addEventListener('pointermove',function(e){
      var el=e.target.closest&&e.target.closest(sel);
      if(el!==cur){if(cur)leave(cur);cur=el;if(cur){ensure(cur);cur.classList.add('tf-on')}}
      if(cur){pend={x:e.clientX,y:e.clientY};if(!tick){tick=true;requestAnimationFrame(apply)}}
    },{passive:true});
  }
  doc.addEventListener('focusin',function(e){var el=e.target.closest&&e.target.closest(sel);if(el)ensure(el)});

  /* keçid ehtiyatı: yalnız cross-document view transition olmayanda */
  var vt=!!(window.CSSViewTransitionRule)||(window.CSS&&CSS.supports&&CSS.supports('selector(::view-transition)'));
  function ownLink(e){
    if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.shiftKey||e.metaKey||e.altKey)return null;
    var a=e.target.closest&&e.target.closest('a[href]');
    if(!a||(a.target&&a.target!=='_self')||a.hasAttribute('download'))return null;
    var h=a.getAttribute('href');
    if(!h||h.charAt(0)==='#'||/^(mailto:|tel:|javascript:|sms:|https?:\/\/wa\.me)/i.test(h))return null;
    var u;try{u=new URL(a.href,location.href)}catch(x){return null}
    if(u.origin!==location.origin||/^\/(admin|\.netlify)(\/|$)/.test(u.pathname))return null;
    if(u.pathname===location.pathname&&u.search===location.search)return null;
    return u;
  }
  doc.addEventListener('click',function(e){
    var u=ownLink(e);if(!u)return;
    kick=1; /* fokus çəkmə: bokeh bulanıqlaşır */
    if(reduce||vt)return;
    e.preventDefault();
    try{sessionStorage.setItem('tfIris','1')}catch(x){}
    root.classList.add('tf-leaving');
    setTimeout(function(){location.href=u.href},430);
    setTimeout(function(){root.classList.remove('tf-leaving')},3500); /* naviqasiya baş verməsə səhifə örtülü qalmasın */
  });
  if(!reduce&&!vt){
    try{if(sessionStorage.getItem('tfIris')){sessionStorage.removeItem('tfIris');root.classList.add('tf-entering');setTimeout(function(){root.classList.remove('tf-entering')},650)}}catch(e){}
  }
  addEventListener('pageshow',function(e){root.classList.remove('tf-leaving');if(e.persisted){root.classList.remove('tf-entering');try{sessionStorage.removeItem('tfIris')}catch(x){}resize();start()}});
})();

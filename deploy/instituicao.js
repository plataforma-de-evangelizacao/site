'use strict';
// Bookmarks to the old home keep both their query string and anchor.
if (location.hash) {
  let id = '';
  try { id = decodeURIComponent(location.hash.slice(1)); } catch {}
  if (id && !document.getElementById(id)) {
    const destination = new URL('plataforma.html', location.href);
    destination.search = location.search;
    destination.hash = location.hash;
    location.replace(destination.href);
  }
}

// The scene is decorative; all content and the still image work without JS.
const skyToggle = document.querySelector('.inst-sky-toggle');
if (skyToggle) {
  const body = document.body;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = false;
  const enter = () => {
    if (reduced.matches || paused) return;
    body.classList.remove('sky-enter');
    // Schedule a new entrance when restoring this page from browser history.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!reduced.matches && !paused) body.classList.add('sky-enter');
    }));
  };
  const syncMotion = () => {
    body.classList.toggle('sky-ready', !reduced.matches);
    body.classList.toggle('sky-paused', paused || document.hidden);
    if (reduced.matches) body.classList.remove('sky-enter');
    skyToggle.hidden = reduced.matches;
    skyToggle.classList.toggle('is-paused', paused);
    skyToggle.querySelector('.inst-sky-toggle-label').textContent = paused ? 'Retomar animação do céu' : 'Pausar animação do céu';
  };
  if (!reduced.matches) body.classList.add('sky-enter');
  syncMotion();
  skyToggle.addEventListener('click', () => {
    paused = !paused;
    if (paused) body.classList.remove('sky-enter');
    syncMotion();
  });
  reduced.addEventListener('change', syncMotion);
  document.addEventListener('visibilitychange', syncMotion);
  window.addEventListener('pageshow', event => { if (event.persisted) enter(); });
}

/* The panorama remains one painting. The scroll transform stays independent
   of a raster renderer that transports the painting itself through space. */
(() => {
  const canvas=document.querySelector('.inst-sky-render');
  if(!canvas)return;
  const body=document.body;
  const drift=canvas.parentElement,frame=drift.parentElement,poster=canvas.previousElementSibling;
  const sky=frame.closest('.inst-sky');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const native=CSS.supports('animation-timeline','scroll(root block)');
  if(native)sky.classList.add('inst-pan-native');
  const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
  const lerp=(a,b,x)=>a+(b-a)*x;
  const ramp=(x,a,b)=>{const z=clamp((x-a)/(b-a),0,1);return z*z*(3-2*z);};
  let W=0,H=0,sw=0,sh=0,extent=0,anchors=[0,0,0],scrollFrame=0;
  const clockOrigin=Date.now()/1000;
  const scrollShare=.24;
  sky.style.setProperty('--inst-time-offset',-(clockOrigin%142)+'s');
  function pan(p){
    return p<.54?lerp(anchors[0],anchors[1],p/.54):lerp(anchors[1],anchors[2],(p-.54)/.46);
  }
  function progress(){
    const el=document.documentElement;
    return reduced.matches?0:clamp(scrollY/Math.max(1,el.scrollHeight-el.clientHeight),0,1);
  }
  function scrollFallback(){
    scrollFrame=0;
    if(native||reduced.matches)return;
    const p=progress();
    frame.style.transform='translate3d('+pan(p)+'px,'+(-p*extent*scrollShare)+'px,0)';
  }
  function measure(){
    sw=sky.clientWidth;sh=sky.clientHeight;
    if(!sw||!sh)return;
    const wide=sw/sh>1.18;
    W=Math.max(sw*(wide?1.24:1),sh*1.4666667);H=W*1.5;extent=H-sh;
    const focus=[.688,.529,.661];
    anchors=wide?[0,-.28*(W-sw),-.56*(W-sw)]:
      focus.map(x=>-clamp(x*W-sw*.60,0,W-sw));
    sky.style.setProperty('--inst-world-w',W+'px');
    sky.style.setProperty('--inst-world-h',H+'px');
    for(let i=0;i<anchors.length;i++)sky.style.setProperty('--inst-x'+i,anchors[i]+'px');
    sky.style.setProperty('--inst-travel',extent*scrollShare+'px');
    sky.style.setProperty('--inst-ambient',extent*(1-scrollShare)+'px');
    sky.classList.add('inst-pan-ready');
    if(reduced.matches)frame.style.removeProperty('transform');
    else scrollFallback();
  }
  window.addEventListener('resize',measure,{passive:true});
  window.addEventListener('pageshow',measure);
  if(!native)window.addEventListener('scroll',()=>{
    if(!scrollFrame&&!reduced.matches)scrollFrame=requestAnimationFrame(scrollFallback);
  },{passive:true});
  measure();

  const vertex=`
    attribute vec2 vertex;
    varying vec2 uv;
    void main(){
      uv=vec2(vertex.x*.5+.5,.5-vertex.y*.5);
      gl_Position=vec4(vertex,0.,1.);
    }`;
  const fragment=`
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    varying vec2 uv;
    uniform sampler2D painting;
    uniform vec4 activeClouds[2];
    uniform vec4 plumeTime;
    uniform float time;
    const vec2 ratio=vec2(.6666667,1.);
    const vec3 mainHole=vec3(.689,.184,.063);
    const vec3 smallHole=vec3(.774,.869,.009);
    mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
    float lum(vec3 v){return dot(v,vec3(.22,.70,.08));}
    vec3 tex(vec2 p){return texture2D(painting,clamp(p,.001,.999)).rgb;}
    // A coherent velocity field transports the original image, not a light overlay.
    vec2 driftIsland(vec2 p,vec2 pivot,vec2 velocity,vec2 reach){
      vec2 target=(p-pivot)/reach;
      float r=dot(target,target);
      return velocity*exp(-r*r);
    }
    vec2 movingImage(vec2 p,float r,float r2){
      float t=time;
      vec2 flow=vec2(
        sin(p.y*10.4-p.x*3.5-t*.26)*.010+sin(p.y*22.+p.x*5.+t*.19)*.005,
        sin(p.x*8.3+p.y*7.-t*.22)*.008+sin(p.x*19.-p.y*16.+t*.16)*.004
      );
      // Large clouds share a drift while smaller filaments travel within them.
      float lower=smoothstep(.29,.54,p.y);
      flow+=vec2(sin(t*.24+p.y*5.)*.010,cos(t*.21+p.x*7.)*.006)*lower;
      flow+=driftIsland(p,vec2(.131,.078),vec2(sin(t*.115),cos(t*.096))*.022,vec2(.135,.075));
      flow+=driftIsland(p,vec2(.260,.157),vec2(-sin(t*.094),sin(t*.105))*.025,vec2(.125,.073));
      flow+=driftIsland(p,vec2(.129,.798),vec2(cos(t*.072),sin(t*.081))*.017,vec2(.12,.063));
      vec2 q=p-vec2(.505,.772);
      flow+=q*exp(-dot(q,q)*190.)*sin(t*.44)*.072;
      float safe=smoothstep(1.55,3.05,r)*smoothstep(1.34,3.20,r2);
      vec2 edges=smoothstep(vec2(.002),vec2(.043),p)
                  *(1.-smoothstep(vec2(.957),vec2(.998),p));
      return p+flow*safe*edges;
    }
    vec3 orbit(vec2 p,vec3 center,float angle,float tilt,vec3 base){
      vec2 d=(p-center.xy)*ratio;
      if(abs(d.x)>center.z*4.8||abs(d.y)>center.z*1.85)return base;
      float shadow=length(d)/center.z;
      if(shadow<1.15)return base;
      vec2 plane=rot(angle)*d;
      plane.y/=tilt;
      float r=length(plane)/center.z;
      if(r>4.7||r<1.02)return base;
      float rim=smoothstep(1.15,1.37,shadow);
      float width=smoothstep(1.06,1.47,r)*(1.-smoothstep(3.25,4.7,r));
      float lane=smoothstep(.075,.44,lum(base))*rim*width;
      if(lane<.006)return base;
      float angle0=atan(plane.y,plane.x);
      // Each distance from the centre turns at a different rate. Transfer the
      // original filament texture tangentially, never reposition the silhouette.
      float turn=time*(.42+.14/(.48+r*r));
      float phase=angle0-turn+.42*log(r);
      vec2 spun=rot(-angle)*vec2(cos(phase),sin(phase)*tilt)*r*center.z;
      vec2 near=rot(-angle)*vec2(cos(phase+.17),sin(phase+.17)*tilt)*r*center.z;
      vec3 strands=tex(center.xy+spun/ratio),soft=tex(center.xy+near/ratio);
      // Exchange original texture along the disk, with no added emissive halo.
      // Keep the original warm-to-cold contour and local edge intact.
      vec3 advected=clamp(strands*.88+soft*.12,0.,1.);
      return mix(base,advected,lane*.76);
    }
    vec3 insideCloud(vec2 p,vec2 imagePos,vec4 c,float age,float way,vec3 base){
      if(c.w<.003)return vec3(0.);
      vec2 d=(p-c.xy)*vec2(.77,1.);
      d=rot(way)*d;
      if(abs(d.x)>c.z*1.4||abs(d.y)>c.z*.78)return vec3(0.);
      float y=d.y+.13*d.x+.027*sin(d.x*28.);
      float where=(age-.40)*c.z*1.55;
      float traveling=1.-smoothstep(c.z*.085,c.z*.88,abs(d.x-where));
      float spill=1.-smoothstep(c.z*.07,c.z*.66,abs(y));
      float l=lum(base);
      float ridge=lum(tex(imagePos+vec2(.004,-.005)));
      float shade=lum(tex(imagePos-vec2(.006,-.004)));
      // Bright tissue and the edge of a fold receive the light; holes in the cloud do not.
      float facing=smoothstep(-.04,.11,ridge-shade);
      float tissue=smoothstep(.032,.22,l)*(1.-smoothstep(.46,.90,l));
      float optical=(.18+.82*facing)*tissue*traveling*spill*c.w;
      // Multiply the source color like transmitted light, retaining its own
      // fine grain, cool highlights and occluded dark folds.
      vec3 tint=mix(vec3(.69,.83,1.0),vec3(1.,.74,.53),smoothstep(-.075,.22,base.r-base.b));
      return tint*base*optical*2.7;
    }
    void main(){
      float shadow=length((uv-mainHole.xy)*ratio)/mainHole.z;
      float shadow2=length((uv-smallHole.xy)*ratio)/smallHole.z;
      // The protected dark shape always samples the exact original UV.
      if(shadow<1.15||shadow2<1.15){gl_FragColor=vec4(tex(uv),1.);return;}
      vec2 p=movingImage(uv,shadow,shadow2);
      vec3 base=tex(p);
      vec3 col=orbit(uv,mainHole,.14,.37,base);
      col=orbit(uv,smallHole,.35,.38,col);
      vec3 lightning=(insideCloud(uv,p,activeClouds[0],plumeTime.x,plumeTime.z,base)
                +insideCloud(uv,p,activeClouds[1],plumeTime.y,plumeTime.w,base))
                *smoothstep(1.15,1.58,shadow)*smoothstep(1.15,1.65,shadow2);
      gl_FragColor=vec4(clamp(col+lightning,0.,1.),1.);
    }`;
  const stormSites=[[.32,.173,.13,-.20],[.55,.324,.14,-.59],[.67,.409,.13,-.76],
    [.76,.52,.10,-.71],[.49,.59,.16,.16],[.57,.70,.12,-.32],[.45,.82,.13,.25],[.66,.882,.12,-.58]];
  const lights=new Float32Array(8), stages=new Float32Array(4);
  let gl,program,loc,raf=0,ready=false,starting=false,lost=false,prev=0;
  let movie=clockOrigin%1800,wall=clockOrigin%400;
  let sizeBias=1,slow=0,cloudCycle=-1,picks=[];
  function choose(cycle){
    const p=progress(),x=-pan(p)/W;
    const transform=getComputedStyle(drift).transform;
    const dy=transform==='none'?0:-new DOMMatrixReadOnly(transform).m42;
    const y=(p*extent*scrollShare+dy)/H,x2=x+sw/W,y2=y+sh/H;
    const inside=stormSites.filter(v=>v[0]>=x-.04&&v[0]<=x2+.04&&v[1]>=y+.015&&v[1]<=y2-.021);
    const pool=inside.length?inside:stormSites;
    picks=[pool[cycle%pool.length],pool[(cycle+1)%pool.length]];
  }
  function storm(){
    const id=Math.floor(wall/5);
    if(id!==cloudCycle){cloudCycle=id;choose(id);}
    const now=wall-id*5,a=picks[0],b=picks[1];
    const big=(id%3===0?.48:.34)*ramp(now,.12,.72)*(1-ramp(now,1.08,3.2));
    const echo=.28*ramp(now,1.73,2.32)*(1-ramp(now,2.6,4.36));
    lights.set([a[0],a[1],a[2],big,b[0],b[1],b[2]*.73,echo]);
    stages.set([clamp((now-.22)/2.7,0,1),clamp((now-1.7)/2.4,0,1),a[3],b[3]]);
    gl.uniform4fv(loc.lights,lights);gl.uniform4fv(loc.plume,stages);
  }
  function fit(){
    const px=(sw<700?1000000:1450000)*sizeBias;
    const w=Math.round(Math.sqrt(px/1.5));
    canvas.width=w;canvas.height=Math.round(w*1.5);
    gl.viewport(0,0,canvas.width,canvas.height);
  }
  function playing(){
    return !lost&&!reduced.matches&&!document.hidden&&!body.classList.contains('sky-paused');
  }
  function pulse(now){
    raf=0;
    if(!ready||!playing()){prev=0;return;}
    if(!prev)prev=now-40;
    const elapsed=now-prev;
    if(elapsed>=38){
      if(elapsed>125)slow++;else slow=Math.max(0,slow-1);
      if(slow>=8&&sizeBias>.62){sizeBias*=.83;fit();slow=0;}
      movie+=Math.min(elapsed,105)*.001;wall+=elapsed*.001;prev=now;
      gl.uniform1f(loc.time,movie%2400);storm();
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      if(!body.classList.contains('sky-rendering'))body.classList.add('sky-rendering');
    }
    raf=requestAnimationFrame(pulse);
  }
  function compile(type,s){
    const q=gl.createShader(type);
    gl.shaderSource(q,s);gl.compileShader(q);
    return gl.getShaderParameter(q,gl.COMPILE_STATUS)?q:null;
  }
  function start(){
    if(starting||ready||!playing())return;
    starting=true;
    const url=getComputedStyle(poster).backgroundImage.match(/^url\(["']?(.*?)["']?\)$/)?.[1];
    gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power'});
    if(!url||!gl)return;
    const v=compile(gl.VERTEX_SHADER,vertex),f=compile(gl.FRAGMENT_SHADER,fragment);
    if(!v||!f)return;
    program=gl.createProgram();gl.attachShader(program,v);gl.attachShader(program,f);gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))return;
    const img=new Image();
    img.onload=()=>{
      if(lost)return;
      gl.useProgram(program);
      const buf=gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,buf);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
      const attr=gl.getAttribLocation(program,'vertex');
      gl.enableVertexAttribArray(attr);gl.vertexAttribPointer(attr,2,gl.FLOAT,false,0,0);
      loc={time:gl.getUniformLocation(program,'time'),lights:gl.getUniformLocation(program,'activeClouds[0]'),
        plume:gl.getUniformLocation(program,'plumeTime')};
      const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
      fit();canvas.hidden=false;ready=true;wake();
    };
    img.src=url;
  }
  function wake(){
    if(!playing()){
      if(raf)cancelAnimationFrame(raf);
      raf=0;prev=0;
      if(reduced.matches||lost)body.classList.remove('sky-rendering');
      return;
    }
    if(!ready)start();
    else if(!raf)raf=requestAnimationFrame(pulse);
  }
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;wake();});
  canvas.addEventListener('webglcontextrestored',()=>{lost=false;ready=false;starting=false;wake();});
  window.addEventListener('resize',()=>{if(ready)fit();cloudCycle=-1;},{passive:true});
  window.addEventListener('pageshow',wake);
  document.addEventListener('visibilitychange',wake);
  document.querySelector('.inst-sky-toggle')?.addEventListener('click',wake);
  reduced.addEventListener('change',()=>{measure();wake();});
  if('requestIdleCallback' in window)requestIdleCallback(wake,{timeout:850});
  else setTimeout(wake,260);
})();

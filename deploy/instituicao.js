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
  const frame=canvas.parentElement.parentElement,poster=canvas.previousElementSibling;
  const sky=frame.closest('.inst-sky');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const native=CSS.supports('animation-timeline','scroll(root block)');
  if(native)sky.classList.add('inst-pan-native');
  const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
  const lerp=(a,b,x)=>a+(b-a)*x;
  const ramp=(x,a,b)=>{const z=clamp((x-a)/(b-a),0,1);return z*z*(3-2*z);};
  let W=0,H=0,sw=0,sh=0,extent=0,anchors=[0,0,0],scrollFrame=0;
  const clockOrigin=Date.now()/1000;
  const scrollShare=1;
  // The camera follows only the reader, never an automatic bounce.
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
    const focus=[.688,.529,.708];
    anchors=wide?[0,-.28*(W-sw),-.56*(W-sw)]:
      focus.map(x=>-clamp(x*W-sw*.60,0,W-sw));
    sky.style.setProperty('--inst-world-w',W+'px');
    sky.style.setProperty('--inst-world-h',H+'px');
    for(let i=0;i<anchors.length;i++)sky.style.setProperty('--inst-x'+i,anchors[i]+'px');
    sky.style.setProperty('--inst-travel',extent*scrollShare+'px');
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
    uniform vec4 stellarEvents[3];
    uniform float time;
    const vec2 ratio=vec2(.6666667,1.);
    const vec3 mainHole=vec3(.689,.184,.063);
    const vec3 smallHole=vec3(.774,.869,.009);
    // A small, continuous projected path for the distant system. The whole
    // local painting region is transported, including its dark silhouette.
    vec2 smallView(vec2 p){
      vec2 delta=vec2(.024*sin(time*.058),.013*sin(time*.081+1.3));
      vec2 d=(p-smallHole.xy)/vec2(.109,.077);
      float r=dot(d,d);
      return p-delta*(1.-smoothstep(.25,1.00,r));
    }
    mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
    float lum(vec3 v){return dot(v,vec3(.22,.70,.08));}
    vec3 tex(vec2 p){return texture2D(painting,clamp(p,.001,.999)).rgb;}
    // A coherent velocity field transports the original image, not a light overlay.
    vec2 driftIsland(vec2 p,vec2 pivot,vec2 velocity,vec2 reach){
      vec2 target=(p-pivot)/reach;
      float r=dot(target,target);
      return velocity*exp(-r*r);
    }
    vec2 galaxyView(vec2 p,vec2 centre,vec2 reach,float rate){
      vec2 d=(p-centre)/reach;
      float r=dot(d,d);
      float angle=sin(time*rate)*.28*(1.-smoothstep(.06,1.,r));
      return centre+rot(angle)*d*reach;
    }
    vec2 movingImage(vec2 p,float r){
      float t=time;
      // Different depths have distinct currents. Stretch and carry the
      // painted folds instead of moving the whole background as a card.
      float high=sin(t*.071+p.y*4.-p.x*2.);
      float deep=cos(t*.059+p.x*5.+p.y*3.);
      vec2 flow=vec2(
        high*.023+sin(p.y*10.4-p.x*3.5-t*.135)*.018,
        deep*.017+sin(p.x*8.3+p.y*7.-t*.119)*.013
      );
      flow+=driftIsland(p,vec2(.26,.25),vec2(sin(t*.079),cos(t*.066))*.036,vec2(.29,.15));
      flow+=driftIsland(p,vec2(.66,.49),vec2(-cos(t*.067),sin(t*.051))*.040,vec2(.30,.19));
      flow+=driftIsland(p,vec2(.44,.79),vec2(sin(t*.058),-cos(t*.069))*.045,vec2(.39,.18));
      // Shift whole galaxies gently without adding circular rings.
      flow+=driftIsland(p,vec2(.131,.078),vec2(sin(t*.094),cos(t*.081))*.033,vec2(.13,.080));
      flow+=driftIsland(p,vec2(.260,.157),vec2(-sin(t*.082),sin(t*.091))*.035,vec2(.12,.078));
      flow+=driftIsland(p,vec2(.129,.798),vec2(cos(t*.067),sin(t*.073))*.032,vec2(.13,.080));
      // Keep ambient flow from fetching the same dark silhouette again.
      float clearSmall=smoothstep(.094,.195,length(p-smallHole.xy));
      float safe=smoothstep(1.55,3.05,r)*clearSmall;
      vec2 edges=smoothstep(vec2(.002),vec2(.043),p)
                  *(1.-smoothstep(vec2(.957),vec2(.998),p));
      vec2 q=p+flow*safe*edges;
      q=galaxyView(q,vec2(.131,.078),vec2(.070,.038),.084);
      q=galaxyView(q,vec2(.260,.157),vec2(.053,.043),.106);
      return galaxyView(q,vec2(.129,.798),vec2(.059,.031),.073);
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
      float rim=smoothstep(1.15,1.32,shadow);
      float width=smoothstep(1.04,1.28,r)*(1.-smoothstep(3.50,4.7,r));
      float lane=smoothstep(.061,.32,lum(base))*rim*width;
      if(lane<.006)return base;
      float theta=atan(plane.y,plane.x);
      // The front of the disk has its own projected depth; carry identifiable
      // painted knots along both the near and far sides without moving the edge.
      float turn=time*.72/pow(max(r,1.10),1.5);
      // Read painted knots farther upstream along the projected orbital path.
      // A varying tangential offset leaves the sampled radius unchanged.
      float k=.23*sin(theta*2.-turn*1.65+r*.65)+.14*sin(theta*3.-turn*2.25-r*.40);
      float phase=theta+k;
      vec2 moved=rot(-angle)*vec2(cos(phase),sin(phase)*tilt)*r*center.z;
      vec3 strands=tex(center.xy+moved/ratio);
      float visible=smoothstep(.025,.20,lum(strands));
      vec3 transported=mix(base,strands,visible);
      return mix(base,transported,lane*.85);
    }
    // A young star lights gas already present in the painting. A narrow
    // bipolar outflow picks out existing folds rather than adding a logo/ring.
    vec3 nursery(vec2 p,vec3 gas,vec2 center,float angle,float stage){
      vec2 q=(p-center)*ratio;
      vec2 x=rot(angle)*q;
      if(abs(x.x)>.066||abs(x.y)>.047)return vec3(0.);
      float t=time;
      float breath=.52+.48*stage;
      float density=smoothstep(.026,.20,lum(gas));
      float cocoon=exp(-dot(q*vec2(29.,40.),q*vec2(29.,40.)));
      float along=abs(x.x);
      float width=.0013+.053*along;
      float through=smoothstep(.003,.012,along)*(1.-smoothstep(.035,.060,along));
      float filament=(x.y-.043*x.x)/width;
      float channel=exp(-filament*filament);
      float beads=.66+.34*sin(along*330.-t*1.4);
      float jet=through*channel*beads*(.15+.85*density);
      vec2 seed=q*441.;
      float core=exp(-dot(seed,seed));
      vec3 amber=vec3(1.,.61,.34);
      return breath*(.23*amber*core+.36*gas*amber*cocoon*density+.22*vec3(.64,.83,1.)*jet);
    }
    vec3 frontRibbon(vec2 p,vec3 base){
      float x=p.x-mainHole.x;
      float spine=.199-.105*x-1.25*x*x;
      float y=p.y-spine;
      // Only transport the warm grains already on the foreground ribbon.
      // Low-light pixels and the shape of its dark surroundings stay fixed.
      float lane=(1.-smoothstep(.006,.019,abs(y)))
        *smoothstep(.18,.43,lum(base))*smoothstep(.035,.17,base.r-base.b);
      if(lane<.004)return base;
      float dx=.020*sin(time*.43+x*37.+y*65.)+.010*sin(time*.27-x*71.);
      float xx=x+dx;
      float yy=.199-.105*xx-1.25*xx*xx;
      vec3 carried=tex(vec2(p.x+dx,yy+y));
      return mix(base,carried,lane*smoothstep(.18,.45,lum(carried))*.70);
    }
    vec3 remnant(vec2 p,vec3 base,vec2 center,float energy,float age){
      vec2 q=(p-center)*ratio;
      float r=length(q);
      if(r>.097)return vec3(0.);
      float gas=smoothstep(.024,.23,lum(base));
      // Illuminated existing ejecta; no drawn shockwave or full-screen flash.
      float reach=mix(.021,.086,age);
      float ejecta=1.-smoothstep(reach*.50,reach,r);
      float spark=exp(-r*r*7700.)*(1.-smoothstep(.26,.83,age));
      return vec3(1.,.70,.48)*(base*gas*ejecta*.62+spark*.14)*energy;
    }
    void main(){
      float shadow=length((uv-mainHole.xy)*ratio)/mainHole.z;
      vec2 remote=smallView(uv);
      float shadow2=length((remote-smallHole.xy)*ratio)/smallHole.z;
      // The protected dark shape always samples the exact original UV.
      if(shadow<1.15||shadow2<1.15){
        vec3 still=tex(shadow<1.15?uv:remote);
        gl_FragColor=vec4(shadow<1.15?frontRibbon(uv,still):still,1.);return;
      }
      vec2 p=movingImage(remote,shadow);
      vec3 base=tex(p);
      vec3 col=orbit(uv,mainHole,.14,.37,base);
      col=mix(col,frontRibbon(uv,base),1.-smoothstep(1.15,1.54,shadow));
      col=orbit(remote,smallHole,.35,.38,col);
      vec4 a=stellarEvents[0],b=stellarEvents[1],c=stellarEvents[2];
      vec3 activity=nursery(p,base,a.xy,a.z,a.w)
        +.70*nursery(p,base,b.xy,b.z,b.w)+remnant(p,base,c.xy,c.z,c.w);
      gl_FragColor=vec4(clamp(col+activity,0.,1.),1.);
    }`;
  const events=new Float32Array(12);
  let gl,program,loc,raf=0,ready=false,starting=false,lost=false,prev=0;
  let movie=clockOrigin%1800,wall=clockOrigin;
  let sizeBias=1,slow=0,resizePending=false;
  // Time-derived variants retain their state on reload. Independent clocks mean
  // a newborn and an old remnant can be visible at once, not a shared sequence.
  function rand(n,s){
    let x=(n|0)^Math.imul(s,0x9e3779b9);
    x=Math.imul(x^(x>>>16),0x21f0aaad);x=Math.imul(x^(x>>>15),0x735a2d97);
    return ((x^(x>>>15))>>>0)/4294967296;
  }
  function windowAt(seconds,offset,seed,attack,hold,release){
    const slot=Math.floor((wall+offset)/seconds);
    const local=wall+offset-slot*seconds;
    const start=rand(slot,seed)*Math.max(0,seconds-attack-hold-release-3);
    const elapsed=local-start;
    return {slot,light:ramp(elapsed,0,attack)*(1-ramp(elapsed,attack+hold,attack+hold+release)),
      progress:ramp(elapsed,0,attack+hold+release)};
  }
  function activity(){
    const a=windowAt(179,28,19,16,52,34),b=windowAt(241,89,37,23,72,38);
    const c=windowAt(331,12,59,11,29,96);
    // Pin births to the nebula. Bias variations by a few pixels only during
    // their fades so no object jumps across the scene when the slot changes.
    const k=(a.light*.9)*(rand(a.slot,23)-.5);
    const l=(b.light*.9)*(rand(b.slot,41)-.5);
    const sources=[[.505,.772],[.446,.706],[.682,.799],[.561,.608]];
    const s=sources[Math.floor(rand(c.slot,87)*sources.length)];
    events.set([.480+k*.029,.417+k*.016,-.67+k*.85,a.light,
      .638+l*.024,.330+l*.017,.92+l*.86,b.light,s[0],s[1],c.light,c.progress]);
    gl.uniform4fv(loc.events,events);
  }
  function fit(){
    const px=(sw<700?1000000:1810000)*sizeBias;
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
      gl.uniform1f(loc.time,movie);activity();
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
      loc={time:gl.getUniformLocation(program,'time'),events:gl.getUniformLocation(program,'stellarEvents[0]')};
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
    else {
      if(resizePending){resizePending=false;fit();}
      if(!raf)raf=requestAnimationFrame(pulse);
    }
  }
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;wake();});
  canvas.addEventListener('webglcontextrestored',()=>{lost=false;ready=false;starting=false;wake();});
  window.addEventListener('resize',()=>{if(ready){resizePending=true;wake();}},{passive:true});
  window.addEventListener('pageshow',wake);
  document.addEventListener('visibilitychange',wake);
  document.querySelector('.inst-sky-toggle')?.addEventListener('click',wake);
  reduced.addEventListener('change',()=>{measure();wake();});
  if('requestIdleCallback' in window)requestIdleCallback(wake,{timeout:850});
  else setTimeout(wake,260);
})();

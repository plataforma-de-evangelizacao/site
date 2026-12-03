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

/* The whole sky is one painting. The camera samples different portions of it;
   only the lit matter moves around the fixed silhouettes. */
(() => {
  const canvas = document.querySelector('.inst-sky-render');
  if (!canvas) return;
  const body = document.body;
  const sky = canvas.closest('.inst-sky');
  const poster = canvas.previousElementSibling;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const dims = new Float32Array(4);
  const lights = new Float32Array(8);
  // Positions in the unscaled 1024 × 1536 painting, recorded in texture space.
  const cloudSites = [[.57,.39,.14],[.75,.55,.11],[.46,.64,.13],[.53,.81,.16],
    [.35,.49,.10],[.60,.22,.12],[.69,.67,.12],[.58,.91,.11],[.39,.14,.10]];
  const HUE_ASPECT = 2/3;
  let gl, program, u, raf=0, ready=false, starting=false, lost=false, dirty=true;
  let viewportDirty=true, previous=0, time=0, energy=1, slow=0, fallbackFrame=0;
  let sw=0, sh=0, pageTravel=1, lastDrawnView=-1, cameraRevision=0;
  const vertex = `
    attribute vec2 vertex;
    varying vec2 screen;
    void main(){
      screen=vec2(vertex.x*.5+.5,.5-vertex.y*.5);
      gl_Position=vec4(vertex,0.,1.);
    }`;
  const fragment = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    varying vec2 screen;
    uniform sampler2D painting;
    uniform vec4 camera, lights[2];
    uniform float time;
    const vec2 ratio=vec2(.6666667,1.);
    const vec3 mainHole=vec3(.689,.184,.062);
    const vec3 smallHole=vec3(.774,.869,.009);
    mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
    float luma(vec3 v){return dot(v,vec3(.22,.70,.08));}
    vec3 sampleSky(vec2 p){return texture2D(painting,clamp(p,.001,.999)).rgb;}
    vec3 orbit(vec2 p,vec3 center,float tilt,float depth,vec3 col) {
      vec2 d=(p-center.xy)*ratio;
      if(abs(d.x)>center.z*5.2||abs(d.y)>center.z*2.2) return col;
      float skyR=length(d)/center.z;
      float guardBand=smoothstep(1.04,1.25,skyR);
      if(guardBand<.001)return col;
      vec2 plane=rot(tilt)*d;
      plane.y/=depth;
      float r=length(plane)/center.z;
      if(r>4.9||r<.92)return col;
      float angle=atan(plane.y,plane.x);
      float weight=exp(-pow(abs(r-1.93)*.89,2.))*(1.-smoothstep(3.0,4.9,r))*guardBand;
      float motion=angle-time*(.56+.19/(1.+r*r))+.76*r;
      vec2 at=rot(-tilt)*vec2(cos(motion),sin(motion)*depth)*r*center.z;
      vec3 filament=sampleSky(center.xy+at/ratio);
      float glow=smoothstep(.09,.65,luma(filament));
      float arc=pow(.5+.5*cos(motion*2.+r*2.1),6.);
      float companion=pow(.5+.5*cos(motion*3.-r*3.1+1.4),6.);
      float grain=.55+.45*sin(motion*8.+r*21.);
      float where=smoothstep(.075,.49,luma(col));
      float halo=.24+.76*where;
      // Transport the texture tangentially, with two streams of hot material.
      col=mix(col,col*.63+filament*.52,weight*halo*.72);
      vec3 beam=mix(vec3(.37,.57,.88),vec3(1.,.65,.32),where);
      col+=beam*weight*halo*(arc*(.13+.45*glow)+companion*.18*grain);
      return col;
    }
    vec3 pulse(vec2 p,vec4 data,float dust) {
      if(data.w<.001)return vec3(0.);
      vec2 local=rot(-.23)*(p-data.xy);
      local.y*=1.9;
      float r=length(local);
      if(r>data.z*1.9)return vec3(0.);
      float lit=1.-smoothstep(data.z*.17,data.z*1.9,r);
      vec3 tint=mix(vec3(.57,.69,1.),vec3(.93,.66,.39),data.y*.58);
      return tint*lit*dust*data.w;
    }
    void main(){
      vec2 p=camera.xy+screen*camera.zw;
      vec2 d=(p-mainHole.xy)*ratio,d2=(p-smallHole.xy)*ratio;
      float shadow=length(d)/mainHole.z, shadow2=length(d2)/smallHole.z;
      if(shadow<1.04||shadow2<1.04){
        gl_FragColor=vec4(sampleSky(p),1.);return;
      }
      vec2 flow=vec2(sin(p.y*16.+time*.065)+sin(p.x*12.-time*.051)*.45,
                     cos(p.x*18.-time*.049)+cos(p.y*13.+time*.052)*.5);
      float distanceFromRings=smoothstep(3.0,5.4,shadow)*smoothstep(2.1,4.3,shadow2);
      vec3 col=sampleSky(p+distanceFromRings*flow*vec2(.006,.0035));
      col=orbit(p,mainHole,.16,.32,col);
      col=orbit(p,smallHole,.42,.36,col);
      float dust=smoothstep(.035,.45,luma(col));
      float clear=smoothstep(1.04,1.48,shadow)*smoothstep(1.04,1.55,shadow2);
      col+=(pulse(p,lights[0],dust)+pulse(p,lights[1],dust))*clear;
      gl_FragColor=vec4(clamp(col,0.,1.),1.);
    }`;
  const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
  const ease=(n)=>n*n*(3-2*n);
  const interval=(x,a,b)=>ease(clamp((x-a)/(b-a),0,1));
  const seed=n=>{const t=Math.sin(n*127.1+311.7)*43758.5453;return t-Math.floor(t);};
  function aim() {
    if(viewportDirty) {
      sw=sky.clientWidth;sh=sky.clientHeight;
      pageTravel=Math.max(1,document.documentElement.scrollHeight-sh);
    }
    if(!sw||!sh)return;
    const viewY=reduced.matches?0:clamp(scrollY/pageTravel,0,1);
    const wide=sw/sh>1.18;
    const worldW=Math.max(sw*(wide?1.24:1),sh*2.20*HUE_ASPECT),worldH=worldW/HUE_ASPECT;
    const dx=sw/worldW,dy=sh/worldH;
    const focus=.688-.155*interval(viewY,.14,.60)+.128*interval(viewY,.69,1);
    const left=wide?(1-dx)*.56*interval(viewY,.15,.98):clamp(focus-dx*.60,0,1-dx);
    const top=clamp(viewY*(1-dy),0,1-dy);
    dims.set([left,top,dx,dy]);
    if(!ready||!canPlay()){
      poster.style.setProperty('--mural-w',worldW.toFixed(2)+'px');
      poster.style.setProperty('--mural-h',worldH.toFixed(2)+'px');
      poster.style.setProperty('--mural-x',(-left*worldW).toFixed(2)+'px');
      poster.style.setProperty('--mural-y',(-top*worldH).toFixed(2)+'px');
    }
    dirty=false;cameraRevision++;
  }
  function atmosphere(seconds) {
    const center=dims[1]+dims[3]*.52;
    const cycle=Math.floor(seconds/5),t=seconds-cycle*5;
    const visible=cloudSites.filter(s=>s[1]>dims[1]+.045&&s[1]<dims[1]+dims[3]-.03&&s[0]>dims[0]+.022&&s[0]<dims[0]+dims[2]-.025);
    const source=visible[cycle%visible.length]||[dims[0]+dims[2]*.62,center,.12];
    const echo=visible[(cycle+1)%visible.length]||[dims[0]+dims[2]*.39,center+.065,.08];
    const power=cycle%4===0?.64:.45+seed(cycle+31)*.14;
    const spread=source[2]*(cycle%4===0?1.32:.86+seed(cycle+19)*.33);
    const lit=power*interval(t,.1,.85)*(1-interval(t,1.21,3.80));
    const after=(cycle%3===2?.13:.27)*interval(t,1.8,2.48)*(1-interval(t,2.78,4.5));
    lights.set([source[0],source[1],spread,lit,echo[0],echo[1],echo[2]*.77,after]);
    gl.uniform4fv(u.lights,lights);
  }
  function size() {
    const cap=(sw<680?238000:490000)*energy;
    const factor=Math.min(1,Math.sqrt(cap/(sw*sh)),1280/sw);
    canvas.width=Math.max(2,Math.floor(sw*factor));
    canvas.height=Math.max(2,Math.floor(sh*factor));
    gl.viewport(0,0,canvas.width,canvas.height);
    viewportDirty=false;
  }
  function canPlay(){
    return !lost&&!document.hidden&&!reduced.matches&&!body.classList.contains('sky-paused');
  }
  function frame(now){
    raf=0;
    if(!canPlay()||!ready){previous=0;return;}
    if(dirty)aim();
    const moving=lastDrawnView!==cameraRevision;
    if(!previous)previous=now-36;
    const elapsed=now-previous;
    if(moving||elapsed>=33||viewportDirty){
      slow=elapsed>92?slow+1:Math.max(0,slow-1);
      if(slow>7&&energy>.51){energy*=.76;viewportDirty=true;slow=0;}
      if(viewportDirty)size();
      time+=Math.min(elapsed,240)*.001;previous=now;
      gl.uniform4fv(u.camera,dims);
      gl.uniform1f(u.time,time%2400);
      atmosphere(time);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      lastDrawnView=cameraRevision;
      if(!body.classList.contains('sky-rendering'))body.classList.add('sky-rendering');
    }
    raf=requestAnimationFrame(frame);
  }
  function make(type,code){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,code);gl.compileShader(shader);
    return gl.getShaderParameter(shader,gl.COMPILE_STATUS)?shader:null;
  }
  function start(){
    if(starting||ready||!canPlay())return;
    starting=true;
    const url=getComputedStyle(poster).backgroundImage.match(/^url\(["']?(.*?)["']?\)$/)?.[1];
    gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power'});
    if(!url||!gl)return;
    const v=make(gl.VERTEX_SHADER,vertex),f=make(gl.FRAGMENT_SHADER,fragment);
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
      u={camera:gl.getUniformLocation(program,'camera'),time:gl.getUniformLocation(program,'time'),
         lights:gl.getUniformLocation(program,'lights[0]')};
      const tex=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
      canvas.hidden=false;ready=true;dirty=true;wake();
    };
    img.src=url;
  }
  function refresh(){
    dirty=true;
    if((!ready||!canPlay())&&!fallbackFrame){
      fallbackFrame=requestAnimationFrame(()=>{
        fallbackFrame=0;aim();
        // A scroll while paused shows the still mural at the new position.
        if(!canPlay())body.classList.remove('sky-rendering');
      });
    }
  }
  function wake(){
    if(!canPlay()){
      if(raf)cancelAnimationFrame(raf);
      raf=0;previous=0;refresh();return;
    }
    if(!ready)start();
    else if(!raf)raf=requestAnimationFrame(frame);
  }
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();lost=true;body.classList.remove('sky-rendering');wake();
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    lost=false;ready=false;starting=false;viewportDirty=true;wake();
  });
  window.addEventListener('scroll',refresh,{passive:true});
  window.addEventListener('resize',()=>{viewportDirty=true;refresh();},{passive:true});
  window.addEventListener('pageshow',()=>{viewportDirty=true;refresh();wake();});
  window.addEventListener('load',()=>{viewportDirty=true;refresh();wake();},{once:true});
  document.addEventListener('visibilitychange',wake);
  document.querySelector('.inst-sky-toggle')?.addEventListener('click',wake);
  reduced.addEventListener('change',wake);
  refresh();
  if('requestIdleCallback' in window)requestIdleCallback(wake,{timeout:800});
  else setTimeout(wake,240);
})();

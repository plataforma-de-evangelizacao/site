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

/* The poster stays behind the canvas as the instant, low-power fallback.
   A single bounded WebGL pass moves the original sky, not just overlays. */
(() => {
  const canvas = document.querySelector('.inst-sky-render');
  if (!canvas) return;
  const body = document.body;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const poster = document.querySelector('.inst-sky-art');
  let gl, program, uniforms, texture, raf = 0, loaded = false, loading = false;
  let clock = 0, cloudClock = 0, last = 0, quality = 1, lost = false, dirtySize = true, slow = 0;
  const gal = new Float32Array(12), shape = new Float32Array(12);
  const nova = new Float32Array(8), cloud = new Float32Array(4);
  const clouds = [[.49,.81,.11],[.70,.755,.10],[.32,.845,.105],[.61,.344,.09],[.58,.875,.096],[.26,.317,.10]];
  // Mostly lower clouds, with the upper sky getting an occasional pulse.
  const cloudIntervals = [12,14,11,15,13,10];
  const vertex = `
    attribute vec2 position;
    varying vec2 uv;
    void main() {
      uv = vec2(position.x * .5 + .5, .5 - position.y * .5);
      gl_Position = vec4(position,0.,1.);
    }`;
  const fragment = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    varying vec2 uv;
    uniform sampler2D sky;
    uniform float t;
    uniform vec4 galaxies[3], shapes[3], novae[2], cloudLight;
    const vec2 hole = vec2(.897,.432);
    const vec2 aspect = vec2(1.78,1.);
    mat2 spin(float a) { float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
    float hash(vec2 p) {
      vec3 q=fract(vec3(p.xyx)*.1031);
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    vec3 island(vec2 point, vec4 data, vec4 kind) {
      vec2 local=(point-data.xy)*aspect;
      if (abs(local.x)>data.z*1.65 || abs(local.y)>data.z*1.65 || data.w<.006) return vec3(0.);
      vec2 p=spin(kind.x)*local/max(data.z,.004);
      p.y*=kind.y;
      float r=length(p);
      if(r>1.46) return vec3(0.);
      float a=atan(p.y,p.x)+r*6.2+kind.z;
      float arm=pow(max(0.,.5+.5*cos(a*(kind.w>.7?3.:2.))),4.);
      float threads=.62+.38*cos(a*5.4+r*29.);
      float veil=exp(-2.8*r*r)*(1.-smoothstep(.84,1.45,r));
      float core=exp(-r*10.);
      vec3 tint=mix(vec3(.42,.62,1.),vec3(1.,.67,.47),kind.w);
      return data.w*(tint*veil*(.18+arm*threads*.96)+vec3(.98,.88,.74)*core);
    }
    vec3 flare(vec2 point,vec4 data) {
      vec2 p=(point-data.xy)*aspect;
      if(abs(p.x)>.24 || abs(p.y)>.24 || data.w<.004) return vec3(0.);
      float r=length(p), scale=max(.012,data.z);
      float mist=exp(-r/scale*2.4)*.27;
      float core=exp(-r/scale*11.)*1.1;
      float shock=exp(-abs(r-scale*.82)*120.)*exp(-r*19.)*.09;
      return data.w*(vec3(1.,.44,.18)*(mist+shock)+vec3(1.,.84,.64)*core);
    }
    void main() {
      // Keep the original silhouette and its image coordinates fixed.
      float radius=length((uv-hole)*aspect);
      if (radius < .154) {
        gl_FragColor=vec4(texture2D(sky,uv).rgb,1.);
        return;
      }
      float openSky=smoothstep(.155,.36,radius);
      vec2 flow=vec2(sin(uv.y*7.+t*.071)+.46*sin(uv.x*10.-t*.086),
                      cos(uv.x*6.-t*.056)+.55*sin(uv.y*9.+t*.062));
      vec2 q=uv+flow*vec2(.008,.014)*openSky
                    *(1.-smoothstep(.26,.55,abs(uv.x-.5)));
      vec3 col=texture2D(sky,clamp(q,.001,.999)).rgb;

      // Light diffuses through existing dust. Neither a drawn bolt nor a screen flash.
      if (cloudLight.w>.001) {
        vec2 p=spin(-.24)*((uv-cloudLight.xy)*aspect);
        p.y*=1.8;
        float r=length(p);
        if(r<cloudLight.z*2.1) {
          float spread=1.-smoothstep(cloudLight.z*.22,cloudLight.z*2.1,r);
          float dust=smoothstep(.10,.47,dot(col,vec3(.21,.72,.07)));
          col+=vec3(.32,.49,.72)*spread*dust*cloudLight.w*smoothstep(.155,.22,radius);
        }
      }

      // Only the light and matter in the accretion disk move, not its geometry.
      if(radius<.55 && radius>.148) {
        vec2 m=spin(.21)*((uv-hole)*aspect);
        m.y*=2.55;
        float r=length(m);
        float a=atan(m.y,m.x);
        float arms=pow(max(0.,sin(3.*a+15.*r+t*1.14)),4.);
        float knots=pow(max(0.,sin(7.*a+12.*r+t*.62)),3.);
        float edge=smoothstep(.148,.182,radius);
        float envelope=smoothstep(.17,.21,r)*(1.-smoothstep(.25,.55,r));
        float dustLight=smoothstep(.07,.48,dot(col,vec3(.21,.72,.07)));
        float ribbon=.5+.5*sin(4.*a+19.*r+t*1.51);
        col*=1.+.18*envelope*edge*dustLight*(ribbon-.38);
        col+=mix(vec3(.29,.48,.72),vec3(.72,.46,.25),.5+.5*sin(a+t*.044))
              *arms*(.34+.66*knots)*envelope*edge*.34;
      }

      // Stars have sub-pixel-aware, soft point-spread profiles, no hard dots.
      vec2 starUv=uv*vec2(91.,52.)+vec2(t*.008,-t*.005);
      vec2 cell=floor(starUv);
      float key=hash(cell);
      if(key>.86) {
        vec2 center=.12+.76*vec2(hash(cell+7.2),hash(cell-8.3));
        float r=length(fract(starUv)-center);
        float wid=.05+.052*key;
        float star=exp(-r*r/(wid*wid))*.19+exp(-r*12.)*.033;
        col+=vec3(.63,.78,1.)*star*(.63+.36*sin(t*(.051+key*.056)+key*25.))
             *smoothstep(.154,.20,radius);
      }
      col+=island(uv,vec4(.562,.445,.053,.23+.075*sin(t*.042)),
            vec4(.82+.06*sin(t*.052),1.83,t*.039,.38));
      for(int i=0;i<3;i++) col+=island(uv,galaxies[i],shapes[i])*smoothstep(.153,.194,radius);
      for(int i=0;i<2;i++) col+=flare(uv,novae[i])*smoothstep(.153,.194,radius);
      gl_FragColor=vec4(clamp(col,0.,1.),1.);
    }`;
  const fract = n => n - Math.floor(n);
  const seed = n => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453);
  const blend = (a, b, z) => a + (b - a) * z;
  const ramp = (a, b, x) => {const u = Math.max(0, Math.min(1, (x-a)/(b-a))); return u*u*(3-2*u);};
  function uploadMotion(seconds) {
    const flowClock = seconds % 1800;
    for (let i = 0; i < 3; i++) {
      const phase = (seconds + [42, 81, 159][i]) / [142, 190, 237][i];
      const u = fract(phase), n = Math.floor(phase) * 7 + i * 108 + 1;
      const target = i === 0 || (i === 2 && seed(n + 5) > .61);
      const x = [.25,.44,.54][i] + (seed(n) - .35) * .22;
      const y = [.23,.65,.36][i] + (seed(n + 1) - .5) * .19;
      const inward = Math.pow(u, 1.65);
      const size = (.039 + .041*seed(n+2)) * (target ? 1-.65*inward : .86+.25*u);
      gal.set([target ? blend(x,.897,inward) : x+.15*u,
        target ? blend(y,.435,inward)+Math.sin(u*6.5)*u*(1-u)*.26 : y-.08*u,
        size, (.39+.27*seed(n+3))*ramp(0,.22,u)*(1-ramp(target?.86:.71,1,u))],i*4);
      shape.set([seed(n+4)*3.14+u*.9,1.3+seed(n+5)*1.6,u*2.5+i,seed(n+6)],i*4);
    }
    for (let i = 0; i < 2; i++) {
      const phase = (seconds + [18,87][i]) / [118,177][i];
      const u = fract(phase), n = Math.floor(phase)*11 + i*73;
      nova.set([i===0 && n%3===0 ? .106 : .15+.59*seed(n+3),
        i===0 && n%3===0 ? .121 : .12+.69*seed(n+4),
        .023+u*.105, .64*ramp(0,.16,u)*(1-ramp(.16,.8,u))],i*4);
    }
    const round=Math.floor(cloudClock/75);
    let elapsed=cloudClock-round*75, region=0;
    while(region<cloudIntervals.length-1 && elapsed>=cloudIntervals[region]) {
      elapsed-=cloudIntervals[region++];
    }
    const c=clouds[region];
    const cycle=round*clouds.length+region;
    const onset=.5;
    const length=5.8+seed(cycle+91)*2;
    const glow=.36*ramp(onset,onset+1.8,elapsed)*(1-ramp(onset+2.35,onset+length,elapsed));
    cloud.set([c[0],c[1],c[2],glow]);
    gl.uniform4fv(uniforms.cloud,cloud);
    gl.uniform1f(uniforms.t, flowClock);
    gl.uniform4fv(uniforms.gal, gal);
    gl.uniform4fv(uniforms.shape, shape);
    gl.uniform4fv(uniforms.nova, nova);
  }
  function fit() {
    const rect=canvas.parentElement.getBoundingClientRect();
    const mobile=innerWidth<760;
    const limit=(mobile?280000:500000)*quality;
    const scale=Math.min(mobile?.88:.84,1152/rect.width,Math.sqrt(limit/(rect.width*rect.height)));
    canvas.width=Math.max(2,Math.floor(rect.width*scale));
    canvas.height=Math.max(2,Math.floor(rect.height*scale));
    gl.viewport(0,0,canvas.width,canvas.height);
    dirtySize=false;
  }
  function canPlay() {
    return !lost && !document.hidden && !reduced.matches && !body.classList.contains('sky-paused');
  }
  function frame(now) {
    raf=0;
    if(!loaded || !canPlay()) {last=0;return;}
    if(!last) last=now-42;
    const elapsed=now-last;
    if(elapsed>=39 || dirtySize) {
      if(elapsed>92) slow++; else slow=Math.max(0,slow-1);
      if(slow>8 && quality>.58) {quality*=.78;dirtySize=true;slow=0;}
      if(dirtySize) fit();
      clock+=Math.min(elapsed,95)*.001;
      cloudClock+=elapsed*.001;
      last=now;
      uploadMotion(clock);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      body.classList.add('sky-rendering');
    }
    raf=requestAnimationFrame(frame);
  }
  function compile(type,source) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) return null;
    return shader;
  }
  function start() {
    if(loading || loaded || !canPlay()) return;
    const url = getComputedStyle(poster).backgroundImage.match(/^url\(["']?(.*?)["']?\)$/)?.[1];
    if(!url) return;
    loading=true;
    gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power'});
    if(!gl) return;
    const v=compile(gl.VERTEX_SHADER,vertex), f=compile(gl.FRAGMENT_SHADER,fragment);
    if(!v || !f) return;
    program=gl.createProgram();
    gl.attachShader(program,v);
    gl.attachShader(program,f);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) return;
    const image=new Image();
    image.onload=() => {
      if(lost) return;
      gl.useProgram(program);
      const buffer=gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
      const position=gl.getAttribLocation(program,'position');
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
      uniforms={t:gl.getUniformLocation(program,'t'),cloud:gl.getUniformLocation(program,'cloudLight'),
        gal:gl.getUniformLocation(program,'galaxies[0]'),
        shape:gl.getUniformLocation(program,'shapes[0]'),
        nova:gl.getUniformLocation(program,'novae[0]')};
      texture=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      canvas.hidden=false;
      dirtySize=true;
      loaded=true;
      wake();
    };
    image.src=url;
  }
  function wake() {
    if(reduced.matches) body.classList.remove('sky-rendering');
    if(!canPlay()) {
      if(raf) cancelAnimationFrame(raf);
      raf=0; last=0; return;
    }
    if(!loaded) start();
    else if(!raf) raf=requestAnimationFrame(frame);
  }
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    lost=true;
    body.classList.remove('sky-rendering');
    wake();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost=false; loading=false; loaded=false;
    wake();
  });
  window.addEventListener('resize', () => {dirtySize=true;},{passive:true});
  document.addEventListener('visibilitychange',wake);
  document.querySelector('.inst-sky-toggle')?.addEventListener('click',wake);
  reduced.addEventListener('change',wake);
  if ('requestIdleCallback' in window) requestIdleCallback(wake,{timeout:1200});
  else setTimeout(wake,420);
})();

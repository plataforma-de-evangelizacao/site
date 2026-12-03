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
  const nova = new Float32Array(8), cloud = new Float32Array(8);
  const clouds = [[.49,.81,.15],[.285,.58,.10],[.69,.76,.12],[.61,.344,.105],
    [.34,.85,.14],[.275,.36,.096],[.60,.865,.115],[.37,.64,.10]];
  const cloudInterval = 5;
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
    uniform vec4 galaxies[3], shapes[3], novae[2], cloudLight[2];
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
    float column(vec2 p,vec2 foot,float length,float width,float tilt) {
      float rise=(foot.y-p.y)/length;
      float bend=tilt*rise+.011*sin(8.*rise+foot.x*59.);
      float dx=abs(p.x-foot.x-bend);
      float w=width*(1.-.56*clamp(rise,0.,1.));
      return (1.-smoothstep(w*.42,w*1.4,dx))*smoothstep(-.12,.18,rise)
                                     *(1.-smoothstep(.77,1.06,rise));
    }
    vec3 dustCurtains(vec2 p) {
      float left=(1.-smoothstep(.38,.53,p.x))*smoothstep(.12,.21,p.x);
      float low=smoothstep(.68,.9,p.y)*(1.-smoothstep(.71,.88,p.x));
      if(left+low<.01) return vec3(0.);
      vec2 drift=vec2(t*.0007,t*.0003);
      // Repurpose the filament texture already in the painting; no extra image.
      vec3 coarse=texture2D(sky,fract(p*vec2(1.23,.89)+vec2(.16,.37)+drift)).rgb;
      vec3 fine=texture2D(sky,fract(p*vec2(2.3,1.72)+vec2(.62,.18)-drift)).rgb;
      float grain=clamp(dot(coarse*1.1+fine*.65,vec3(.22,.69,.09)),0.,1.);
      vec2 q=p+vec2((grain-.34)*.046,0.);
      float towers=max(column(q,vec2(.225,.79),.55,.059,.035),
                   max(.9*column(q,vec2(.30,.81),.42,.050,.032),
                       .65*column(q,vec2(.376,.79),.36,.059,-.022)));
      float detail=.28+grain*1.64;
      float edge=4.*towers*(1.-towers);
      vec3 ridge=mix(vec3(.072,.143,.235),vec3(.34,.21,.15),grain);
      vec3 pillar=left*(ridge*towers*.62+vec3(.11,.145,.19)*edge*.60)*detail;
      float bed=smoothstep(.18,.73,grain);
      vec3 bottom=low*mix(vec3(.035,.082,.13),vec3(.24,.162,.105),bed)*(.33+.55*bed);
      return pillar+bottom;
    }
    vec3 cloudPulse(vec2 p, vec4 light, float dust, float radius) {
      if(light.w<.001) return vec3(0.);
      vec2 local=spin(-.24)*((p-light.xy)*aspect);
      local.y*=1.55;
      float r=length(local);
      float spread=1.-smoothstep(light.z*.17,light.z*2.1,r);
      return mix(vec3(.51,.64,.87),vec3(.85,.67,.47),.30*light.x)
        *spread*dust*light.w*smoothstep(.155,.22,radius);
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

      col+=dustCurtains(uv);
      // A broad distant pulse and occasional smaller echoes light the clouds.
      float dust=smoothstep(.04,.44,dot(col,vec3(.21,.72,.07)));
      col+=cloudPulse(uv,cloudLight[0],dust,radius);
      col+=cloudPulse(uv,cloudLight[1],dust,radius);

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
        float phase=a-t*.63+2.45*r;
        float ribbon=pow(.5+.5*cos(phase),4.)+.52*pow(.5+.5*cos(phase-2.35),6.);
        float br=(r-.30)*7.5;
        float band=exp(-br*br);
        // Carry actual filaments from the painting around the ellipse.
        // The shadow and the outer contour always retain their original coordinates.
        float travel=a-t*(.34+.19*exp(-r*2.))+1.23*r;
        vec2 track=spin(-.21)*vec2(cos(travel)*r,sin(travel)*r/2.55);
        vec3 moving=texture2D(sky,clamp(hole+track/aspect,.001,.999)).rgb;
        float mist=smoothstep(.14,.69,dot(moving,vec3(.21,.72,.07)));
        float material=band*envelope*edge*(.42+.58*dustLight);
        col=mix(col,col*.80+moving*.47,material*.63);
        col+=vec3(.39,.57,.82)*mist*material*.16;
        col*=1.+.31*band*edge*dustLight*(ribbon-.40);
        col+=mix(vec3(.29,.48,.72),vec3(.72,.46,.25),.5+.5*sin(a+t*.044))
              *envelope*edge*(arms*(.34+.66*knots)*.29+ribbon*band*(.06+.31*dustLight));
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
    const cycle=Math.floor(cloudClock/cloudInterval);
    const elapsed=cloudClock-cycle*cloudInterval;
    const c=clouds[cycle%clouds.length];
    const amp=cycle%4===0?.65:.31+.24*seed(cycle+91);
    const width=cycle%4===0?1.16:.82+.22*seed(cycle+71);
    const glow=amp*ramp(.15,1.0,elapsed)*(1-ramp(1.25,3.9,elapsed));
    const echo=clouds[(cycle+3)%clouds.length];
    const after=cycle%3!==2 ? .26*ramp(1.95,2.8,elapsed)*(1-ramp(3.12,4.65,elapsed)) : 0;
    cloud.set([c[0],c[1],c[2]*width,glow,echo[0],echo[1],echo[2]*.75,after]);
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
    return !lost && !document.hidden && !reduced.matches && !body.classList.contains('sky-paused') && !body.classList.contains('sky-chapter-full');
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
      uniforms={t:gl.getUniformLocation(program,'t'),cloud:gl.getUniformLocation(program,'cloudLight[0]'),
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
  document.addEventListener('inst-sky-chapter',wake);
  document.querySelector('.inst-sky-toggle')?.addEventListener('click',wake);
  reduced.addEventListener('change',wake);
  if ('requestIdleCallback' in window) requestIdleCallback(wake,{timeout:1200});
  else setTimeout(wake,420);
})();

/* One viewport, three painted regions. The transition follows scroll, not a timer. */
(() => {
  const layers=[...document.querySelectorAll('[data-sky-anchor]')].map(el=>({
    el,img:el.querySelector('img'),anchor:document.getElementById(el.dataset.skyAnchor),
    load:false,ready:false,top:0,
  })).filter(layer=>layer.anchor && layer.img);
  if(!layers.length) return;
  const body=document.body;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let raf=0,measure=true,covered=false,height=0;
  const paint=() => {
    raf=0;
    const y=window.scrollY;
    if(measure) {
      height=window.innerHeight;
      for(const l of layers) l.top=l.anchor.getBoundingClientRect().top+y;
      measure=false;
    }
    let cover=0;
    for(const l of layers) {
      const start=Math.max(.50*height,l.top-.55*height);
      if (!l.load && (l===layers[0] || y+height*1.35>=start)) {
        l.load=true;
        l.img.addEventListener('load',()=>{l.ready=true;schedule();},{once:true});
        l.img.src=l.img.dataset.src;
      }
      if(!l.ready) continue;
      const frac=Math.max(0,Math.min(1,(y-start)/(height*.70)));
      const cut=reduced.matches||body.classList.contains('sky-paused');
      const alpha=cut ? Number(frac>.47) : frac*frac*(3-2*frac);
      const shift=cut ? 0 : Math.max(-1,Math.min(1,(y-l.top+.39*height)/(1.36*height)));
      l.el.style.setProperty('--sky-opacity',alpha.toFixed(4));
      l.el.style.setProperty('--sky-shift',Math.round(shift*.051*height)+'px');
      const pan=Math.max(0,Math.min(1,(y-start-.56*height)/(.76*height)));
      l.el.style.setProperty('--sky-pan',cut?'65%':Math.round(13+59*pan)+'%');
      l.alpha=alpha;
      cover=1-(1-cover)*(1-alpha);
    }
    let occluded=false;
    for(let i=layers.length-1;i>=0;i--) {
      const l=layers[i];
      l.el.classList.toggle('is-visible',!occluded && (l.alpha||0)>.025);
      if(l.alpha>.982) occluded=true;
    }
    const full=cover>.992;
    if(full!==covered) {
      covered=full;
      body.classList.toggle('sky-chapter-full',full);
      document.dispatchEvent(new Event('inst-sky-chapter'));
    }
  };
  const schedule=()=>{if(!raf)raf=requestAnimationFrame(paint);};
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',()=>{measure=true;schedule();},{passive:true});
  window.addEventListener('pageshow',()=>{measure=true;schedule();});
  reduced.addEventListener('change',schedule);
  document.querySelector('.inst-sky-toggle')?.addEventListener('click',schedule);
  // Appended scenery must not displace text or delay the opening.
  if(document.readyState==='complete') schedule();
  else window.addEventListener('load',schedule,{once:true});
})();

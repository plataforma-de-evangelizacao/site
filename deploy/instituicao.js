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

// The scene is decorative; all content and the static fallback work without JS.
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

/* The panoramic scene is generated analytically. No image samples or video. */
(() => {
  const canvas=document.querySelector('.inst-sky-render');
  if(!canvas)return;
  const body=document.body;
  const frame=canvas.parentElement.parentElement;
  const sky=frame.closest('.inst-sky');
  // Render only the visible scene; the static panorama remains behind it.
  sky.insertBefore(canvas,sky.querySelector('.inst-sky-shade'));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
  const lerp=(a,b,x)=>a+(b-a)*x;
  const ramp=(x,a,b)=>{const z=clamp((x-a)/(b-a),0,1);return z*z*(3-2*z);};
  let sw=0,sh=0,duringScrollUntil=0;
  const clockOrigin=Date.now()/1000;
  // One stationary viewport composition. Reading never moves the sky's camera.
  function measure(){sw=sky.clientWidth;sh=sky.clientHeight;}
  window.addEventListener('resize',measure,{passive:true});
  window.addEventListener('pageshow',measure);
  measure();

  const vertex=`
    attribute vec2 vertex;
    varying vec2 uv;
    uniform vec4 viewportMap;
    void main(){
      uv=viewportMap.xy+vec2(vertex.x*.5+.5,.5-vertex.y*.5)*viewportMap.zw;
      gl_Position=vec4(vertex,0.,1.);
    }`;
  const fragment=`
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    varying vec2 uv;
    uniform vec4 stellarEvents[3];
    uniform float time;
    uniform float detail;
    uniform sampler2D dustAtlas;
    uniform float dustPass;
    uniform vec4 routes[4];
    uniform vec4 convergence;
    uniform vec4 cloudLight;
    uniform vec4 sceneActs;
    uniform vec4 galaxyViews;
    uniform vec4 lensActs;
    uniform vec4 remoteEvents[2];
    uniform vec2 ratio;
    const vec3 cold=vec3(.12,.34,.75);
    const vec3 warm=vec3(1.,.49,.20);
    mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
    float h(vec2 p){
      vec3 v=fract(vec3(p.xyx)*.1031);
      v+=dot(v,v.yzx+33.33);
      return fract((v.x+v.y)*v.z);
    }
    float noise(vec2 p){
      vec2 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),
                 mix(h(i+vec2(0.,1.)),h(i+vec2(1.)),f.x),f.y);
    }
    float fBm(vec2 p){
      float v=.52*noise(p);
      p=mat2(1.72,1.06,-1.06,1.72)*p+vec2(4.2,8.9);
      v+=.25*noise(p);
      if(detail<.2)return v+.112;
      p=mat2(1.65,-1.21,1.21,1.65)*p+vec2(4.1,1.7);
      v+=.128*noise(p);
      if(detail<.5)return v+.048;
      p=mat2(1.93,.87,-.87,1.93)*p+vec2(-3.1,7.2);
      return v+.065*noise(p)+.032*noise(p*2.13);
    }
    float soft(float x){return 1./(1.+x*x);}
    float stars(vec2 p,float scale,float gain){
      vec2 g=p*scale,i=floor(g);
      float id=h(i);
      vec2 jitter=vec2(h(i+9.1),h(i+27.8))*.54+.23;
      float r=length(fract(g)-jitter);
      float s=.033+.045*id*id;
      float active=smoothstep(.72,.997,id);
      float point=(1.-smoothstep(s*.23,s+.023,r));
      float bloom=(1.-smoothstep(s*.55,s*2.0,r))*id*id*.21;
      return gain*active*(point+bloom)*(.94+.06*sin(id*51.+time*.17));
    }
    vec3 galaxy(vec2 p,vec2 at,float size,float tilt,float angle,float speed){
      // A projected stellar disk, not a point light. Keep distant instances cheap.
      vec2 d=rot(angle)*((p-at)*ratio/size);
      d.y/=tilt;
      float rr=dot(d,d);
      if(rr>2.14)return vec3(0.);
      float r=sqrt(rr);
      float phase=time*speed;
      float theta=atan(d.y,d.x);
      vec2 grainUV=d*vec2(34.,39.);
      float grains=noise(grainUV+vec2(cos(phase),sin(phase))*2.);
      float core=exp(-r*7.);
      float taper=1.-smoothstep(.69,1.45,r);
      float coarse=noise(d*8.1+vec2(3.27,1.71));
      float twist=theta*2.-4.6*log(max(.077,r))+phase+(coarse-.5)*.85;
      float arms=pow(.5+.5*cos(twist),3.1);
      float dust=pow(.5+.5*cos(twist-.96),5.4)*(.42+.58*coarse);
      float diskGlow=exp(-r*1.98)*taper*(.76-.48*dust);
      float armGlow=exp(-r*1.36)*taper*arms*(.55+.45*coarse);
      vec3 bulge=mix(vec3(.98,.52,.22),vec3(1.0,.90,.72),clamp(core*1.65,0.,1.));
      vec3 body=vec3(.32,.24,.30)*diskGlow;
      vec3 clumps=mix(vec3(.27,.47,.91),vec3(.96,.56,.39),smoothstep(.23,.80,coarse));
      float knots=smoothstep(.64,.93,grains)*armGlow;
      float scale=smoothstep(.023,.090,size);
      return bulge*core*(.61+scale*.42)+body+clumps*(armGlow*(.58+.37*scale)+knots*.86);
    }
    float pillar(vec2 p,vec2 at,float width,float height,float lean,float grain){
      vec2 v=p-at;
      float y=v.y/height;
      float axis=lean*y+.009*sin(5.5*y)+.014*(grain-.5);
      float edge=abs(v.x-axis)/(width*(.65+.35*smoothstep(.0,.95,y)));
      float cap=-min(y,0.)*7.;
      float tip=sqrt(edge*edge+cap*cap);
      return (1.-smoothstep(.57,1.26,tip+(grain-.53)*.46))*(1.-smoothstep(.78,1.40,y));
    }
    vec3 nebula(vec2 p,out float density){
      // Three differently moving layers of dust and gas, in one shared panorama.
      vec2 q=p*vec2(8.1,12.0);
      vec2 w=vec2(fBm(q*.63+vec2(time*.029,1.4)),fBm(q*.59+vec2(5.5,-time*.025)))-.48;
      vec2 d=q+w*vec2(3.6,4.2);
      float n=fBm(d+vec2(-time*.035,time*.017));
      float grain=noise(d*12.1+vec2(-time*.064,0.));
      float knots=noise(d*5.8+vec2(6.7,time*.030));
      float diagonal=.54+(p.x-.5)*.59+.081*sin(p.x*11.7);
      float arch=.187+.057*sin(p.x*7.8+1.9)-.17*(p.x-.48);
      float lower=.756+.053*sin(p.x*12.)+.15*(p.x-.55);
      float blue=exp(-((p.y-diagonal)*(p.y-diagonal)*20.25));
      float amber=exp(-((p.y-arch)*(p.y-arch)*225.))*.44+exp(-((p.y-lower)*(p.y-lower)*70.56))*.66;
      float support=max(blue*.96,amber*.80);
      density=smoothstep(.32,.65,n)*support;
      float fold=exp(-abs(n-.492+(knots-.48)*.085)*25.)*smoothstep(.22,.82,support)*(0.56+0.44*knots);
      float scatterFold=pow(fold,2.)*(.32+.68*knots);
      float filigree=pow(max(0.,1.-abs(noise(d*2.7)-.46)*2.1),10.)*density;
      float attenuation=1.-smoothstep(.63,.76,n)*.58;
      vec3 cobalt=vec3(.033,.143,.248);
      vec3 ember=vec3(.31,.096,.050);
      vec3 violet=vec3(.126,.069,.238);
      float cool=fBm(d*.62+vec2(7.8,1.9));
      vec3 coolDust=mix(cobalt,violet,smoothstep(.36,.72,cool)*.82);
      vec3 dust=mix(coolDust,ember,clamp(amber*1.44+w.x,0.,.86));
      // Different irregular silhouettes emerge from a shared cloud bank.
      float columns=max(pillar(p,vec2(.485,.231),.028,.280,-.061,knots),
        max(pillar(p,vec2(.565,.317),.021,.250,-.052,grain),
            pillar(p,vec2(.625,.386),.016,.200,-.038,knots)));
      float bank=smoothstep(.36,.79,blue)*density;
      density=max(density,columns*(.56+.36*n));
      float rim=smoothstep(.02,.29,columns)*(1.-smoothstep(.39,.82,columns));
      vec3 opaque=mix(vec3(.011,.016,.030),dust*.55,smoothstep(.25,.73,n));
      vec3 cloud=dust*(.18+density*1.55)*support + attenuation*
        (mix(vec3(.062,.212,.42),vec3(.57,.225,.10),clamp(amber*1.39,0.,.92))
        *(fold*.51+filigree*.49)*(.41+grain*.71))
        +scatterFold*attenuation*mix(vec3(.10,.35,.49),vec3(.55,.263,.085),amber)*.48;
      vec3 edgeLight=mix(vec3(.23,.54,.60),vec3(.69,.36,.12),smoothstep(.32,.78,knots));
      return mix(cloud,opaque,max(columns*.86,bank*.48))
        +rim*edgeLight*(.29+.58*grain);
    }
    vec3 disk(vec2 p,vec2 center,float radius,float tilt,float angle,vec3 col,float intensity,bool primary){
      vec2 q=rot(angle)*((p-center)*ratio/radius);
      if(abs(q.x)>4.9||abs(q.y)>2.65)return col;
      float r=length(q),a=atan(q.y,q.x);
      float aa=primary ? max(.024,.044/(.38+.62*detail)) : .055;
      float silhouette=1.-smoothstep(1.-aa,1.+aa,r);
      float lane=length(vec2(q.x,q.y/tilt));
      float rate=.63/pow(max(lane,1.01),1.5);
      float orbitPhase=a-time*rate;
      vec2 stream=vec2(lane*4.8, sin(orbitPhase)*2.4+cos(orbitPhase*2.)*1.4);
      float eddies=.71*noise(stream)+.29*noise(stream*2.13+vec2(3.3,7.1));
      float filaments=.5+.5*sin(lane*8.4+sin(orbitPhase*2.)*1.8+eddies*5.2);
      float grain=.43+.40*smoothstep(.15,.85,eddies)+.17*filaments*eddies;
      float born=smoothstep(1.01,1.24,lane)*(1.-smoothstep(2.52,4.55,lane));
      float sheet=born*grain*exp(-max(0.,lane-1.05)*.82)*(1.-silhouette);
      float doppler=.64+.36*(1.-smoothstep(-1.75,1.67,q.x));
      if(primary){
        // A broad curved image of the far disk, asymmetric and brightest
        // where it joins the foreground stream. No uniform neon outline.
        float side=smoothstep(-.08,.12,q.y);
        float ringCenter=mix(1.18,1.09,side);
        float ringWidth=mix(.143,.069,side)+.20*aa;
        float lr=length(vec2(q.x*.975,q.y*(.93+.07*side)));
        float arcDistance=(lr-ringCenter)/ringWidth;
        float arc=exp(-arcDistance*arcDistance);
        float breakup=grain*(.66+.34*eddies);
        float band=.69+.31*sin(lr*56.+eddies*4.+sin(a*2.)*.6);
        float wrap=arc*(1.-silhouette)*breakup*band*mix(1.,.51,side);
        float halo=exp(-abs(lr-ringCenter)*6.3)*(1.-silhouette)*.16;
        float lift=.19-.054*q.x*q.x;
        float offset=q.y-lift;
        float spread=.06+.026*abs(q.x)+.29*aa;
        float streak=.56+.44*noise(vec2(q.x*8.7-time*.23,offset*30.+eddies*1.3));
        float scaled=offset/spread;
        float cross=exp(-scaled*scaled)*streak*
          (1.-smoothstep(.55,3.6,abs(q.x)));
        float wisps=exp(-abs(offset)*7.5)*sheet*.44;
        float hot=(wrap*1.20+cross*1.19+halo+wisps)*doppler;
        float broad=(sheet*.77+wrap*.34+halo*.65)*doppler;
        vec3 copper=mix(vec3(1.,.32,.102),vec3(.18,.44,.78),side*.47+lensActs.z*.13)*broad;
        vec3 cream=mix(vec3(1.,.62,.38),vec3(1.,.93,.84),smoothstep(.13,1.02,hot))*hot;
        float filament=exp(-abs(lr-1.028)/(aa*.55+.014))*(1.-silhouette)*.11;
        return col*(1.-silhouette*intensity*.997)+(copper+cream+vec3(.67,.83,1.)*filament)*intensity;
      }
      // Lensed image of the far gas above the dark shadow.
      float lensR=length(vec2(q.x,q.y*(.83+.16*smoothstep(-.45,.65,q.y))));
      float rear=exp(-abs(lensR-1.12)*13.5)*(1.-silhouette);
      rear*=.38+.62*(1.-smoothstep(-.55,.30,q.y));
      float ray=exp(-abs(lensR-1.035)*42.)*(1.-silhouette)*(.13+.16*eddies);
      float arcGrain=.66+.34*smoothstep(.10,.85,eddies);
      // Front crossing is part of the disk, not an oscillation of the shadow.
      float curve=.24-.064*q.x*q.x;
      float dy=q.y-curve;
      float frontFlakes=.40+.60*noise(vec2(q.x*13.-time*.55,dy*53.+eddies*2.));
      float front=exp(-(dy*dy*320.))*
        (1.-smoothstep(.26,2.72,abs(q.x)))*frontFlakes;
      float diffuseRear=rear*.17*grain;
      float emission=(sheet*.96+rear*arcGrain*.60+diffuseRear+ray+front*.85)*doppler;
      vec3 gold=mix(vec3(.83,.22,.05),vec3(1.0,.79,.49),clamp(emission*1.12,0.,1.));
      vec3 dark=col*(1.-silhouette*intensity*.98);
      return dark+gold*emission*intensity;
    }
    vec3 binaryStar(vec2 p,float cloud){
      vec2 d=(p-vec2(.337,.637))*ratio;
      if(dot(d,d)>.0021)return vec3(0.);
      float t=time*.29;
      vec2 orbit=vec2(.014*cos(t),.006*sin(t));
      float a=exp(-length(d-orbit)*153.);
      float b=exp(-length(d+orbit*.62)*195.);
      return (vec3(1.,.75,.43)*a*.64+vec3(.43,.71,1.)*b*.52)*(1.-cloud*.45);
    }
    vec3 ignition(vec2 p,vec4 event,float density,float gain){
      vec2 d=(p-event.xy)*ratio;
      float r=length(d);
      if(r>.157||event.z<.003)return vec3(0.);
      float energy=event.z,age=event.w;
      float theta=atan(d.y,d.x);
      float f=noise(d*62.+vec2(1.8,3.1));
      float rays=.42+.58*noise(vec2(cos(theta),sin(theta))*9.2);
      float expanding=mix(.008,.127,age);
      float shellDist=(r-expanding*(.84+.25*rays))/(.006+age*.012);
      float shell=exp(-shellDist*shellDist)*(.30+.70*rays)*(.34+.66*f);
      float filaments=exp(-abs(r-expanding*.82)*58.)*pow(rays,3.)*f;
      float first=1.-smoothstep(.055,.27,age);
      float nucleus=exp(-r*257.)*first;
      float wash=exp(-r*29.)*(.34+.66*density)*first;
      vec3 hot=mix(vec3(.95,.22,.083),vec3(.44,.59,1.),smoothstep(.39,.77,rays));
      return gain*energy*(hot*(shell*.77+filaments*.29)+vec3(.78,.85,1.)*nucleus*1.12
        +vec3(.53,.42,.72)*wash*.43);
    }
    vec3 distantRemnant(vec2 p,vec4 event,float foreground,float style){
      if(event.z<.01)return vec3(0.);
      vec2 d=(p-event.xy)*ratio;
      float reach=.039+.011*style;
      float ds=dot(d,d);
      if(ds>reach*reach)return vec3(0.);
      float r=sqrt(ds);
      float age=event.w;
      float expansion=mix(.005,reach*.83,age);
      float fragment=.57+.43*noise(d*190.+vec2(style*5.4,2.8));
      float dr=(r-expansion)/(.0036+.0054*age);
      float shell=exp(-dr*dr)*fragment;
      float core=(1.-smoothstep(.09,.41,age))*exp(-r*175.);
      vec3 radiation=mix(vec3(.57,.39,.87),vec3(.92,.43,.21),style);
      return (radiation*shell*.77+vec3(.71,.83,1.)*core*.67)*event.z*foreground;
    }
    vec3 axialLight(vec2 p,vec2 at,float activity){
      if(activity<.015)return vec3(0.);
      vec2 d=rot(-.20)*((p-at)*ratio);
      float width=.0017+.036*abs(d.y);
      float x=(d.x-.009*sin(d.y*16.))/width;
      if(abs(x)>3.1 || abs(d.y)>.45)return vec3(0.);
      float mid=smoothstep(.052,.130,abs(d.y));
      float beam=exp(-x*x*1.3)*exp(-abs(d.y)*6.4)*mid;
      float spine=exp(-abs(x)*4.5)*exp(-abs(d.y)*4.5)*mid;
      return (vec3(.065,.24,.59)*beam+vec3(.42,.67,1.)*spine*.31)*activity;
    }
    vec3 cradle(vec2 p,vec4 event,float density){
      vec2 q=(p-event.xy)*ratio;
      if(length(q)>.076)return vec3(0.);
      float depth=exp(-length(q)*28.);
      vec2 beam=rot(event.z)*q;
      float line=exp(-abs(beam.y)*330.)*exp(-abs(beam.x)*38.);
      float drift=.68+.32*sin(time*.68-abs(beam.x)*230.);
      return (vec3(1.,.67,.40)*exp(-length(q)*375.)*.59
        +vec3(.38,.56,.97)*line*drift*.13+
        vec3(.36,.32,.62)*density*depth*.49)*(.37+.63*event.w);
    }
    void main(){
      float density=0.;
      // Render the multiscale dust field in horizontal strips when idle, then
      // transport it at more than one depth without rerunning noise per pixel.
      if(dustPass>.5){
        vec3 cached=nebula(uv,density);
        gl_FragColor=vec4(cached,density);
        return;
      }
      float a=time*.021;
      vec2 nearUV=uv+vec2(sin(a+uv.y*5.7)*.013,cos(a*.84+uv.x*6.2)*.011);
      vec2 farUV=uv+vec2(-sin(a*.73+uv.y*4.4)*.018,sin(a*.49+uv.x*3.2)*.009);
      vec4 nearer=texture2D(dustAtlas,vec2(nearUV.x,1.-nearUV.y));
      vec4 farther=texture2D(dustAtlas,vec2(farUV.x,1.-farUV.y));
      density=nearer.a*.76+farther.a*.24;
      vec3 gas=nearer.rgb*.78+farther.rgb*.22;
      vec2 dawnUv=(nearUV-vec2(.673+sceneActs.y*.069,.263))*vec2(3.85,6.75);
      float beam=exp(-dot(dawnUv,dawnUv))*sceneActs.x;
      float rim=smoothstep(.12,.42,density)*(1.-smoothstep(.54,.87,density));
      gas+=vec3(.46,.225,.087)*beam*(.13+.87*rim);
      // Apply the local lens warp only to far stars; the camera never moves.
      vec2 sky=uv*ratio;
      vec2 offset=(uv-routes[0].xy)*ratio;
      float lensRadius=routes[3].x;
      float len2=dot(offset,offset);
      float effect=1.-smoothstep(1.1,7.0,len2/(lensRadius*lensRadius));
      sky-=offset*(lensRadius*lensRadius/(len2+lensRadius*lensRadius*.08))*.97*effect;
      float scatter=stars(sky,166.,.47)+stars(sky-vec2(.081,.041),83.,.56);
      if(detail>.45)scatter+=stars(sky+vec2(.013,.006),253.,.36);
      float obscurity=exp(-density*1.75);
      vec3 night=vec3(.006,.013,.030)+gas+vec3(.77,.84,1.)*scatter*obscurity;
      float farCover=1.-nearer.a*.68;
      night+=farCover*.71*galaxy(uv,routes[1].xy,.036,.66,.68,.041);
      night+=farCover*.53*galaxy(uv,routes[1].zw,.023,.43,-.83,-.035);
      // A sparse, more distant group: real projected disks, not extra star dots.
      vec2 group=vec2(.244,.599)+vec2(sin(time*.009)*.018,cos(time*.013)*.022);
      night+=farCover*.54*galaxy(uv,group,.025,.73,.27,.030);
      night+=farCover*.44*galaxy(uv,group+vec2(.073,.067),.018,.51,-.91,-.024);
      night+=farCover*.42*galaxy(uv,group+vec2(-.089,.046),.022,.60,.83,.025);
      night+=distantRemnant(uv,remoteEvents[0],obscurity,.08);
      night+=distantRemnant(uv,remoteEvents[1],obscurity,.93);
      // Two closer passes with independent apparent size and inclination.
      night+=(.97-nearer.a*.44)*galaxy(uv,routes[2].xy,galaxyViews.x,galaxyViews.y,.63,.102);
      night+=(.94-nearer.a*.51)*galaxy(uv,routes[2].zw,galaxyViews.z,galaxyViews.w,-.41,-.091);
      // A rare close encounter crosses the field. The bridge and remnant
      // are a depiction with compressed time, never orbiting lights drawn
      // on top of the text.
      vec2 cp=convergence.xy;
      float stage=convergence.z, window=convergence.w;
      if(window>.005){
        vec2 separation=vec2(mix(.082,.009,stage),mix(-.051,.016,stage))/vec2(sqrt(max(ratio.x,.44)),1.);
        float before=1.-smoothstep(.64,.90,stage);
        float companion=1.-smoothstep(.62,.98,stage);
        vec2 bridgeP=(uv-cp)*ratio;
        float bridge=exp(-abs(bridgeP.y+.25*bridgeP.x+.019*sin(bridgeP.x*33.))*78.)*
          exp(-abs(bridgeP.x)*11.)*before*smoothstep(.19,.66,stage);
        night+=vec3(.24,.11,.071)*bridge*window*farCover;
        night+=farCover*window*(before*(
          galaxy(uv,cp-separation,.056,.77,-.5+stage,.103)+
          galaxy(uv,cp+separation,.042,.47,.8-stage,-.110))
          +(1.-before)*galaxy(uv,cp,.069,.65,.24,.078)
          +.57*companion*galaxy(uv,cp+vec2(-.038,.090),.033,.58,-.58,.068));
      }
      if(sceneActs.z>.005){
        night+=farCover*sceneActs.z*.76*galaxy(uv,vec2(.70+sceneActs.y*.14,.66-sceneActs.y*.12),.047,.38,.46,.14);
      }
      night+=binaryStar(uv,nearer.a)*(.40+.60*sceneActs.w);
      if(cloudLight.z>.002){
        vec2 f=(uv-cloudLight.xy)*ratio;
        float r=length(f*vec2(.64,1.0));
        if(r<.22){
          // An artistic light pulse scattering through a dense filament.
          // Never modulates the whole screen or the text above it.
          float unfolding=1.-smoothstep(.012,mix(.052,.165,cloudLight.w),r);
          night+=gas*smoothstep(.04,.27,density)*unfolding*cloudLight.z*vec3(.57,.81,1.);
        }
      }
      night+=cradle(uv,stellarEvents[0],density)+.65*cradle(uv,stellarEvents[1],density);
      night+=ignition(uv,stellarEvents[2],density,1.15)*(.38+.62*obscurity);
      night+=axialLight(uv,routes[0].xy,lensActs.x)*(1.-density*.64);
      // A dim diffuse remnant survives after the transient fades.
      vec2 rem=(uv-vec2(.505,.708))*ratio;
      float dist=length(rem);
      float ember=exp(-dist*32.)*(.26+.74*density)*(.84+.16*sin(time*.12));
      float knots=noise(rem*192.+vec2(5.2,13.9));
      night+=warm*(ember*(.72+.28*knots)+.46*exp(-dist*135.));
      vec3 beforeDisk=night;
      night=disk(uv,routes[0].xy,routes[3].x,.244,-.20,night,.98,true);
      float veil=1.-exp(-routes[3].y*pow(max(0.,nearer.a),1.55)*2.9);
      veil=clamp(veil+lensActs.y*smoothstep(.31,.83,nearer.a)*.65,0.,.98);
      night=mix(night,beforeDisk,veil);
      vec2 low=routes[0].zw;
      float k=time*.148;
      vec2 sep=vec2(.027*cos(k)/max(.50,ratio.x),.016*sin(k));
      float apparent=smoothstep(.012,.027,length(sep*ratio));
      if(apparent>.004) night=disk(uv,low+sep,.009,.28,.32,night,apparent*routes[3].w*.73,false);
      night=disk(uv,low,.014,.266,-.24,night,routes[3].z,false);
      // Preserve black sky while compressing highlights above nominal white.
      gl_FragColor=vec4(1.-exp(-max(night,vec3(0.))*1.52),1.);
    }`;
  const events=new Float32Array(12),remote=new Float32Array(8),routes=new Float32Array(16);
  let fieldTex=null,blankTex=null,fieldFbo=null,fieldW=0,fieldH=0,fieldRow=0,fieldComplete=false;
  let gl,program,loc,raf=0,ready=false,starting=false,lost=false,prev=0;
  let movie=clockOrigin%1800,wall=clockOrigin;
  let sizeBias=1,slow=0,resizePending=false,software=false,detail=1;
  let unusable=0,staticSky=false;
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
  function route(period,seed){
    const slot=Math.floor(wall/period);
    const u=(wall-slot*period)/period;
    const blend=u*u*u*(u*(u*6-15)+10);
    return [
      lerp(rand(slot,seed),rand(slot+1,seed),blend)*2-1,
      lerp(rand(slot,seed+73),rand(slot+1,seed+73),blend)*2-1
    ];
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
    const f1=windowAt(117,19,101,10,22,48),f2=windowAt(131,71,119,12,27,46);
    // Independent transient clocks; a close event never disables the deep field.
    const farA=[[.165,.187],[.306,.303],[.430,.527],[.320,.151]];
    const farB=[[.828,.206],[.799,.667],[.617,.126],[.907,.551]];
    const af=farA[Math.floor(rand(f1.slot,107)*farA.length)];
    const bf=farB[Math.floor(rand(f2.slot,113)*farB.length)];
    remote.set([af[0],af[1],f1.light,f1.progress,bf[0],bf[1],f2.light,f2.progress]);
    gl.uniform4fv(loc.remote,remote);
    const h=route(118,77),s0=route(119,14),g1=route(62,31),g2=route(83,42),g3=route(71,63),g4=route(97,58);
    const narrow=sw<700;
    const duet=windowAt(244,94,63,19,115,43);
    const veil=windowAt(287,33,18,21,17,34);
    const puff=windowAt(11.8,1,71,1.5,.33,2.4);
    routes.set([
      (narrow?.729:.718)+h[0]*(narrow?.082:.154),(narrow?.422:.455)+h[1]*(narrow?.130:.175)+.085*Math.sin(wall*.028),.773+s0[0]*.137,.799+s0[1]*.083,
      .235+g1[0]*.135,.295+g1[1]*.121,.465+g2[0]*.151,.208+g2[1]*.094,
      (narrow?.38:.30)+g3[0]*(narrow?.113:.183),.745+g3[1]*.16,(narrow?.694:.735)+g4[0]*.105,.755+g4[1]*.140,
      (narrow?.091:.136)*(1+.13*h[1]),.62+.38*veil.light,.30+.57*duet.light,.12+.88*duet.light
    ]);
    gl.uniform4fv(loc.routes,routes);
    const approach=.5+.5*Math.cos(wall*.060+.9);
    const flyby=.5+.5*Math.cos(wall*.044+3.1);
    gl.uniform4f(loc.galaxy,(narrow?.066:.078)+(narrow?.063:.084)*approach,.66+.24*approach,
      (narrow?.038:.047)+(narrow?.044:.068)*flyby,.34+.38*flyby);
    const dawning=windowAt(137,29,39,18,44,24);
    const visitor=windowAt(157,63,56,18,47,22);
    const starlight=windowAt(74,17,53,5,24,19);
    gl.uniform4f(loc.scene,dawning.light,dawning.progress,visitor.light,starlight.light);
    const jet=windowAt(211,62,81,13,44,22);
    gl.uniform4f(loc.lens,jet.light,veil.light,.5+.5*Math.sin(movie*.035),0.);
    const gasSites=[[.28,.55],[.57,.77],[.79,.32],[.39,.69]];
    const gas=gasSites[Math.floor(rand(puff.slot,41)*gasSites.length)];
    gl.uniform4f(loc.light,gas[0],gas[1],puff.light*.62,puff.progress);
    const meeting=windowAt(286,53,16,15,79,31);
    gl.uniform4f(loc.convergence,.54+(.18*rand(meeting.slot,16)),.53+(.15*rand(meeting.slot,42)),meeting.progress,meeting.light);

  }
  function fit(){
    const aspect=sw/Math.max(1,sh);
    const px=Math.min(sw*sh,sw<700?225000:475000)*sizeBias;
    canvas.width=Math.max(1,Math.round(Math.sqrt(px*aspect)));
    canvas.height=Math.max(1,Math.round(canvas.width/aspect));
    gl.viewport(0,0,canvas.width,canvas.height);
  }
  function bakeStrip(){
    if(fieldComplete)return true;
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,blankTex);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fieldFbo);
    gl.uniform1f(loc.pass,1);gl.uniform1f(loc.time,8.6);
    gl.uniform1f(loc.detail,software?.53:1);
    gl.uniform4f(loc.view,0,0,1,1);
    gl.viewport(0,0,fieldW,fieldH);
    gl.enable(gl.SCISSOR_TEST);
    const rows=Math.min(software?52:104,fieldH-fieldRow);
    gl.scissor(0,fieldRow,fieldW,rows);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    fieldRow+=rows;
    fieldComplete=fieldRow>=fieldH;
    gl.viewport(0,0,canvas.width,canvas.height);
    return fieldComplete;
  }
  function drawVisible(){
    if(!fieldComplete)return;
    gl.uniform1f(loc.pass,0);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,fieldTex);
    gl.uniform1i(loc.atlas,0);
    gl.uniform4f(loc.view,0,0,1,1);
    gl.uniform2f(loc.ratio,sw/Math.max(1,sh),1);
    gl.uniform1f(loc.time,movie);
    gl.uniform1f(loc.detail,detail);activity();
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    if(!body.classList.contains('sky-rendering'))body.classList.add('sky-rendering');
  }
  function showStatic(){
    staticSky=true;
    if(raf)cancelAnimationFrame(raf);
    raf=0;prev=0;canvas.hidden=true;
    body.classList.add('sky-static');
    body.classList.remove('sky-rendering');
  }
  function playing(){
    return !staticSky&&!lost&&!reduced.matches&&!document.hidden&&!body.classList.contains('sky-paused');
  }
  function pulse(now){
    raf=0;
    if(!ready||!playing()){prev=0;return;}
    const reading=now<duringScrollUntil;
    if(!fieldComplete){if(!reading)bakeStrip();raf=requestAnimationFrame(pulse);return;}
    if(!prev)prev=now-50;
    const elapsed=now-prev;
    if(elapsed>=(reading?82:50)){
      if(!reading&&elapsed>93)slow++;else slow=Math.max(0,slow-1);
      if(slow>=7&&sizeBias>.20){
        sizeBias*=.76;detail=sizeBias>.60?1:(sizeBias>.35?.49:.19);
        fit();slow=0;
      }
      // Decorative rendering must yield to page interaction on slow devices.
      if(!reading&&sizeBias<=.20 && elapsed>195)unusable++;
      else unusable=Math.max(0,unusable-1);
      if(unusable>=6){showStatic();return;}
      movie+=Math.min(elapsed,195)*.001;wall+=elapsed*.001;prev=now;
      drawVisible();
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
    gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power'});
    if(!gl){showStatic();return;}
    const info=gl.getExtension('WEBGL_debug_renderer_info');
    software=!!info&&/swiftshader|llvmpipe|softpipe|software/i.test(String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)));
    if(software){sizeBias=.32;detail=.19;}
    const v=compile(gl.VERTEX_SHADER,vertex),f=compile(gl.FRAGMENT_SHADER,fragment);
    if(!v||!f){showStatic();return;}
    program=gl.createProgram();gl.attachShader(program,v);gl.attachShader(program,f);gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)){showStatic();return;}
    gl.useProgram(program);
    const buf=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buf);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    const attr=gl.getAttribLocation(program,'vertex');
    gl.enableVertexAttribArray(attr);gl.vertexAttribPointer(attr,2,gl.FLOAT,false,0,0);
    const u=name=>gl.getUniformLocation(program,name);
    loc={time:u('time'),remote:u('remoteEvents[0]'),events:u('stellarEvents[0]'),detail:u('detail'),view:u('viewportMap'),
      scene:u('sceneActs'),lens:u('lensActs'),galaxy:u('galaxyViews'),atlas:u('dustAtlas'),pass:u('dustPass'),ratio:u('ratio'),routes:u('routes[0]'),convergence:u('convergence'),light:u('cloudLight')};
    const maximum=gl.getParameter(gl.MAX_TEXTURE_SIZE);
    fieldW=Math.min(software?320:640,Math.floor(maximum/1.5));
    fieldH=Math.round(fieldW*1.5);
    fieldTex=gl.createTexture();blankTex=gl.createTexture();fieldFbo=gl.createFramebuffer();
    if(!fieldTex||!blankTex||!fieldFbo||fieldW<64){showStatic();return;}
    gl.bindTexture(gl.TEXTURE_2D,blankTex);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,0]));
    gl.bindTexture(gl.TEXTURE_2D,fieldTex);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,fieldW,fieldH,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fieldFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,fieldTex,0);
    const complete=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.bindTexture(gl.TEXTURE_2D,null);
    if(!complete){showStatic();return;}
    fieldRow=0;fieldComplete=false;
    fit();canvas.hidden=false;ready=true;wake();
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
  window.addEventListener('scroll',()=>{
    // Modest frame cap while reading, not a hard stop and never a reframed cut.
    duringScrollUntil=performance.now()+175;
  },{passive:true});
  window.addEventListener('resize',()=>{
    if(!ready)return;
    resizePending=true;
    if(playing())wake();
    else if(!lost&&!staticSky&&!reduced.matches&&fieldComplete){
      resizePending=false;fit();drawVisible();
    }
  },{passive:true});
  window.addEventListener('pageshow',wake);
  document.addEventListener('visibilitychange',wake);
  document.querySelector('.inst-sky-toggle')?.addEventListener('click',wake);
  reduced.addEventListener('change',()=>{measure();wake();});
  const startAfterContent=()=>{
    if('requestIdleCallback' in window)requestIdleCallback(wake,{timeout:1900});
    else setTimeout(wake,350);
  };
  if(document.readyState==='complete')startAfterContent();
  else window.addEventListener('load',startAfterContent,{once:true});
})();

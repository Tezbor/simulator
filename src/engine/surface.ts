// What streets, walls and ground are made of: real asphalt, paving, soil and plaster from the picture
// pack, laid over the merged city meshes by position in the world, so no mesh needs its own texture
// coordinates. Without the pack plain grey stand-ins keep the same materials working.
import * as THREE from 'three';
import { packDetail, packTexture } from './pack';

/** Kinds of flat surface, found from the colour a mesh was painted with. */
export const KIND = { plain: 0, asphalt: 1, paving: 2, soil: 3, grass: 4, plaza: 5, pitch: 6, water: 7, roof: 8, slate: 9, curb: 10, field: 11, rock: 12 } as const;

function one(r: number, g: number, b: number, srgb = false): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}
function flatLayers(): THREE.DataArrayTexture {
  const d = new Uint8Array(8 * 4);
  for (let i = 0; i < 8; i++) d.set([128, 128, 128, 255], i * 4);
  const t = new THREE.DataArrayTexture(d, 1, 1, 8);
  t.needsUpdate = true;
  return t;
}

/** Shared by every material here, so a picture that arrives late shows up everywhere. */
export const SURF = {
  uRoad: { value: null as THREE.Texture | null }, uStone: { value: null as THREE.Texture | null }, uSoil: { value: null as THREE.Texture | null },
  uDetail: { value: null as THREE.DataArrayTexture | null }, uClock: { value: 0 }, uNight: { value: 0 }, uWetness: { value: 0 }, /** 0 to 1: how much snow lies */ uSnow: { value: 0 }, /** under this roof it is dry: x0, z0, x1, z1 */ uRoof: { value: new THREE.Vector4(0, 0, 0, 0) }, uSunAt: { value: new THREE.Vector3(0.4, 0.8, 0.3) },
  /** after rain: the world as the wet road mirrors it (see rain.ts), and the clock of the falling drops (−1: it has stopped) */
  uGlass: { value: null as THREE.Texture | null }, uGlassM: { value: new THREE.Matrix4() }, uDrops: { value: -1 },
  /** the nearest street lamps, and how strongly they light the road by themselves */
  uLampAt: { value: Array.from({ length: 8 }, () => new THREE.Vector3(0, -999, 0)) }, uLampK: { value: 0 },
};
let first: Promise<void> | null = null, fine: Promise<void> | null = null;
const put = (u: { value: THREE.Texture | null }, p: Promise<THREE.Texture | null>): Promise<void> => p.then((t) => { if (t) { u.value?.dispose(); u.value = t; } });
/** The small pictures: a quarter of the download, and on a phone nobody can tell the difference. */
export function loadSurfaces(few: boolean): Promise<void> {
  if (first) return first;
  SURF.uRoad.value = one(96, 97, 96, true); SURF.uStone.value = one(150, 143, 134, true); SURF.uSoil.value = one(84, 72, 56, true); SURF.uDetail.value = flatLayers();
  const o = { srgb: true, repeat: true, aniso: few ? 4 : 12 };
  return (first = Promise.all([
    put(SURF.uRoad, packTexture('surfaces/road-s.webp', o)), put(SURF.uStone, packTexture('surfaces/stone.webp', o)), put(SURF.uSoil, packTexture('surfaces/grain-s.webp', o)),
    put(SURF.uDetail, packDetail(true, few ? 4 : 8)),
  ]).then(() => undefined));
}
/** The large ones for a large screen, one after the other while the game is already being played. */
export function fineSurfaces(): Promise<void> {
  const o = { srgb: true, repeat: true, aniso: 12 };
  return (fine ??= (async () => {
    await loadSurfaces(false);
    await put(SURF.uRoad, packTexture('surfaces/road.webp', o));
    await put(SURF.uSoil, packTexture('surfaces/grain.webp', o));
    await put(SURF.uDetail, packDetail(false, 8));
  })());
}

const HEAD_VS = 'varying vec3 vAt,vWn;\n';
const PUT_VS = `#include <begin_vertex>
#ifdef USE_INSTANCING
vAt=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;vWn=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
#else
vAt=(modelMatrix*vec4(position,1.)).xyz;vWn=mat3(modelMatrix)*normal;
#endif
`;
const NOISE = `varying vec3 vAt,vWn;
uniform sampler2D uRoad,uStone,uSoil;uniform mediump sampler2DArray uDetail;uniform float uClock,uNight,uWetness,uDrops,uSnow;uniform vec4 uRoof;uniform vec3 uSunAt;uniform sampler2D uGlass;uniform mat4 uGlassM;uniform vec3 uLampAt[8];uniform float uLampK;
float gh(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float gn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return gn(p)*.5+gn(p*2.1+7.)*.28+gn(p*4.3+3.)*.15+gn(p*9.1)*.07;}
float ridge(vec2 p){float a=.52,s=0.;for(int i=0;i<4;i++){float n=1.-abs(gn(p)*2.-1.);s+=a*n*n;p=mat2(1.6,1.2,-1.2,1.6)*p+3.7;a*=.5;}return s;}
vec3 gRelief=vec3(0.,0.,1.);float gRough=.9,gOcc=1.,gWet=0.,gPool=0.;
vec3 layer(float l,vec2 p){return texture(uDetail,vec3(p,l)).rgb;}
vec3 unfilm(vec3 y){y=min(y,vec3(.995));vec3 a=2.51-2.43*y,b=.59*y-.03;return .6*(b+sqrt(b*b+.56*a*y))/(2.*a);}
vec2 tilt(vec3 t){vec2 q=(t.rg*255.-127.5)/127.5;return q;}
// one drop after another falls into every square of a grid and sends out a ring
vec2 rings(vec2 p,float t){vec2 i=floor(p),f=fract(p)-.5;float n=t+gh(i)*9.,k=floor(n),q=n-k;vec2 d=f-(vec2(gh(i+k*1.7),gh(i+k*2.9+4.))-.5)*.55;float r=length(d),w=r-q*.4;return d/max(r,.01)*sin(clamp(w*46.,-6.3,6.3))*smoothstep(.13,0.,abs(w))*(1.-q)*(1.-q);}
`;
// The film of water on a road: puddles where the ground is low, everything darker, and the mirror of the world.
const WET = `
  if(uWetness>.002&&up&&k!=7){
    float hard=k==1?1.:k==2||k==5||k==10?.85:.0,lie=fbm(p*.17+20.)*.8+gn(p*1.9)*.2;
    gPool=smoothstep(.53,.60,lie)*hard*uWetness;gWet=uWetness*max(hard,.35);
    diffuseColor.rgb*=mix(1.,.46,gWet)*mix(1.,.5,gPool);
    gRelief.xy*=1.-.55*gWet-.43*gPool;
    if(uDrops>=0.&&far<26.)gRelief.xy+=(rings(p*3.1,uDrops*2.1)+rings(p*4.7+9.,uDrops*2.6))*(.10+.32*gPool)*hard*(1.-smoothstep(9.,26.,far));
    gRough=mix(gRough,mix(.46,.22,gPool),gWet*step(.5,hard));gWet*=step(.5,hard);
  }`;
// Snow on everything that looks up: thick on lawns and roofs, trodden on the pavement, on the road only where no wheel runs.
const SNOW = `
  if(uSnow>.002&&vWn.y>.3&&k!=7&&!(vAt.y<7.&&p.x>uRoof.x&&p.x<uRoof.z&&p.y>uRoof.y&&p.y<uRoof.w)){
    float n=fbm(p*.55)*.7+gn(p*3.1)*.3,m=gn(p*.09+4.);
    float lies=k==1?smoothstep(.56,.80,n+.12*m)*.62:k==2||k==5||k==10?smoothstep(.34,.66,n+.16*m)*.80:.97-.35*smoothstep(.62,.36,n);
    lies*=uSnow*smoothstep(.3,.62,vWn.y);
    vec3 white=vec3(.74,.79,.87)*(.90+.18*n)*(1.+.06*(gn(p*31.)-.5)*near);
    diffuseColor.rgb=mix(k==1?diffuseColor.rgb*mix(1.,.74,uSnow):diffuseColor.rgb,white,lies);
    gRough=mix(k==1?mix(gRough,.62,uSnow*.6):gRough,.93,lies);
    gRelief.xy=mix(gRelief.xy,vec2(gn(p*1.7+1.)-gn(p*1.7+vec2(1.3,1.)),gn(p*1.7+1.)-gn(p*1.7+vec2(1.,1.3)))*.8*near,lies*.8);
  }`;
const GLASS = `
if(uLampK>0.){
  float l=0.;
  for(int i=0;i<8;i++){vec3 e=uLampAt[i]-vAt;float r=dot(e,e);l+=max(0.,dot(normal,(viewMatrix*vec4(e,0.)).xyz))/(r*sqrt(r)+1.);}
  totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.70,.40)*l*uLampK*(1.-.6*gPool);
}
if(gWet>0.){
  // back from the colours of the screen to light: what is white there may be a lamp
  #define LIGHT(c) unfilm(pow(c,vec3(2.2)))
  vec3 v=normalize(cameraPosition-vAt);vec4 q=uGlassM*vec4(vAt,1.);vec2 turn=(normal-(viewMatrix*vec4(0.,1.,0.,0.)).xyz).xy;
  float c=clamp(v.y,0.,1.),f=mix(.045+.955*pow(1.-c,3.6),.02+.98*pow(1.-c,5.),gPool),rough=mix(1.,.05,gPool),j=gh(floor(gl_FragCoord.xy)*.73)-.5,sum=0.;
  vec2 uv=q.xy/q.w+turn*vec2(.05,.16);vec3 r=vec3(0.);
  // a rough film draws every light out into a streak towards the eye
  for(int i=0;i<7;i++){float t=(float(i)-3.+j)/3.,w=exp(-t*t*1.5);r+=LIGHT(texture2D(uGlass,uv+vec2(0.,t*rough*.075),rough*3.1).rgb)*w;sum+=w;}
  totalEmissiveRadiance+=min(r/sum,vec3(6.))*f*gWet*mix(.9,.95,gPool);
}`;

const GROUND = `
{
  vec2 p=vAt.xz;float far=length(vAt-cameraPosition),near=1.-smoothstep(25.,80.,far);int k=int(vKind+.5);bool up=vWn.y>.7;
  vec3 base=diffuseColor.rgb;
  if(k==1&&up){
    vec2 a=p/6.4,b=mat2(.788,-.616,.616,.788)*p/10.7+.31;
    float w=smoothstep(.4,.6,gn(p*.06+3.));
    // cracks only here and there; the grain of the tar comes from the same picture, laid much finer
    float old=smoothstep(.46,.72,gn(p*.043+9.)),bias=mix(4.6,.8,old);
    vec3 c=mix(texture2D(uRoad,a,bias).rgb,texture2D(uRoad,b,bias).rgb,w);
    vec2 fa=a*3.3+.17,fb=b*4.1+.41;vec3 g1=texture2D(uRoad,fa).rgb,g2=texture2D(uRoad,fb).rgb,g0=texture2D(uRoad,fa,3.).rgb;
    c*=1.+clamp((mix(g1.g,g2.g,w)-g0.g)/max(.06,g0.g),-.6,.9)*.42*near;
    // old repairs: rectangles of newer, darker tar with a clean edge
    vec2 cell=floor(p/vec2(17.,13.)),q=fract(p/vec2(17.,13.));float r=gh(cell+5.);
    vec2 s=vec2(.12+.3*gh(cell+1.),.08+.25*gh(cell+2.)),m=vec2(.5)+(vec2(gh(cell+3.),gh(cell+4.))-.5)*.4;
    vec2 e=smoothstep(s,s-.006,abs(q-m));float patchy=r>.72?e.x*e.y:0.;
    float dust=fbm(p*.21),oil=smoothstep(.72,.9,gn(p*.9+40.))*near;
    diffuseColor.rgb=c*(1.42+.3*(dust-.5))*mix(vec3(1.),vec3(.60,.61,.63),patchy)*(1.-.3*oil);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.27,.22),smoothstep(.55,.9,dust)*.16);
    gRelief.xy=(mix(tilt(layer(0.,a)),tilt(layer(0.,b)),w)*old*.9+mix(tilt(layer(0.,fa)),tilt(layer(0.,fb)),w)*.55)*near;
    gRough=mix(.9,.72,oil)-patchy*.08;
  }else if((k==2||k==10)&&up){
    vec2 a=p/2.6;vec3 c=texture2D(uStone,a).rgb;float d=fbm(p*.3);
    diffuseColor.rgb=k==2?c*(1.22+.4*(d-.5))*vec3(1.03,1.,.95):base*(.8+.35*gn(p*3.));
    if(k==2){vec2 t=vec2(1./512.,0.);float h0=c.g,hx=texture2D(uStone,a+t.xy).g,hy=texture2D(uStone,a+t.yx).g;gRelief.xy=vec2(h0-hx,h0-hy)*3.5*near;}
    gRough=.86;
  }else if((k==3||k==4)&&up){
    vec3 s=texture2D(uSoil,p/5.).rgb,s2=texture2D(uSoil,mat2(.788,-.616,.616,.788)*p/13.).rgb;
    float g=fbm(p*.13),f=fbm(p*.7+11.),bl=gn(p*vec2(26.,9.))*.6+gn(p*vec2(8.,31.))*.4;
    vec3 loess=mix(vec3(.36,.30,.215),vec3(.46,.40,.31),g)*(.62+3.6*mix(s.g,s2.g,.4));
    vec3 lawn=mix(vec3(.075,.125,.030),vec3(.185,.225,.065),f)*(.55+.9*mix(.5,bl,near))+s*.12;
    float green=k==4?smoothstep(.16,.34,f*.55+g*.35):smoothstep(.40,.58,g*.62+f*.42)*.9;
    diffuseColor.rgb=mix(loess,lawn,green);
    gRelief.xy=tilt(layer(5.,p/2.2))*near*mix(1.,1.9,green);gRough=.97;
  }else if(k==5&&up){
    vec2 a=p/4.2;vec3 l=layer(6.,a);float d=fbm(p*.25);
    diffuseColor.rgb=base*(.78+.3*d)*(.7+.62*l.b);gRelief.xy=tilt(l)*near*1.2;gRough=.62+.2*d;
  }else if(k==6&&up){diffuseColor.rgb=base*(.75+.4*fbm(p*.6));gRelief.xy=tilt(layer(5.,p/3.))*near;gRough=.95;
  }else if(k==7&&up){
    vec2 a=p*.35;float t=uClock;vec2 n=vec2(gn(a*3.+vec2(t*.5,t*.23))-gn(a*3.+vec2(.3+t*.5,t*.23)),gn(a*3.+vec2(t*.2,t*.55))-gn(a*3.+vec2(t*.2,.3+t*.55)));
    diffuseColor.rgb=mix(vec3(.018,.075,.072),vec3(.05,.13,.11),gn(p*.1));gRelief.xy=n*1.4;gRough=.05;
  }else if(k==11&&up){
    vec3 s=texture2D(uSoil,p/5.).rgb;float g=fbm(p*.11),f=fbm(p*.7+11.),bl=gn(p*vec2(26.,9.))*.6+gn(p*vec2(8.,31.))*.4;
    diffuseColor.rgb=base*(.50+.42*f+.36*g)*(.66+.7*mix(.5,bl,near))*(.72+2.2*s.g);
    gRelief.xy=tilt(layer(5.,p/2.4))*near*1.5;gRough=.97;
  }else if(k==8&&up){float d=fbm(p*.4);diffuseColor.rgb=base*(.62+.62*d);gRelief.xy=tilt(layer(3.,p/3.2))*near;gRough=.9;
  }else if(k==9){float w=sin((abs(vWn.x)>abs(vWn.z)?p.y:p.x)*24.);diffuseColor.rgb=base*(.72+.18*w+.35*(fbm(p*.5)-.3));gRelief.x=cos((abs(vWn.x)>abs(vWn.z)?p.y:p.x)*24.)*.45*near;gRough=.82;
  }else if(k==11||k==12){
    // a bare slope: folds and gullies, tilted layers of rock, dry grass wherever it can hold on
    vec3 an=abs(vWn);vec2 q=an.x>an.z?vec2(vAt.z+vAt.x*.35,vAt.y):vec2(vAt.x+vAt.z*.35,vAt.y);
    vec2 r=q*vec2(.052,.034)+fbm(q*.012)*1.6,e=vec2(.05,0.);
    float h0=ridge(r),hx=ridge(r+e.xy),hy=ridge(r+e.yx),big=fbm(q*.017+3.),g=fbm(q*.9);
    float band=gn(vec2(q.x*.03+big*2.,q.y*.42+q.x*.11+h0*3.)),snow=smoothstep(.70,.86,min(base.r,base.b));
    vec3 stone=min(base,vec3(.40))*(.56+.62*h0+.34*(band-.5)+.4*(g-.5))*(.74+1.7*texture2D(uSoil,q/4.6).g)*mix(vec3(.95,.98,1.03),vec3(1.10,1.,.87),big);
    stone*=mix(.62,1.,smoothstep(.12,.42,h0));
    // close by: ledges and cracks a hand could hold
    float c0=.5;vec2 fine=vec2(0.);
    if(far<70.){vec2 f=q*vec2(.42,.66)+h0*2.;c0=ridge(f);fine=vec2(c0-ridge(f+e.xy*1.6),c0-ridge(f+e.yx*1.6))*2.1*near;stone*=mix(1.,.58+.95*c0,near);}
    float green=(1.-snow)*smoothstep(.50,.78,vWn.y+(big-.5)*.7+(h0-.45)*.35);
    stone=mix(stone,mix(vec3(.20,.18,.085),vec3(.125,.14,.055),g)*(.62+.8*g),green*.8);
    diffuseColor.rgb=mix(stone,vec3(.80,.84,.90)*(.86+.2*g),snow*smoothstep(.10,.42,vWn.y+(h0-.45)*.8));
    gRelief.xy=vec2(h0-hx,h0-hy)*mix(3.4,1.7,max(green,snow))+fine+tilt(layer(2.,q/3.4))*near*.6;gRough=.95;
  }else{
    vec3 an=abs(vWn);vec2 q=an.y>.7?p:an.x>an.z?vec2(vAt.z,vAt.y):vec2(vAt.x,vAt.y);
    float d=fbm(q*.5);diffuseColor.rgb=base*(.84+.32*d);gRelief.xy=tilt(layer(2.,q/2.4))*near*.8;gRough=.8;
  }
${SNOW}
${WET}
}`;

const BEND = `{
  // a frame along the surface: east and south on the ground, along and up on a wall
  vec3 wn=normalize(vWn),t=abs(wn.y)>.7?vec3(1.,0.,0.):normalize(vec3(wn.z,0.,-wn.x)),bt=normalize(cross(wn,t));
  if(abs(wn.y)<=.7)bt=vec3(0.,1.,0.);else bt=vec3(0.,0.,1.);
  vec3 w=normalize(wn+(t*gRelief.x+bt*gRelief.y)*.9);
  normal=normalize((viewMatrix*vec4(w,0.)).xyz);
}`;

function patch(m: THREE.MeshStandardMaterial, key: string, vs: string, colour: string, extra?: (s: { fragmentShader: string; vertexShader: string; uniforms: Record<string, THREE.IUniform> }) => void): void {
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, SURF);
    s.vertexShader = vs + HEAD_VS + s.vertexShader.replace('#include <begin_vertex>', PUT_VS + (vs ? 'vKind=kind;' : ''));
    s.fragmentShader = (vs ? 'varying float vKind;\n' : '') + NOISE + s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + colour)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;')
      .replace('#include <normal_fragment_maps>', BEND);
    extra?.(s);
  };
}

/** Streets, pavements, parks, roofs: anything flat-coloured. The mesh needs a `kind` attribute (see `kinds`). */
export function groundMaterial(o: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, ...o });
  // the haze lies low: a far mountain fades at its foot and stays blue and clear at the top
  patch(m, 'ground-12', 'attribute float kind;varying float vKind;\n', GROUND, (s) => {
    // what a wet road reflects is in the mirror already
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', GLASS).replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColorBlended*=1.-.75*gWet;material.specularF90*=1.-.9*gWet;').replace('#include <fog_fragment>', `#ifdef USE_FOG
  float fogFactor=smoothstep(fogNear,fogFar,vFogDepth),peak=vKind>11.5?smoothstep(8.,120.,vAt.y-cameraPosition.y):0.;
  gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(fogColor,fogColor*vec3(.70,.80,.93),peak),fogFactor*(1.-.36*peak));
#endif`);
  });
  return m;
}

/** Road paint: worn at the edges and where wheels run. */
export function paintMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, transparent: true, depthWrite: false });
  patch(m, 'paint-3', '', '{float w=fbm(vAt.xz*2.3),g=gn(vAt.xz*21.);diffuseColor.rgb*=.80-.42*uWetness;diffuseColor.a=smoothstep(.06,.34,w*.8+g*.34);gRough=.7;}');
  return m;
}

/**
 * Walls with windows. The painted facade says what is glass by its colour: glass lies deeper than the
 * wall, so it is looked up again along the line of sight, takes the sky's reflection and the shade of its frame.
 */
export function wallMaterial(map: THREE.Texture, glow: THREE.Texture): THREE.MeshStandardMaterial & { night: { value: number } } {
  const m = new THREE.MeshStandardMaterial({ map, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true, roughness: 0.85 }) as THREE.MeshStandardMaterial & { night: { value: number } };
  m.night = { value: 0 };
  const colour = `
{
  vec3 wn=normalize(vWn),t=normalize(vec3(wn.z,0.,-wn.x));
  vec2 q=vec2(dot(vAt,t),vAt.y);
  float far=length(vAt-cameraPosition),near=1.-smoothstep(30.,120.,far);
  float pane=glassy(diffuseColor.rgb/max(vColor.rgb,vec3(.05)));
  gRough=.86;
  vec2 du=dFdx(vMapUv),dv=dFdy(vMapUv);
  if(pane>.5){
    diffuseColor.rgb/=max(vColor.rgb,vec3(.05)); // tinted walls do not tint their glass
    if(near>.02){
      // how the texture runs over the wall, from the screen derivatives
      vec2 qx=dFdx(q),qy=dFdy(q);float det=qx.x*qy.y-qx.y*qy.x;
      if(abs(det)>1e-9){
        vec3 v=normalize(vAt-cameraPosition);vec2 run=vec2(dot(v,t),v.y)/max(.18,abs(dot(v,wn)))*.17*near;
        vec2 ab=vec2(run.x*qy.y-run.y*qy.x,run.y*qx.x-run.x*qx.y)/det;
        vec3 in_=textureGrad(map,vMapUv+du*ab.x+dv*ab.y,du,dv).rgb;
        if(glassy(in_)>.5)diffuseColor.rgb=in_;else{pane=0.;diffuseColor.rgb=in_*.42;}
        // the frame keeps the sun off the top or the side of the glass
        vec2 sun=vec2(dot(uSunAt,t),uSunAt.y)/max(.25,dot(uSunAt,wn))*.13;ab=vec2(sun.x*qy.y-sun.y*qy.x,sun.y*qx.x-sun.x*qx.y)/det;
        if(pane>.5&&dot(uSunAt,wn)>0.&&glassy(textureGrad(map,vMapUv+du*ab.x+dv*ab.y,du,dv).rgb)<.5)gOcc=.35;
      }
    }
    if(pane>.5){diffuseColor.rgb*=.34;gRough=.045+.05*gh(floor(q*vec2(.7,.33)));gRelief.xy=(vec2(gn(q*.9+3.),gn(q*.9+9.))-.5)*.035;}
  }else{
    float d=fbm(q*vec2(.35,.22)),low=smoothstep(2.2,0.,vAt.y),streak=gn(vec2(q.x*2.6,q.y*.16));
    diffuseColor.rgb*=(.86+.26*d)*(1.-.22*low*(.5+d))*(1.-.10*smoothstep(.6,.9,streak));
    vec3 l=layer(3.,q/3.1);gRelief.xy=tilt(l)*near*.9;
  }
}`;
  patch(m, 'wall-4', '', colour, (s) => {
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'float glassy(vec3 c){return smoothstep(1.45,1.8,c.b/max(c.r,.004))*step(c.r,.42);}\nvoid main() {')
      .replace('#include <aomap_fragment>', 'reflectedLight.directDiffuse*=gOcc;reflectedLight.directSpecular*=gOcc;reflectedLight.indirectDiffuse*=.55+.45*smoothstep(-.5,3.5,vAt.y);');
  });
  return m;
}

/** Work out what each vertex lies on from the colour it was painted; `other` is for colours the table does not know. */
export function kinds(g: THREE.BufferGeometry, table: Map<number, number>, other = 0): THREE.BufferGeometry {
  const c = g.getAttribute('color') as THREE.BufferAttribute, n = c.count, k = new Float32Array(n), col = new THREE.Color();
  let lastR = -1, lastG = -1, lastB = -1, last = 0;
  for (let i = 0; i < n; i++) {
    const r = c.getX(i), gg = c.getY(i), b = c.getZ(i);
    if (r !== lastR || gg !== lastG || b !== lastB) { lastR = r; lastG = gg; lastB = b; last = table.get(col.setRGB(r, gg, b).getHex()) ?? other; }
    k[i] = last;
  }
  g.setAttribute('kind', new THREE.BufferAttribute(k, 1));
  return g;
}

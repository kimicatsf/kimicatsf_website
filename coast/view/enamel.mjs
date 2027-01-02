// Satin brass, vitreous enamel and winding thread. All pins use one atlas
// and all glass is shaded in scene light, before the display transform.
import * as T from '../vendor/engine.mjs';
import { Stream } from './instances.mjs';
import { lighting } from './light.mjs';
import { imprint } from '../ui/charms.mjs';
import { ITEMS } from '../core/pickups.mjs';
import { TAU, smooth } from '../core/math.mjs';

export const paints = ITEMS.map(({ color }) => new T.Color(color));
export const glass = {
  transparent: true,
  depthWrite: false,
  side: T.DoubleSide,
  blending: T.CustomBlending,
  blendSrc: T.OneFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
  blendSrcAlpha: T.ZeroFactor,
  blendDstAlpha: T.OneFactor,
};
function labels() {
  const tile = 192;
  const page = document.createElement('canvas');
  page.width = 4 * tile;
  page.height = 2 * tile;
  const ink = page.getContext('2d');
  for (const { id, color } of ITEMS) {
    const x = ((id % 4) + 0.5) * tile,
      y = (Math.floor(id / 4) + 0.5) * tile;
    const paint = ink.createLinearGradient(x, y - tile / 2, x, y + tile / 2);
    paint.addColorStop(0, '#FFF9E8');
    paint.addColorStop(1, color);
    ink.fillStyle = paint;
    ink.fillRect(x - tile / 2, y - tile / 2, tile, tile);
    imprint(ink, id, x, y, tile * 0.908);
  }
  const atlas = new T.CanvasTexture(page);
  atlas.colorSpace = T.SRGBColorSpace;
  atlas.anisotropy = 2;
  return atlas;
}

// Hoops from the front face through the rounded rim onto the reverse.
// Extra height at ten and two o'clock gives each pin a pair of ears.
function mint() {
  const count = 88;
  const pos = [],
    uv = [],
    index = [];
  const ring = (radius, z, edge, ears) => {
    const j = pos.length / 3;
    for (let i = 0; i < count; i++) {
      const a = (TAU * i) / count;
      const notch = smooth(0.89, 0.998, Math.cos(Math.acos(Math.cos(a)) - 0.66));
      const r = radius + ears * 0.371 * notch * notch * notch;
      pos.push(Math.sin(a) * r, Math.cos(a) * r, z);
      uv.push(edge, notch);
      if (j) {
        const b = j + i,
          c = j + ((i + 1) % count);
        index.push(b - count, c, b, c, b - count, c - count);
      }
    }
  };
  ring(0, 0.203, 0, 0);
  ring(0.724, 0.188, 0, 0);
  ring(0.737, 0.19, 1, 0);
  ring(0.772, 0.227, 1, 0);
  ring(0.811, 0.225, 2, 0);
  ring(0.828, 0.198, 3, 0);
  ring(0.907, 0.195, 3, 0.94);
  ring(0.924, 0.221, 4, 1);
  ring(0.955, 0.221, 4, 1);
  ring(0.994, 0.175, 5, 1);
  ring(1, 0.127, 6, 1);
  ring(1, -0.12, 6, 1);
  ring(0.926, -0.187, 5, 1);
  ring(0.813, -0.18, 4, 0);
  ring(0.739, -0.193, 1, 0);
  ring(0, -0.196, 0, 0);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const vertex = /*glsl*/ `
 attribute vec4 basePin;
 attribute vec4 across;
 attribute vec4 upPin;
 attribute vec4 coat;
 varying vec3 pointWorld;
 varying vec3 surfaceN;
 varying vec3 localP;
 varying vec4 enamel;
 varying vec4 detail;
 void main(){
   mat3 axes=mat3(across.xyz,upPin.xyz,normalize(cross(across.xyz,upPin.xyz)));
   localP=position;
   pointWorld=basePin.xyz+axes*position*basePin.w;
   surfaceN=axes*normal;
   detail=vec4(uv,across.w,upPin.w);
   enamel=coat;
   gl_Position=projectionMatrix*viewMatrix*vec4(pointWorld,1.);
 }
`;
const varyings = /*glsl*/ `
 varying vec3 pointWorld;
 varying vec3 surfaceN;
 varying vec3 localP;
 varying vec4 enamel;
 varying vec4 detail;
`;
const porcelain = /*glsl*/ `
 ${lighting}
 ${varyings}
 uniform sampler2D atelier;
 void main(){
   vec3 n=normalize(surfaceN);
   vec3 eye=normalize(cameraPosition-pointWorld);
   vec3 r=reflect(-eye,n);
   float id=enamel.a;
   vec2 tile=vec2(mod(id,4.),floor(id/4.));
   vec2 uvFace=localP.xy*vec2(.495,-.495)/.73;
   if(localP.z<0.)uvFace.x*=-1.;
   vec2 address=(clamp(uvFace,-.49,.49)+.5+tile)*vec2(.25,.5);
   vec3 paint=texture2D(atelier,vec2(address.x,1.-address.y)).rgb;
   float band=detail.x;
   vec3 brass=vec3(1.,.618,.21), liquorice=vec3(.049,.019,.022);
   float outer=step(5.55,band);
   float edge=step(.43,band);
   vec3 rim=mix(brass,liquorice,outer);
   rim=mix(rim,liquorice,step(.45,band)*step(band,.97));
   rim=mix(rim,enamel.rgb,step(2.57,band)*step(band,3.28));
   float vis=visibility(pointWorld,n);
   vec3 base=mix(paint,rim,edge);
   vec3 c=diffuse(base,.96,n,vis)*.58 + base*mix(1.,.62,edge);
   c+=ggx(mix(vec3(.038),brass*.47,edge),mix(.21,.265,edge),n,eye)
       *sunColor*max(dot(n,sun),0.)*vis;
   float stroke=pow(max(0.,dot(r,normalize(vec3(-.38,.73,-.58)))),12.);
   float shine=abs(localP.x-.31*localP.y+mod(detail.z*.82,4.8)-2.1);
   c+=brass*stroke*(.053+edge*.79);
   c+=vec3(1.,.93,.77)*(1.-smoothstep(0.,.094,shine))*(.081+edge*.63);
   c+=.3*enamel.rgb*edge*(1.-outer);
   gl_FragColor=vec4(atmosphere(c,pointWorld),.304);
 }
`;

// Wrap three families of fibres around the sphere. Use derivatives to
// filter the fine plies before they become smaller than a screen pixel.
const threads = /*glsl*/ `
 ${lighting}
 ${varyings}
 vec2 wrapYarn(float v){
    float u=asin(clamp(v,-.99,.99))*33.;
    float coverage=1.-smoothstep(.23,2.7,fwidth(u));
    return vec2(cos(u)*coverage,sin(u)*coverage);
 }
 void main(){
   vec3 p=localP;
   vec3 n=normalize(surfaceN);
   vec3 eye=normalize(cameraPosition-pointWorld);
   float a=dot(p,vec3(.8,.6,0.)),b=dot(p,vec3(-.36,.48,.8));
   vec2 s0=wrapYarn(dot(p,vec3(.51,-.69,.51)));
   vec2 s1=wrapYarn(b),s2=wrapYarn(a);
   float m=smoothstep(.36,.41,abs(b));
   float l=smoothstep(.25,.28,abs(a));
   vec2 fibres=mix(s2,mix(s1,s0,m),l);
   float under=1.-.46*(1.-smoothstep(.0,.093,abs(a)-.27))*l;
   vec3 tint=mix(vec3(.58,.014,.079),vec3(1.,.298,.481),l*(1.-m*.6));
   vec3 albedo=tint*under*(.86+.23*fibres.x);
   float vis=visibility(pointWorld,n);
   vec3 c=albedo*.73+diffuse(albedo,.96,n,vis);
   c+=vec3(1.,.39,.48)*(.3+.19*fibres.y)*max(0.,n.y);
   c+=mix(vec3(1.,.083,.2),vec3(.27,1.,.91),detail.w)
           *pow(1.-sat(dot(n,eye)),2.)*2.7;
   gl_FragColor=vec4(atmosphere(c,pointWorld),.304);
 }
`;

const bubble = /*glsl*/ `
 ${varyings}
 uniform vec3 sun;
 void main(){
   vec3 eye=normalize(cameraPosition-pointWorld);
   vec3 n=normalize(surfaceN);
   float x=abs(dot(n,eye));
   float rim=1.-x;
   vec3 p=localP;
   float d=p.y+.104*sin(5.*p.x+1.8*detail.z)+.134*sin(3.6*p.z+detail.z);
   vec3 film=.62+.34*cos(vec3(.5,2.1,4.3)+d*7.5+rim*5.);
   vec3 tint=mix(enamel.rgb,film,.28+.19*sin(detail.z));
   float sparkle=pow(max(0.,dot(normalize(eye+sun),n)),121.);
   float edge=pow(rim,3.24);
   float curl=1.-smoothstep(.039,.074,abs(d-.55));
   float sheen=1.-smoothstep(.001,.014,abs(sin((d-detail.z*.62)*4.)));
   float glow=.012+edge*.36+.22*curl*rim+.065*sheen;
   float alpha=detail.w*glow;
   vec3 c=alpha*tint*1.6+(edge*edge+sparkle)*detail.w*.91;
   gl_FragColor=vec4(c,min(.72,alpha));
 }
`;

function geometry(stage, title, solid, fragment, options, maxCount = 16) {
  const mat = new T.ShaderMaterial({
    uniforms: stage.uniforms,
    vertexShader: vertex,
    fragmentShader: fragment,
    ...options,
  });
  mat.forceSinglePass = true;
  const batch = new Stream(
    stage,
    title,
    solid,
    mat,
    null,
    maxCount,
    ['basePin', 'across', 'upPin', 'coat'],
    false,
  );
  batch.mesh.layers.set(3);
  batch.mesh.renderOrder = options?.transparent ? 9 : 2;
  return batch;
}

export class Enamel {
  constructor(stage) {
    const sphere = new T.SphereGeometry(1, stage.compact ? 20 : 32, stage.compact ? 14 : 24);
    this.coins = geometry(
      stage,
      'Rosette pins',
      mint(),
      porcelain,
      {
        uniforms: { ...stage.uniforms, atelier: { value: labels() } },
      },
      3,
    );
    this.yarn = geometry(stage, 'Spools', sphere, threads);
    this.domes = geometry(stage, 'Soap film', sphere, bubble, glass);
  }
  mark(batch, pos, radius, right, up, kind, time, value = 1) {
    if (batch.count >= batch.capacity) return;
    const j = batch.count++ * 4;
    const c = paints[kind];
    pos.toArray(batch.basePin, j);
    batch.basePin[j + 3] = radius;
    right.toArray(batch.across, j);
    batch.across[j + 3] = time;
    up.toArray(batch.upPin, j);
    batch.upPin[j + 3] = value;
    c.toArray(batch.coat, j);
    batch.coat[j + 3] = kind;
  }
  flush() {
    this.coins.flush(false);
    this.yarn.flush(false);
    this.domes.flush(false);
  }
}

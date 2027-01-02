// A second coat over the existing opaque road. Resolve after atmospheric
// lighting and before the temporal filter. Only the exposed pixels in the
// original road mesh are drawn, so the wet pass needs no full-size buffer.
import * as T from '../vendor/engine.mjs';
import { reflectionReach } from './spans.mjs';
import { JIG } from '../core/cell.mjs';
import { WIDTH, HEIGHT, PIXELS } from '../core/sheet.mjs';

// Use the sign of the linear floating-point source's alpha for wet
// pavement. Positive alpha belongs to the car. A mixed car/pavement
// pixel suppresses part of the reflection at the silhouette.
const roadAlpha = -2;
const uniform = (value) => ({ value });
const runoff = /*glsl*/ `
uniform float lapLength;
uniform sampler2D puddles;
float standingWater(vec2 p){
  float root=5.1*textureLod(puddles,vec2(.5+p.y*${PIXELS / WIDTH},p.x/lapLength),0.).r;
  return root*root;
}
`;

// The road uses two vertex lookups for rain and 14 pixel samplers.
// Keep the combined count within 16 even on the smallest WebGL 2 tier.
export const roadRain = /*glsl*/ `
${runoff}
uniform float raining;
uniform sampler2D caution;
varying float moisture;
void rainNow(inout vec4 plan,vec2 at){
 moisture=raining<.5 ? 0. : standingWater(at);
 plan.w=textureLod(caution,vec2(at.x/lapLength+.5/2048.,.5),0.).r*102.;
}
`;
export const wetTar = /*glsl*/ `
  if(moisture>.0001){
    float wet=smoothstep(.0,.11,moisture);
    float shine=smoothstep(.24,1.14,moisture-.31*blotch-.24*y);
    float gloss=wet*mix(.58+.39*shine,.21+.68*shine,max(sand,sides));
    float pigment=sat(1.-(gold+prime)*.73-rumble*.36);
    base*=mix(vec3(1.),mix(vec3(.582,.608,.646),vec3(.56,.439,.384),max(sand,sides)),wet*(.39+.61*pigment));
    rough=mix(rough,mix(.292,.159,shine),gloss);
    nm=normalize(mix(nm,n,gloss*.92));
  }
`;

const resolve = /*glsl*/ `
uniform samplerCube surroundings;
uniform sampler2D patina;
uniform highp sampler2DArray surfaceSheets;
uniform float clockSeconds;
uniform float showGuide;
uniform int bodies;
uniform vec4 footprint[8];
uniform vec4 beams[8];
uniform vec2 clipTerms;
uniform vec2 texel;
uniform int steps;
varying vec3 wp;
varying vec3 nrm;
varying vec2 ribbon;
varying vec4 info;
varying vec4 wear;
${runoff}
#ifdef ROAD_TRACE
uniform sampler2D depthField;
uniform sampler2D sourceRgb;
uniform mat4 project;
float depthAt(vec2 uv){
  float raw=textureLod(depthField,uv,0.).r;
  return clipTerms.x/(1.-raw+clipTerms.y);
}
// Follow a line in projected space. Reciprocal depth is affine along
// this line, even for the very long rays seen at grazing incidence.
vec4 intersection(vec3 point,vec3 ray){
  float z=-point.z;
  float reach=min(162.,.96*z/max(ray.z,.0001));
  vec4 dst=project*vec4(point+ray*reach,1.);
  vec2 at=gl_FragCoord.xy*texel;
  vec2 delta=.5+.5*dst.xy/dst.w-at;
  vec2 wall=(mix(vec2(.001),vec2(.999),step(vec2(0.),delta))-at)/(abs(delta)+.000001);
  float length01=min(1.,min(abs(wall.x),abs(wall.y)));
  vec2 span=delta*length01;
  vec2 travel=abs(span/texel);
  float pixels=length(travel);
  if(pixels<3.)return vec4(0.);
  float inc=(1./dst.w-1./z)*length01;
  // Walk the dominant axis by whole pixels. The first four samples
  // touch consecutive texels and skip the reflector itself. Spread the
  // remaining budget over a longer ray with gently increasing strides.
  float run=max(travel.x,travel.y);
  float count=min(floor(run),float(steps));
  float remaining=max(0.,run-float(steps));
  float prev=0.;
  bool openSpace=false;
  for(int i=1;i<=38;i++){
    if(float(i)>count)break;
    float q=max(0.,float(i)-4.)/max(1.,count-4.);
    float t=(float(i)+floor(.5+remaining*q*q))/run;
    vec2 here=at+span*t;
    float surface=depthAt(here);
    float beam=1./(1./z+t*inc);
    if(beam<surface-.014){
      openSpace=true;
      prev=t;
      continue;
    }
    if(!openSpace) {
      if(surface>z-.075){prev=t;openSpace=true;}
      continue;
    }
    float lo=prev;
    float hi=t;
    for(int j=0;j<5;j++){
      float v=(lo+hi)*.5;
      if(1./(1./z+inc*v)<depthAt(at+v*span)-.016)lo=v;
      else hi=v;
    }
    here=at+hi*span;
    float behind=1./(1./z+hi*inc)-depthAt(here);
    float valid=1.-smoothstep(.2+.026*beam,1.3+.076*beam,abs(behind));
    if(valid>.001){
      vec2 edge=1.-abs(2.*here-1.);
      valid*=smoothstep(.01,.19,min(edge.x,edge.y))*smoothstep(1.,8.,hi*pixels);
      return vec4(here,hi*pixels,valid);
    }
    openSpace=false;
  }
  return vec4(0.);
}
#endif

// A raindrop makes a short wave train. Evaluate its slope where the
// reflection exits the water. The same cells and impact times are used
// by the still camera, the real-time view and a scrubbed replay.
vec2 ripple(vec2 point,float t){
 vec2 cell=floor(point);
 vec3 hash=fract(cell.xyx*vec3(.14317,.21103,.09219));
 hash+=dot(hash.yzx,hash+19.19);
 vec3 seed=fract((hash.xxy+hash.zyx)*hash.yxz);
 float age=fract(t*(.744+.71*seed.y)+seed.z)*3.86;
 vec2 off=fract(point)-(.312+.376*seed.xy);
 float rho=length(off);
 float delta=age*.365-rho;
 float wave=cos(delta*47.)*smoothstep(-.05,.029,delta)*(1.-smoothstep(.029,.269,delta));
 return wave*off*(1.-smoothstep(.01,.97,age))*(1.-smoothstep(.225,.312,rho))/max(.014,rho);
}
float spot(float x){return max(0.,1.-x*x);}
void main(){
  float footprintSize=length(fwidth(wp.xz));
  float coverage=1.;
  #ifdef ROAD_TRACE
    ivec2 pixel=ivec2(gl_FragCoord.xy);
    coverage=clamp(texelFetch(sourceRgb,pixel,0).a/(${roadAlpha}.),0.,1.);
    if(coverage<.001)discard;
    // Where one stretch of road hides another, test depth too. A
    // multisample resolve can choose an off-centre depth. Estimate the
    // depth change over one pixel on the local tangent plane using
    // z = constant - clipTerms.x / distance along the optical axis.
    float z=texelFetch(depthField,pixel,0).r;
    vec3 slope=mat3(viewMatrix)*nrm;
    vec2 shift=slope.xy*texel/vec2(project[0][0],project[1][1]);
    float height=abs(dot(cameraPosition-wp,nrm));
    float bias=2.*clipTerms.x*(abs(shift.x)+abs(shift.y))/max(.2,height);
    if(gl_FragCoord.z>z+.000000179+.84*bias)discard;
  #endif
  float mm=standingWater(ribbon);
  if(mm<.009)discard;
  vec3 relative=cameraPosition-wp;
  float range=length(relative);
  if(range>${reflectionReach}.)discard;
  vec3 toEye=relative/max(.001,range);
  vec3 n=normalize(nrm);
  float grit=max(info.z,info.w);
  vec2 stain=textureLod(patina,wp.xz*.113,1.).rg-vec2(.735,.645);
  vec2 scuff=textureLod(patina,wp.xz*.49,1.1).rg-vec2(.735,.645);
  vec3 small=textureLod(surfaceSheets,vec3(wp.xz*.68,0.),1.5).rgb;
  float grain=dot(small,vec3(.299,.587,.114))-.50;
  float film=mm+stain.x*.38+stain.y*.17+scuff.x*.25-.76*grain;
  float pool=smoothstep(.163,mix(.903,1.53,grit),film);
  float wet=smoothstep(.001,.29,mm);
  float glaze=mix(.714+.286*pool,.113+.887*pool,grit);
  vec2 tilt=(.132*stain+.084*scuff+.086*(small.rg-small.gb))*(1.-.88*pool);
  float detail=pool*(1.-smoothstep(.012,.063,footprintSize));
  if(detail>.005){
    vec2 wave=ripple(wp.xz*4.84,clockSeconds);
    #ifdef ROAD_TRACE
      wave+=ripple(wp.zx*5.96+23.314,clockSeconds*1.07).yx;
    #endif
    tilt+=wave*(.083*detail);
  }
  // The still surface above the aggregate smooths some of its normal
  // variation. Deep fills in the ruts have a flatter surface again.
  vec3 pond=normalize(vec3(n.x*(1.-.67*grit*pool),n.y,n.z*(1.-.67*grit*pool)));
  vec3 smoothN=normalize(pond+vec3(tilt.x,0.,tilt.y));
  float facing=clamp(dot(pond,toEye),0.,1.);
  vec3 r=reflect(-toEye,smoothN);
  float fresnel=.027+.83*pow(1.-facing,4.8);
  float power=(.046+.093*pool+fresnel*(.496+.347*pool))*glaze*wet;
  float masking=1.;
  vec3 signals=vec3(0.);
  for(int i=0;i<8;i++){
    if(i>=bodies)break;
    vec4 f=footprint[i];
    vec2 d=wp.xz-f.xy;
    if(dot(d,d)>261.)continue;
    vec2 side=vec2(-f.w,f.z);
    float x=dot(d,f.zw),y=dot(d,side);
    vec2 sep=max(vec2(abs(x+.14)-1.564,abs(y)-.678),vec2(0.));
    masking*=smoothstep(-.002,.47,dot(sep,sep));
    if(x> -1.95||abs(y)>6.3)continue;
    vec2 relativeToLight=vec2(${JIG.taillamp[1]}-x,.0);
    float lateral=dot(toEye.xz,side);
    float longitudinal=-dot(toEye.xz,f.zw);
    float gap=relativeToLight.x/max(.11,longitudinal);
    float peak=gap*facing-${JIG.taillamp[2]};
    float offset=y-gap*lateral;
    float across=abs(offset)-${JIG.taillamp[0]};
    float dx=across/(.269+.063*gap);
    float dy=peak/(.44+gap*(.195-.063*pool));
    float lobe=spot(dx)*spot(dy)*smoothstep(.47,.79,longitudinal)/(1.+gap*.24);
    float rainLamp=spot(offset/(.143+.043*gap))*spot((gap*facing-${JIG.rain[2]})/(.219+.069*gap));
    rainLamp*=smoothstep(.45,.78,longitudinal)/(1.+gap*.35);
    signals+=vec3(1.,.032,.007)*(lobe*(.354+1.71*beams[i].w)+rainLamp*(.881+1.51*beams[i].w));
  }
  power=coverage*min(.818,power);
  power*=masking*(1.-smoothstep(57.,${reflectionReach}.,range));
  if(showGuide>.001)power*=.97-.65*spot((ribbon.y-wear.x)*2.85);
  if(power<.003)discard;
  vec3 environment=min(vec3(3.5),textureLod(surroundings,r,3.43-1.6*pool).rgb);
  #ifdef ROAD_TRACE
    vec3 eye=(viewMatrix*vec4(wp,1.)).xyz;
    vec4 hit=intersection(eye,mat3(viewMatrix)*r);
    if(hit.a>.001){
      float blur=clamp((.014-.0113*pool)*hit.z,.57,6.42);
      vec2 h=texel*blur;
      vec3 centre=textureLod(sourceRgb,hit.xy,0.).rgb;
      vec3 spread=textureLod(sourceRgb,hit.xy+h*vec2(.416,.913),0.).rgb+
                  textureLod(sourceRgb,hit.xy+h*vec2(-.385,-.964),0.).rgb+
                  textureLod(sourceRgb,hit.xy+h*vec2(.913,-.423),0.).rgb+
                  textureLod(sourceRgb,hit.xy+h*vec2(-.799,.31),0.).rgb;
      vec3 radiance=mix(spread*.25,centre,.227+.323*pool);
      environment=mix(environment,min(vec3(4.17),radiance),hit.a*.965);
    }
  #endif
  vec3 color=environment*vec3(.91,.946,.97)+signals;
  gl_FragColor=vec4(color,power);
}
`;

function map(width, height) {
  const texture = new T.DataTexture(new Uint8Array(width * height), width, height, T.RedFormat);
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
export class Reflections {
  constructor(stage, base, vertex) {
    this.stage = stage;
    this.sheet = map(WIDTH, HEIGHT);
    this.sheet.wrapT = T.RepeatWrapping;
    this.braking = map(2048, 1);
    this.braking.wrapS = T.RepeatWrapping;
    const film = stage.film;
    film.road = this;
    Object.assign(base, {
      raining: uniform(0),
      roadMask: uniform(0),
      puddles: uniform(this.sheet),
      caution: uniform(this.braking),
    });
    this.wet = base.raining;
    this.bindings = {
      ...base,
      depthField: uniform(film.frame.depthTexture),
      texel: uniform(new T.Vector2()),
      clipTerms: uniform(new T.Vector2()),
      sourceRgb: uniform(film.frame.texture),
      project: uniform(null),
      surroundings: uniform(null),
      steps: uniform(34),
    };
    this.scene = new T.Scene();
    const create = (trace) =>
      new T.ShaderMaterial({
        defines: trace ? { ROAD_TRACE: 1 } : {},
        uniforms: this.bindings,
        vertexShader: vertex,
        fragmentShader: resolve,
        depthWrite: false,
        depthTest: !trace,
        transparent: true,
        blending: T.CustomBlending,
        blendSrc: T.SrcAlphaFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
        blendSrcAlpha: T.ZeroFactor,
        blendDstAlpha: T.OneFactor,
      });
    this.trace = create(true);
    this.light = create(false);
  }
  prepare(view) {
    const { indirect } = this.stage.film;
    const trace = view.main && this.wet.value && indirect.enabled && indirect.uniforms.intensity.value > 0;
    this.bindings.roadMask.value = trace ? roadAlpha : 0;
  }
  // Same topology as the opaque road with a shorter draw range.
  // Share every buffer, including the refined index stream.
  coating(source) {
    const geometry = new T.BufferGeometry();
    geometry.setIndex(source.index);
    for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute);
    geometry.boundingSphere = source.boundingSphere;
    const mesh = new T.Mesh(geometry, this.trace);
    mesh.matrixAutoUpdate = false;
    this.scene.add(mesh);
    return mesh;
  }
  sync(field, guide = field?.guide) {
    // Both dry profiles and both wet profiles fit the same R8 texture.
    // The previous quarter-metre encoding wrapped at 229.5 km/h.
    if (guide && this.plan !== guide) {
      this.braking.image.data.set(guide.speed.map((v) => Math.round(v * 2.5)));
      this.braking.needsUpdate = true;
      this.plan = guide;
    }
    if (!field) {
      this.wet.value = 0;
      return;
    }
    this.wet.value = 1;
    if (this.grid === field && this.revision === field.revision && Math.abs(this.time - field.time) < 0.068)
      return;
    field.copy(this.sheet.image.data);
    this.sheet.needsUpdate = true;
    this.revision = field.revision;
    this.time = field.time;
    this.grid = field;
  }
  draw(cam, target) {
    if (!this.wet.value) return;
    const { stage, bindings: u, scene } = this;
    const { renderer, film, quality } = stage;
    const direct = target === film.frame;
    // On Lite the environment probe and analytic lamps still contribute.
    // Never sample a color or depth buffer while writing into it.
    scene.overrideMaterial = direct ? this.light : this.trace;
    u.surroundings.value = stage.uniforms.surroundings.value;
    u.project.value = cam.projectionMatrix;
    u.steps.value = quality === 'ultra' ? 38 : 24;
    u.texel.value.set(1 / target.width, 1 / target.height);
    u.clipTerms.value.set(cam.near * cam.far, cam.near).multiplyScalar(1 / (cam.far - cam.near));
    const clear = renderer.autoClear;
    renderer.autoClear = false;
    film.temporal.offset(cam);
    renderer.setRenderTarget(target);
    renderer.render(scene, cam);
    film.temporal.restore(cam);
    renderer.autoClear = clear;
  }
}

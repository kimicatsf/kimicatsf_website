import * as T from '../vendor/engine.mjs';
import { JIG } from '../core/cell.mjs';
import { aperture, interiorUniforms } from './cabinLight.mjs';
import { cabinMaterial, flexGlove } from './instruments.mjs';
import { FINISH, VISOR } from './swatches.mjs';
import { projectors } from './projectors.mjs';
import { fluorescent } from '../world/underpass.mjs';
import { extinction } from './veil.mjs';
import { lighting } from './light.mjs';
import { FIELD } from '../core/field.mjs';
import { FINISHES } from '../core/club.mjs';
import { casing } from './casing.mjs';
import { scarUniforms, deform, abrade } from './creases.mjs';
import { boxes } from './cards.mjs';
import { coatings } from './coatings.mjs';
import { livery } from './livery.mjs';
import { unit, media, texture } from './stage.mjs';

// Centers of the two-piece forged wheels, in entry order.
// Unpainted lips and retaining nuts have their own finishes.
const spoke = [0xbbb8b2, 0x43392f, 0xf9ebd7, 0xf0d9b5, 0x5c534b, 0xdbb775, 0x747282, 0x8e999e];
function finishTable() {
  const data = new Uint8Array(64 * 2 * 4);
  FINISH.forEach(([, hex, rough, metal], i) => {
    const rgb = Number.parseInt(hex, 16);
    data.set([rgb >> 16, (rgb >> 8) & 255, rgb & 255, Math.round(rough * 255)], 4 * i);
    data[4 * (64 + i)] = Math.round(metal * 255);
  });
  // Metallic is scalar. The other three channels in this row hold
  // the visor's linear return from grazing to normal incidence.
  VISOR.forEach((rgb, i) => data.set(rgb, 4 * (64 + i) + 1));
  const t = new T.DataTexture(data, 64, 2, T.RGBAFormat);
  // Discrete finishes are read at exact texel centres.
  t.magFilter = t.minFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const vertex = /* glsl */ `
${casing}
${deform}
${flexGlove}
${aperture}
attribute vec2 uv1;
uniform mat4 upright[4];
varying vec3 wp;
varying vec3 norm;
varying vec3 pos;
varying vec4 finish;
void main(){
  vec3 p=position,n=normal;
  #ifdef INNER
    flexFingers(p,n,uv,uv1.x*63.);
  #else
    // The suspension shares the body draw. A reserved UV range
    // selects each upright and the distance along its control arm.
    if(uv.x>=2.){
      mat4 shift=upright[int(uv.x-1.5)];
      p=mix(p,(shift*vec4(p,1.)).xyz,uv.y);
      n=normalize(mix(n,mat3(shift)*n,uv.y));
    }else wrinkle(p,n);
  #endif
  wp=(modelMatrix*vec4(p,1.)).xyz;
  norm=mat3(modelMatrix)*n;
  vec3 rigid=wp;
  casingAt(wp,norm);
  #ifdef INNER
    illuminated=cockpitLight(wp,norm);
  #endif
  pos=position;
  finish=vec4(uv,uv1);
  // At the fort, a world translation exceeds 1.5 km. Project the local
  // point with the CPU-composed view transform or depth cancellation
  // can place a 1 mm screen behind its surround. Casing flex is a vector.
  vec4 eye=modelViewMatrix*vec4(p,1.);
  eye.xyz+=mat3(viewMatrix)*(wp-rigid);
  gl_Position=projectionMatrix*eye;
}
`;

export const fragment = /* glsl */ `
${lighting}
${projectors}
#ifdef INNER
varying vec3 illuminated;
#endif
${extinction}
uniform sampler2D table;
uniform samplerCube surroundings;
${fluorescent}
uniform vec4 laneFrame;
uniform vec4 culvert;
uniform float liveReflection;
uniform vec4 groundPlane;
uniform float braking;
uniform vec4 bulbs;
varying vec3 hubState;

// Three bands in the Wien tail. The absolute scale is matched to the
// exposure of our sky. The hat is cool and the speed increases outward.
vec3 iron(float c){
  float inv=1./(273.15+c);
  float r=3.58*exp(22260.*(.00093184-inv));
  return (r/(1.+r*.082))*vec3(1.,2.23*exp(-3650.*inv),4.1*exp(-8180.*inv));
}
uniform float exhaust;
uniform float reverse;
uniform float lights;
uniform vec3 enamel;
uniform vec3 trim;
uniform vec3 contrast;
uniform float soil;
uniform float showFinish;
uniform float spectral;
uniform float blink;
varying vec3 wp;
varying vec3 norm;
varying vec3 pos;
varying vec4 finish;

vec3 coating(float cosine){
  return texture2D(table,vec2((.5+sat(cosine)*63.)/64.,.75)).gba;
}

vec3 reflected(vec3 r,float rough) {
  float mip=rough*5.6;
  #ifdef INNER
  if(liveReflection>.95)return min(textureLod(surroundings,r,mip).rgb,vec3(6.));
  #endif
  vec3 c=mix(vec3(.075,.068,.066),skyRadiance(r,1.+mip),smoothstep(-.18,.08,r.y));
  if(liveReflection>.001){
    vec3 local=textureLod(surroundings,r,mip).rgb;
    c=mix(c,local,liveReflection);
  }
  return min(c,vec3(6.));
}
// One screen pixel can cover much of a polished tube. Broaden GGX at
// that footprint before evaluating direct light and the reflection mip.
// The shader accepts perceptual roughness, so variance adds to r^4.
float filtered(float r,float variance){
  float a=r*r;
  return min(1.,sqrt(sqrt(a*a+variance)));
}
vec3 clearCoat(vec3 base,vec3 n,vec3 v,vec3 env,float shade,float variance) {
  float nv=max(.001,dot(n,v)),nl=max(0.,dot(n,sun));
  float f=.044+.956*pow5(1.-nv);
  return mix(base,env,f)+.74*ggx(vec3(.037),filtered(.142,variance),n,v)*sunColor*(nl*shade);
}
${livery}
${coatings}
${boxes}
${cabinMaterial}
${abrade}
void main() {
  vec3 n=normalize(norm);
  vec3 dx=dFdx(n),dy=dFdy(n);
  float scatter=min(.034,.107*(dot(dx,dx)+dot(dy,dy)));
  vec3 v=normalize(cameraPosition-wp);

  float m=floor(finish.z*63.+.5);
  float ao=clamp(finish.w,.06,1.);
  vec4 color=texture2D(table,vec2((m+.5)/64.,.25));
  float metal=texture2D(table,vec2((m+.5)/64.,.75)).r;
  vec3 base=pow(color.rgb,vec3(2.2));
  float rough=color.a;
  #ifdef INNER
    // Four foil dyes on the little ball earned in the garage.
    if(m==29.&&finish.x<-.5){
      float foil=-finish.x-1.;
      vec3 dye=foil<.5?vec3(.331,.813,.689):foil<1.5?vec3(.981,.417,.526):
        foil<2.5?vec3(.949,.603,.166):vec3(.922,.904,.817);
      base=dye*dye*finish.y;
      rough=.239;
      metal=.476;
    }
  #endif
  float optical=occluded(wp);
  float shade=visibility(wp,n)*exp(-.74*optical);
  ao*=.84+.16*exp(-.67*optical);
  float alpha=1.;
  float aa=max(.00066,length(fwidth(pos))*.38);
  #ifndef ROTARY
    if(m==48.&&finish.y<-.003&&entrant==0){
      vec3 ink=texture2D(detailPrint,vec2(finish.x,-finish.y)).rgb;
      base=pow(ink,vec3(2.2));
      rough-=.075*ink.g;
    }
    if(m>=47.&&m<=51.||m==55.)textile(m,finish.xy,pos,aa,base,rough);
    if(m==52.||m==54.||m==63.){
      vec4 pad=texture2D(detailPrint,vec2(finish.x,.5+finish.y*.5));
      if(pad.a<.35)discard;
      if(m!=63.)base=pow(pad.rgb,vec3(2.2));
    }
    if(m==0.) {
      base=carPaint(pos,aa);
      if(entrant==1||entrant==6||entrant==7||edition==2||edition==5||edition==6){
        // Sunny's double glitter and the two metallic entries.
        vec2 flakes=texture2D(surfaceGrain,vec2(pos.x+.89*pos.z,pos.y-.48*pos.z)*11.).rg;
        float twinkle=smoothstep(.74,.96,flakes.r+.14*flakes.g);
        metal+=entrant==1||edition==2?.14:.27;
        rough+=.076*(flakes.g-.74);
        base*=1.+.317*twinkle;
      }
    }
    if(m==44.||m==46.)base=bladePaint(pos,aa);
    if(m==46.) {
      // Map the decal directly on the curved skin. The simplified
      // far wing can never cut through a finer offset decal mesh.
      vec2 place=vec2(.5+(finish.y<0.?1.:-1.)*finish.x/.514,1.-(abs(finish.y)-.131)/.752);
      vec2 cell=(vec2(180.,164.)+clamp(place,0.,1.)*vec2(320.,104.))/vec2(2048.,1024.);
      vec4 ink=texture2D(printSheet,pitCell+vec2(cell.x,1.-cell.y));
      if(all(lessThanEqual(abs(place-.5),vec2(.5))))base=mix(base,pow(ink.rgb,vec3(2.2)),ink.a);
      // Matching pair of studs beyond the type, as on Kimi's guide plane.
      float stud=length(vec2(abs(finish.x)-.435,(abs(finish.y)-.5)*.28));
      base=mix(base,contrast,1.-smoothstep(.008-aa,.008+aa,stud));
    }
    if(m==45.)base=lidPaint(pos,base,finish.x,aa);
    if(m==23. && entrant!=0)base=accent;
    if(m==38.) {
      if(entrant!=0)base=mix(enamel,contrast,.35);
      webbing(finish.xy,aa,base,rough);
    }
  #endif
  if(m==30.) {
    base=hubFinish;
    if(entrant==2||entrant==3||edition==1||edition==3)metal=.33;
  }
  if(m==11. && (entrant!=0||edition!=0))base=mix(accent,enamel,.11);
  if(m==27.||(m>=40.&&m<=43.)){
    bool race=m!=27. && m!=42.;
    vec4 decal=texture2D(printSheet,finish.xy+(race?pitCell:vec2(0.)));
    if(decal.a<.39) discard;
    base=pow(decal.rgb,vec3(2.2));
    if(m==41.||m==43.){
      if(decal.r>.61)discard;
      base=m==41.?vec3(1.,.93,.79):vec3(.031,.016,.009);
    }
    if(m==42.)base*=.54;
  }
  if(m==1.)base=trim;
  if(m==2.)base=contrast;
  if(m<=2.&&finish.y<-.065) {
    // Separate charts cover the sculpted sides and the dorsal fairing.
    if(entrant!=0||edition!=0)base=finish.y< -1.5?coverPrint(finish.xy,aa):sidePrint(finish.xy,aa);
    else if(finish.y> -1.5)base=signature(finish.xy,base,aa);
  }
  if(m==4.){
    float d=filament(pos,aa);
    base*=1.+.41*d;
    rough+=.049*d;
  }
  if(m==24.||m==31.||m==7.){
    if(m==24.&&finish.x>.0)base=sleeve(finish.xy);
    float grain=texture2D(surfaceGrain,vec2(pos.x+.41*pos.z,pos.y-.32*pos.z)*4.1).r;
    base*=.79+grain*.46;
    rough=min(1.,rough+.073);
    if(m==7.)ao*=.78;
  }
  if(m==28.){
    float holes=hexHole(vec2(pos.x-.72*pos.z,pos.y)*62.,max(.037,aa*59.));
    base*=1.5-.93*holes;
    ao*=1.-.81*holes;
  }
  if(m==12.||m==14.)base*=.19;
  if(m==13.)base*=.37;
  if(m==39.)base*=.125;
  float dirt=0.;
  #ifndef INNER
  if(soil>.003 && (m<=7.||m==19.||m==20.||m==27.||m==28.||m==30.||m==40.||m==41.||m==42.||m==44.||m==46.)){
    dirt=soil*dirtMask(pos,aa);
    if(m==19.)dirt*=.47*smoothstep(.077,.179,abs(pos.x));
    if(m==7.||m==30.||m==42.)dirt=soil*(.149+.08*texture2D(surfaceGrain,pos.yz*2.).r);
    base=mix(base,vec3(.242,.156,.092),dirt);
    rough=mix(rough,.94,dirt);
    metal*=1.-dirt;
  }
  // Grains on the rolling surface clear long before dust on the flank.
  // Use tire coordinates so the flecks rotate in the shutter pass too.
  if(m==7. && hubState.z>.0001){
    float face=smoothstep(.269,.309,length(pos.yz));
    float sand=texture2D(surfaceGrain,pos.yz*3.1+pos.x*vec2(.89,3.5)).r;
    float fine=texture2D(surfaceGrain,pos.yz*13.1+pos.x*vec2(-11.2,5.7)).r;
    float grit=hubState.z*face*(.062+.34*smoothstep(.274,.69,sand*.61+fine*.39));
    base=mix(base,vec3(.242,.156,.092),grit);
    rough=mix(rough,.95,grit);
    dirt=max(dirt,grit);
  }
  float wound=0.;
  #ifndef ROTARY
    wound=scratches(pos,m,aa,base,rough,metal,n);
    dirt=max(dirt,wound);
  #endif
  #endif
  float bead=0.;
  #ifndef INNER
    if(shower>.5){
      if(m==7. || m==30.){base*=.69;rough=mix(rough,.315,.58);}
      if(m<=3.||m==19.||m==36.||m==22.||m==23.||m==44.||m==45.||m==46.){
        bead=beading(pos,aa,n);
        rough=mix(rough,.113,.124+.728*bead);
        base*=1.-.149*bead;
      }
    }
  #endif
  rough=filtered(rough,scatter);
  if(m==46.)ao=mix(.56,1.,ao);
  float nv=max(dot(n,v),.001),nl=max(dot(n,sun),0.);
  vec3 r=reflect(-v,n);
  vec3 f0=mix(vec3(.04),base,metal);
  vec3 env=reflected(r,rough)*ao;
  float fresnel=pow5(1.-nv);
  vec3 f=mix(f0,vec3(1.-rough*.67),fresnel);
  vec3 diffuseCol=diffuse(base*(1.-metal),ao,n,shade);
  #if !defined(ROTARY) && !defined(INNER)
  if(showroom>.0){
    vec3 light=vec3(0.);
    bounce(env,light,n,r,wp,ao,rough,metal);
    diffuseCol+=light*base;
  }
  #endif
  vec3 spec=ggx(f0,rough,n,v)*sunColor*(nl*shade);
  vec3 c=(1.-f)*diffuseCol+spec+env*f*(1.-.79*rough);
  if(m==53.||m==54.){
     c+=switchboard(m,finish.xy);
     if(m==54.)c+=base*.596;
  }
  if(m==55.||m>=47.&&m<=51.){
     // Flocked trim suppresses reflections. Soft grazing sheen
     // follows the fibres on the rim and gloves.
     c=mix(c,diffuseCol,m==55.?.96:.77);
     c+=pow(1.-sat(nv),2.75)*ao*vec3(.029,.025,.022);
  }
  if(m<=3. || m==22. || m==23. || m==44. || m==45. || m==46.) {
    c=mix(clearCoat(c,n,v,env,shade,scatter),c,dirt);
  }
  if(m==19.) {
    float trans=.107+.862*pow5(1.-nv);
    c=mix(vec3(.016,.052,.058),env,trans)+spec;
    alpha=.114+.72*trans;
  }
  if(m==36.){
    // The sun is reflected by facets aligned with the half vector,
    // whereas the environment uses the surface normal. Apply the
    // interference response once, in place of Schlick Fresnel.
    f=coating(nv);
    vec3 direct=coating(sqrt(max(.0,.5+.5*dot(v,sun))));
    spec=ggx(vec3(1.),rough,n,v)*direct*sunColor*(nl*shade);
    vec3 smoke=vec3(.013,.01,.014)*ao*skyFill;
    c=(1.-f)*smoke+f*env*(1.-.79*rough)+spec;
  }
  if(bead>.001){
     c+=bead*(env*(.18+.471*pow5(1.-nv))+.041*skyFill);
  }
  if(laneFrame.w>0.){
    vec3 diff=wp-laneFrame.xyz;
    vec3 axis=normalize(culvert.xyz);
    vec2 lat=vec2(-axis.z,axis.x);
    vec3 coords=vec3(laneFrame.w+dot(diff.xz,axis.xz),dot(diff.xz,lat),diff.y-dot(diff.xz,axis.xz)*culvert.y);
    float blend=boreCover(coords.x);
    vec3 night=coverLight(base*(1.-metal),rough,f0,ao,n,v,coords,axis,wp);
    if(m==19.||m==36.)night*=.21;
    // The moving cube already contains the tubes on the player's
    // car. Retain this parallax but suppress stale sky at the portals.
    vec3 wall=vec3(.021,.026,.033);
    vec3 tunnel=liveReflection>.01?min(env,vec3(1.16)):wall;
    night+=tunnel*f*ao*(1.-.76*rough)*.61;
    c=mix(c,night,blend);
  }
  #ifndef INNER
  if(hubState.x>415.){
    float radius=length(pos.yz);
    if(m==33.){
      float gate=smoothstep(.08,.094,radius)*(1.-smoothstep(.135,.14,radius));
      float t=clamp((radius-.086)/.05,0.,1.);
      float brushing=(3.63*sin(664.*radius)+1.67*sin(1440.*radius))*(1.-smoothstep(.002,.014,aa));
      float rise=(hubState.x-hubState.y)*mix(.81,1.19,t);
      c+=gate*iron(hubState.y+rise+brushing);
    } else if((m==8.||m==30.) && radius>.078&&radius<.19){
      float bounce=.052*(1.-smoothstep(.063,.112,pos.x));
      c+=bounce*iron(hubState.x);
    }
  }
  #endif
  if(skyLight.y>.5&&spectral<.001){
    #ifdef INNER
    c+=illuminated*(base*(1.-metal*.78)+.083*f)*ao;
    // Green-blue bounce from the instruments fades into the tub.
    float screens=mix(.082,.053,sat(abs(pos.z+.54)*2.3));
    vec3 panelColor=mix(vec3(.178,.613,.64),vec3(.94,.263,.071),panel.w*.56);
    c+=ao*screens*panelColor*(.071+base*(1.-metal));
    #else
    float windowGlass=m==19.||m==36.?.075:1.;
    c+=lanterns(wp,n,v,(1.-f)*base*(1.-metal)*windowGlass,f0,rough)*mix(ao,1.,.21);
    vec3 spill=runningLights(wp,n,.018);
    c+=spill*ao*(base*(1.-metal*.89)*.364+f*.083);
    // Lift the grazing return at blue hour. The rim follows the sky
    // dome. Light from a red marker dies off within the rear structure.
    float grazing=pow(1.-sat(nv),3.);
    vec3 dusk=vec3(.61,.737,.961)*(.079+.105*sat(n.y+.47));
    c+=dusk*ao*(base*(1.-.61*metal)*.272+.127*f+.144*grazing);
    if(pos.z>1.36){
      float lampDist=length(pos-vec3(0.,${JIG.rain[2]},${-JIG.rain[1]}));
      float falloff=max(.0,1.-1.63*lampDist);
      c+=falloff*falloff*(.031+.064*braking+.022*shower)*vec3(1.,.019,.004)*(.24+base);
    }
    #endif
  }
  #ifndef INNER
  float lamp=pos.z<0.?(pos.x<0.?bulbs.x:bulbs.y):(pos.x<0.?bulbs.z:bulbs.w);
  if(abs(pos.x)<.194)lamp=1.;
  if(m==12.||m==13.||m==18.){
     float steady=m==13.?.89:.011+1.747*shower;
     c+=lamp*vec3(1.,.006,.001)*(steady+braking*(m==13.?3.83:6.47));
  }
  if(m==15.)c+=lamp*vec3(1.3,1.5,1.66)*1.45;
  if(m==16.){
    // The virtual filament lies behind a convex cover. Clear at
    // normal incidence, with a cool rim and warmer reflection at
    // oblique angles. Average the image before the cup goes subpixel.
    float radius=length(finish.xy*2.-1.);
    float pupil=1.-smoothstep(.396,.782,radius);
    float rim=1.-smoothstep(.022,.094,abs(radius-.836));
    float bright=1.-smoothstep(.06,.277,radius);
    vec3 glow=vec3(1.28,1.5,1.62)*(pupil*6.92+bright*13.2+.43);
    glow+=vec3(.31,.77,1.48)*rim*1.63;
    glow*=.604+.596*nv;
    vec3 shell=mix(c*.14,env,clamp(.104+.82*fresnel,.0,1.));
    vec3 point=shell+glow*(lights*lamp);
    c=mix(point,c+lamp*vec3(1.3,1.5,1.66)*(lights*3.8),smoothstep(.0029,.015,aa));
  }
  if(m==17.)c+=lamp*vec3(1.,.29,.032)*.57;
  if(m==39.)c+=lamp*reverse*vec3(2.9,2.7,2.4);
  #ifndef ROTARY
    if(lamp<.89 && (m==20.||m==34.||m==14.||m==15.||m==16.||m==13.)) {
      float lines=glassLines(pos,aa)*(1.-lamp);
      c=mix(c,vec3(.21,.217,.233)+env*.35,lines*.88);
    }
  #endif
  if(wound>0.&&(m>=12.&&m<=18.||m==39.))c*=1.-.85*wound;
  if(exhaust>.0&&pos.z>1.78){
    vec3 dp=pos-vec3(0.,${JIG.exhaust[2]},${-JIG.exhaust[1] + 0.03});
    float r2=dot(dp,dp);
    float kick=sat(dot(n,normalize(-dp)));
    c+=vec3(1.,.224,.032)*exhaust*(.19+.88*kick)*.0114/(.005+r2);
  }
  // Sky and cube-map reflections can't see the tire's own contact patch.
  // Quench their grazing highlights only where the tread meets the ground.
  if(m==7.||m==42.){
    float clearance=dot(groundPlane,vec4(wp,1.));
    c*=mix(.079,1.,smoothstep(-.009,.155,clearance));
  }
  #endif
  if(showFinish>.5)c=vec3(.33)+n*.29;
  if(spectral>=0.){
    float rim=pow(1.-sat(nv),2.);
    float grey=dot(c,vec3(.2126,.7152,.0722));
    c=mix(c,vec3(.72,1.16,1.)*(grey+.096),.28)+vec3(.11,.39,.34)*rim;
    alpha=spectral*(.649+.245*rim);
  }
  if(blink>0.)c=mix(c,vec3(.71,1.,.85),blink);
  #ifdef ROTARY
    gl_FragColor=vec4(log2(1.+8.*max(atmosphere(c,wp),vec3(0.)))/7.,1.);
  #else
    gl_FragColor=vec4(atmosphere(c,wp),alpha);
  #endif
}
`;

async function unpack(name) {
  const { scene } = await new T.GLTFLoader()
    .setMeshoptDecoder(T.MeshoptDecoder)
    .loadAsync(media(name + '.glb'));
  const panels = {};
  scene.updateMatrixWorld(true);
  scene.traverse((node) => {
    if (!node.isMesh) return;
    panels[node.name] = node.geometry.applyMatrix4(node.matrixWorld);
    node.material.dispose();
  });
  return panels;
}

export async function readCar(name = 'formula', compact = false) {
  const [sheet, labels, panels, wraps] = await Promise.all([
    texture('pit.webp', false, 8, compact),
    texture('controls.webp', false, 4),
    unpack(name),
    texture('wraps.webp', false, 8, compact),
  ]);
  return { panels, sheet, labels, wraps, table: finishTable() };
}

// Each foil, spoke set and low-detail silhouette occupies just one named
// submesh in grid.glb. The body, glazing, uprights and tire remain shared.
// Joining the inserts here keeps the wheels compatible with the same
// rolling shutter and spin transform as the driver's car.
export const wings = [0, 1, 2, 1, 3, 2, 3, 0];
export const spokes = [0, 1, 2, 3, 3, 1, 2, 0];
export function assemble(parts, far) {
  const { Body, Glass, Brake, DriveBrake, Rods, Wheel, Drive } = parts;
  const kits = [0, 1, 2, 3].map((i) => ({
    Wing: parts['Wing' + i],
    Wheel: T.mergeGeometries([Wheel, parts['Spoke' + i]]),
    Drive: T.mergeGeometries([Drive, parts['DriveSpoke' + i]]),
    distant: T.mergeGeometries([far.Body, far['Wing' + i]]),
  }));
  return FIELD.map((_, i) => ({
    panels: {
      Body,
      Glass,
      Rods,
      Brake,
      DriveBrake,
      Wheel: kits[spokes[i]].Wheel,
      Drive: kits[spokes[i]].Drive,
      Wing: kits[wings[i]].Wing,
    },
    distant: kits[wings[i]].distant,
  }));
}

export async function garage(compact = false) {
  const [hero, grid, distant] = await Promise.all([
    readCar(compact ? 'compact/formula' : 'formula', compact),
    unpack('grid'),
    unpack('distant'),
  ]);
  return { ...hero, entries: assemble(grid, distant) };
}

export function refinish(model, id) {
  const scheme = FINISHES[id] ?? FINISHES[0];
  const u = model.uniforms;
  for (const [i, k] of ['enamel', 'trim', 'contrast', 'accent', 'hubFinish'].entries()) {
    u[k].value.set('#' + scheme.palette[i]);
  }
  u.edition.value = scheme.id;
}

export function makeModel(stage, { panels, sheet, labels, wraps, table }, entry = 0) {
  const [body, dark, foil, detail] = FIELD[entry].colors.map((hex) => new T.Color('#' + hex));
  const uniforms = {
    laneFrame: unit(new T.Vector4(0, 0, 0, 0)),
    culvert: unit(new T.Vector4(1, 0, 0, 0)),
    liveReflection: unit(0),
    groundPlane: unit(new T.Vector4(0, 0, 0, 1)),
    surroundings: unit(null),
    ...stage.uniforms,
    ...scarUniforms(),
    ...interiorUniforms(),
    table: unit(table),
    printSheet: unit(sheet),
    skins: unit(wraps ?? sheet),
    edition: unit(0),
    detailPrint: unit(labels ?? sheet),
    panel: unit(new T.Vector4()),
    grasp: unit(new T.Vector4()),
    routeDot: unit(new T.Vector2()),
    pitCell: unit(new T.Vector2((entry % 4) / 4, (-352 * (entry >> 2)) / 1024)),
    treadGrit: unit(new T.Vector4()),
    padTrack: unit(new T.Vector4()),
    rotor: unit(new T.Vector4()),
    wheels: unit(new T.Vector4()),
    patches: unit(new T.Matrix4()),
    flex: unit(new T.Matrix4()),
    braking: unit(0),
    exhaust: unit(0),
    reverse: unit(0),
    lights: unit(0.52),
    surfaceGrain: unit(stage.maps.wear),
    soil: unit(0),
    showroom: unit(0),
    showFinish: unit(0),
    spectral: unit(-1),
    blink: unit(0),
    enamel: unit(body),
    trim: unit(dark),
    contrast: unit(foil),
    accent: unit(detail),
    entrant: unit(entry),
    upright: unit(Array.from({ length: 4 }, () => new T.Matrix4())),
    hubFinish: unit(new T.Color(spoke[entry])),
  };
  const paint = new T.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms });
  const cabin = panels.Cabin
    ? new T.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        uniforms,
        defines: { INNER: 1 },
      })
    : null;
  const glass = new T.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    // These exterior panels blend over the cage but are the foremost
    // surface for occlusion, depth of field and camera reprojection.
    depthWrite: true,
    uniforms,
  });
  const car = new T.Group();
  const nodes = {};
  const hubs = [];
  for (const [name, g] of Object.entries(panels)) {
    if (['Wheel', 'Brake', 'Drive', 'DriveBrake'].includes(name)) continue;
    const clear = name === 'Glass';
    const inner =
      cabin &&
      !['Body', 'Pillar', 'Rods', 'Helmet', 'LeftMirror', 'RightMirror', 'Glass', 'Wing'].includes(name);
    const mesh = new T.Mesh(g, clear ? glass : inner ? cabin : paint);
    if (!clear) mesh.renderOrder = inner ? (name === 'Cabin' ? -5 : -6) : -3;
    mesh.layers.set(clear ? 3 : 2);
    mesh.name = name;
    if (['Steering', 'Hands', 'RightHand', 'Upshift', 'Downshift', 'Hydraulic'].includes(name)) {
      mesh.position.set(JIG.rim[0], JIG.rim[2], -JIG.rim[1]);
      mesh.rotation.x = JIG.tilt;
    }
    if (name === 'Helmet') mesh.position.set(JIG.helmet[0], JIG.helmet[2], -JIG.helmet[1]);
    nodes[name] = mesh;
    car.add(mesh);
  }
  if (panels.Wheel)
    for (let i = 0; i < 4; i++) {
      const front = i < 2,
        side = i % 2 ? 1 : -1;
      const upright = new T.Group();
      upright.scale.x = side;
      const spec = front ? JIG.front : JIG.rear;
      const rim = new T.Mesh(front ? panels.Wheel : panels.Drive, paint),
        caliper = new T.Mesh(front ? panels.Brake : panels.DriveBrake, paint);
      const bind = new T.Vector3(side * spec.x, spec.z, -spec.y);
      upright.position.copy(bind);
      // Turn the loose wheel halfway round its vertical axis on the
      // left. Preserve tread chirality and readable sidewall lettering
      // without putting the brake caliper on the leading edge.
      rim.scale.z = side;
      rim.layers.set(2);
      caliper.layers.set(2);
      upright.add(rim, caliper);
      hubs.push({ upright, rim, caliper, bind, spec });
      car.add(upright);
    }
  stage.scene.add(car);
  return { car, paint, cabin, glass, nodes, hubs, uniforms };
}

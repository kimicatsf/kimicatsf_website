// A single instanced strip for the scattered light, projected shadows,
// impacts and soft trails. Opacity composites separately from radiance.
// Preserve the frame's alpha channel (used for the driving motion blur).
import * as T from '../vendor/engine.mjs';
import { Stream } from './instances.mjs';
import { V } from './stage.mjs';
import { glass } from './enamel.mjs';

const vertex = /*glsl*/ `
attribute vec4 startInk;
attribute vec4 endInk;
attribute vec4 axisA;
attribute vec4 axisB;
attribute vec4 dye;
varying vec2 st;
varying vec4 pigment;
varying vec3 model;
void main(){
  float y=uv.y;
  vec3 center=mix(startInk.xyz,endInk.xyz,y);
  st=uv*2.-1.;
  vec3 world=center+st.x*mix(axisA.xyz,axisB.xyz,y);
  pigment=dye;
  model=vec3(startInk.w,endInk.w,mix(axisA.w,axisB.w,y));
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}
`;
const fragment = /*glsl*/ `
varying vec2 st;
varying vec4 pigment;
varying vec3 model;
void main(){
 vec2 p=st;
 float x=abs(p.x),r=length(p),t=model.y;
 vec3 c=pigment.rgb;
 float a=0.;
 int id=int(model.x+.5);
 if(id==0){ // pool of light
   float q=max(0.,1.-r*r);
   c*=q*q*q;
 }else if(id==1){ // four-point reflected glint
   vec2 q=abs(p)*vec2(1.22,1.);
   float pips=1.-smoothstep(.0,1.,q.x+q.y+14.*q.x*q.y);
   c=(c*2.+1.32)*pips+c*max(0.,1.-r)*.41;
   a=.61*pips;
 }else if(id==2){ // luminous halo on the pavement
   float dist=abs(r-.729);
   float aa=max(.033,.67*fwidth(r));
   float line=1.-smoothstep(0.,aa+.037,dist);
   float arc=smoothstep(-.68,.7,cos(atan(p.x,p.y)*3.+t));
   c=c*(line*(1.18+arc*1.41)+.37*(1.-smoothstep(0.,.298,dist)));
   a=.45*line;
 }else if(id==3){ // cream, with a blue surface meniscus
   float u=atan(p.x,p.y);
   float rim=.77+.045*sin(7.*u+t*.51)+.071*cos(4.*u)+.045*cos(11.*u-1.2);
   float h=1.-smoothstep(.0,.119,rim-r);
   float edge=max(fwidth(r),.008);
   a=1.-smoothstep(rim-edge,rim+edge,r);
   c=mix(vec3(1.34,1.54,1.66),vec3(.41,1.18,1.86),h)*a;
   c+=vec3(1.47)*a*h*max(0.,sin(3.*u+1.5));
   a*=.91;
 }else if(id==4){ // energy ribbon, continuous between the segments
   float q=1.-smoothstep(0.,1.,x);
   a=.86*(1.-smoothstep(.038,.173,x));
   c=c*(q*q+1.36*a)+a*1.19;
 }else if(id==5){ // spooling thread, sparks and individual speed lines
   float along=1.-abs(p.y);
   a=smoothstep(0.,.17,along)*(.84-.84*smoothstep(.0,.76,x));
   c=c*(1.56*a+.372*along*(1.-x))+a*.52;
 }else if(id==6){ // fuel plume with a bright compressed core
   float ramp=(1.+p.y)*.5;
   float flutter=.9+.096*sin(29.*p.y+t);
   float q=1.-smoothstep(.02,flutter,x);
   float hot=1.-smoothstep(0.,.54,32.*x*x+ramp*ramp*.63);
   a=q*(1.-ramp*ramp);
   c=a*(c*(1.+1.5*q)+vec3(1.,.34,.05)*q)+hot*vec3(3.6,5.6,5.);
 }else if(id==7){ // soft contact
   a=.63*(1.-smoothstep(.0,.92,r));
   c*=0.;
 }else if(id==8){ // hot white milk droplets
   a=1.-smoothstep(.57,.82,r);
   c*=a*(1.6+p.y*.45);
 }else{
   a=(1.-smoothstep(.57,.93,r))*.8;
   c*=a;
 }
 float strength=pigment.a*max(0.,model.z);
 gl_FragColor=vec4(c*strength,min(.984,a*strength));
}
`;
export class Ribbons {
  constructor(stage) {
    const material = new T.ShaderMaterial({ ...glass, vertexShader: vertex, fragmentShader: fragment });
    material.forceSinglePass = true;
    const g = new T.PlaneGeometry(2, 2);
    const ink = (this.ink = new Stream(
      stage,
      'Road ribbons',
      g,
      material,
      null,
      1600,
      ['startInk', 'endInk', 'axisA', 'axisB', 'dye'],
      false,
    ));
    ink.mesh.layers.set(3);
    ink.mesh.renderOrder = 8;
    this.dir = V();
    this.side = V();
    this.view = V();
    this.right = V();
    this.up = V();
    this.eye = V();
    this.camera = stage.camera;
  }
  frame() {
    const cam = this.camera;
    this.right.setFromMatrixColumn(cam.matrixWorld, 0);
    this.up.setFromMatrixColumn(cam.matrixWorld, 1);
    this.eye.copy(cam.position);
  }
  line(a, b, left, right, w1, w2, color, intensity, kind, time = 0, fade = 1) {
    const { ink } = this;
    if (ink.count >= ink.capacity || intensity < 0.001) return;
    const j = ink.count++ * 4;
    a.toArray(ink.startInk, j);
    ink.startInk[j + 3] = kind;
    b.toArray(ink.endInk, j);
    ink.endInk[j + 3] = time;
    ink.axisA[j] = left.x * w1;
    ink.axisA[j + 1] = left.y * w1;
    ink.axisA[j + 2] = left.z * w1;
    ink.axisA[j + 3] = 1;
    ink.axisB[j] = right.x * w2;
    ink.axisB[j + 1] = right.y * w2;
    ink.axisB[j + 2] = right.z * w2;
    ink.axisB[j + 3] = fade;
    color.toArray(ink.dye, j);
    ink.dye[j + 3] = intensity;
  }
  strip(a, b, w1, w2, color, intensity, kind, time = 0, fade = 1) {
    const facing = this.view.subVectors(this.eye, a);
    const axis = this.side.crossVectors(this.dir.subVectors(b, a), facing).normalize();
    this.line(a, b, axis, axis, w1, w2, color, intensity, kind, time, fade);
  }
  stamp(center, x, y, rx, ry, color, intensity, kind = 0, time = 0) {
    const a = this.dir.copy(center).addScaledVector(y, -ry);
    const b = this.view.copy(center).addScaledVector(y, ry);
    this.line(a, b, x, x, rx, rx, color, intensity, kind, time);
  }
  glow(center, r, color, intensity, kind = 0) {
    this.stamp(center, this.right, this.up, r, r, color, intensity, kind);
  }
  flush() {
    this.ink.flush(false);
  }
}

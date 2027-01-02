// The reference car is split on the colour breaks in Kimi's racing
// drawing. Other crews get new masks on the same physical panels.
// The upper sidepod is unrolled from the radiator lip to the gearbox.
export const livery = /*glsl*/ `
uniform sampler2D printSheet;
uniform vec2 pitCell;
uniform vec3 accent;
uniform vec3 hubFinish;
uniform int entrant;
uniform int edition;
uniform sampler2D skins;

float ribbon(float distance,float radius,float aa){
  return clamp(.5+(radius-abs(distance))/(2.*aa),0.,min(1.,radius/aa));
}
float over(float signedDistance,float aa){
  return smoothstep(-aa,aa,signedDistance);
}

vec3 carPaint(vec3 p,float aa) {
  // The monocoque tapers to a cream safety cell around the number.
  // Two stripes divide on the damper cover and meet before inspection.
  if(entrant==0&&edition==0)return enamel;
  if(p.z>-.576)return enamel;
  float x=abs(p.x),s=-p.z;
  float tip=smoothstep(1.51,2.67,s);
  float w=.153-.079*tip+.018*sin(3.4*s);
  float edge=x-w;
  float label=smoothstep(1.485,1.837,s)*(1.-smoothstep(1.963,2.226,s));
  vec3 base=enamel;
  if(entrant==1){
    float trail=abs(x-.031)-.043*tip-.014;
    base=mix(base,accent,over(trail,aa));
    base=mix(base,contrast,ribbon(trail-.014,.005,aa));
    base=mix(base,trim,ribbon(edge,.011,aa));
  }else if(entrant==2||edition==3){
    float d=p.x+.076-.029*sin(7.*s);
    base=mix(base,accent,ribbon(d,.037,aa));
    base=mix(base,contrast,ribbon(d-.053,.012,aa));
    base=mix(base,contrast,ribbon(edge+.011,.008,aa));
  }else if(entrant==4||entrant==5){
    float repeat=abs(fract((s-1.41*x)*3.14)-.5);
    float stitches=ribbon(repeat-.125,.047,aa*3.14);
    base=mix(base,accent,stitches*smoothstep(.76,1.21,s)*(1.-smoothstep(1.58,1.924,s)));
    base=mix(base,contrast,ribbon(edge+.036,.015,aa));
  }else if(edition==6) {
    // Braided stripes leave a clear patch for the two sevens.
    float strand=.062*sin((s-.57)*5.25);
    float l=p.x-strand, r=p.x+strand;
    base=mix(base,trim,ribbon(edge,.006,aa));
    base=mix(base,contrast,ribbon(l,.013,aa));
    base=mix(base,trim,ribbon(r,.022,aa));
    base=mix(base,accent,ribbon(r,.013,aa));
    base=mix(base,contrast,ribbon(l,.013,aa)*smoothstep(.8,.87,cos((s-.57)*5.25)));
  }else if(entrant==6 || edition==5) {
    base=mix(base,accent,ribbon(p.x+.063,.017,aa));
    base=mix(base,contrast,ribbon(p.x-.052,.012,aa));
    base=mix(base,accent,ribbon(p.x-.081,.005,aa));
  }else{
    float line=.066+.026*sin(3.65*s+.51);
    base=mix(base,contrast,ribbon(x-line,.012,aa));
    base=mix(base,accent,ribbon(x-line-.024,.0045,aa));
    base=mix(base,trim,ribbon(edge,.0081,aa));
  }
  float band=smoothstep(.082,.144,x);
  // Keep both sevens legible even on the midnight finish.
  return mix(base,edition==5?vec3(.749,.853,.728):enamel,label*(1.-band));
}

// On the guide car, a Seafoam edge runs over each shoulder, meeting
// the lower band at the lip. Both vanish to a point at the gearbox.
vec3 signature(vec2 chart,vec3 base,float aa){
  float u=chart.x,v=-chart.y-.125;
  float arch=.198+.061*sin(4.14*u+.653)-.142*(1.-smoothstep(.0,.149,u));
  float width=.024+.052*smoothstep(.543,.943,u)+.081*(1.-smoothstep(.005,.179,u));
  width*=1.-smoothstep(.815,.96,u);
  return mix(base,contrast,ribbon(v-arch,width,1.23*aa));
}

vec3 lidPaint(vec3 p,vec3 milk,float panel,float aa) {
  if(entrant!=0)return mix(enamel,contrast,.12);
  if(edition==0)return milk;
  // The ear flanges and the shell carry different paint masks.
  if(panel<-.5)return mix(enamel,milk,.14);
  if(panel<.5)return milk;
  // Allow a wide pale field around the mark, freckles and number.
  float lower=1.-smoothstep(-.078,-.043,p.y);
  float top=smoothstep(.071,.096,p.y);
  float tint=mix(.15,.28,float(edition<4));
  vec3 glaze=mix(milk,enamel,mix(tint,.936,max(lower,top)));
  // A crop of the matching sidepod print fits between the ears.
  // It disappears below the back blade and has its own pinstripe.
  float center=edition==6?.791:edition==5?.734:edition==4?.684:edition==3?.792:edition==2?.291:.562;
  vec2 uv=vec2(center+p.x*1.927,.411+(p.z-.064)*7.71);
  uv=clamp(uv,vec2(.003),vec2(.997));
  vec3 art=pow(texture2D(skins,vec2(uv.x,1.-(float(edition-1)+uv.y)/6.)).rgb,vec3(2.2));
  float d=length(vec2(p.x,(p.z-.091)*1.136))-.088;
  float width=max(aa,.00038);
  float ink=smoothstep(.074,.092,p.y);
  glaze=mix(glaze,art,over(-d,width)*ink);
  return mix(glaze,contrast,ribbon(d-.0021,.0014,width)*ink);
}

vec3 sidePrint(vec2 chart,float aa) {
  float u=chart.x,v=-chart.y-.125;
  if(entrant==0){
    vec2 uv=vec2(clamp(u,.006,.994),1.-(float(edition-1)+clamp(v,.009,.991))/6.);
    return pow(texture2D(skins,uv).rgb,vec3(2.2));
  }
  float w=clamp(aa*1.764,.00027,.084);
  float edge=v-.482+.066*sin(5.66*u+.72);
  vec3 field=enamel;
  if(entrant==1) {
    // The sun rises just past the leading edge of the inlet.
    vec2 s=vec2((u-.159)*1.83,v-.52);
    float radius=length(s);
    float rays=abs(fract(3.179*atan(s.x,s.y+.000001))-.5);
    field=mix(field,contrast,ribbon(rays,.073,4.*w));
    field=mix(field,accent,over(.239-radius,w));
    field=mix(field,contrast,ribbon(radius-.27,.011,w));
    edge=v-.504-.107*sin(5.37*u-1.);
  }else if(entrant==2){
    // Petals laid on a diagonal. Every other flower is reversed.
    vec2 st=vec2(u*12.7+v*1.33,v*4.7);
    vec2 q=fract(st)-.5;
    float r=length(q);
    float petals=.285+.115*sin(5.*atan(q.x,q.y+.00001)+3.14*mod(floor(st.x),2.));
    field=mix(field,accent,over(petals-r,w*6.));
    field=mix(field,contrast,over(.083-r,6.*w));
    edge=v-.446+.068*cos(6.48*u);
  }else if(entrant==3||entrant==7){
    // A broken swell turns white at the crest.
    float wake=v-.279+.122*sin(u*8.42+.51);
    field=mix(field,contrast,ribbon(wake,.092,w));
    field=mix(field,accent,ribbon(wake-.117,.017,w));
    field=mix(field,trim,ribbon(wake+.135,.008,w));
    edge=wake-.232;
  }else if(entrant==4){
    float k=u+v*.171;
    float dash=abs(fract(5.36*k)-.5);
    field=mix(field,accent,over(.323-dash,w*5.37));
    field=mix(field,contrast,ribbon(dash-.291,.034,w*5.37));
    edge=v-.535+.174*(1.-u);
  }else if(entrant==5){
    vec2 q=abs(fract(vec2(11.4*u,4.69*v))-.5);
    float tile=q.x+q.y;
    field=mix(field,trim,over(.421-tile,7.*w));
    field=mix(field,contrast,ribbon(tile-.361,.034,6.64*w));
    field=mix(field,accent,over(.167-tile,6.64*w));
  }else{
    float d=v+.854*u;
    field=mix(field,accent,ribbon(d-.825,.095,w));
    field=mix(field,trim,ribbon(d-1.007,.047,w));
    field=mix(field,accent,ribbon(d-1.142,.014,w));
    edge=v-.457;
  }
  // Leave negative space around the sign writer’s work even where a
  // wave would naturally break across the team lettering.
  float clear=smoothstep(.234,.349,u)*(1.-smoothstep(.704,.864,u));
  edge=mix(edge,max(edge,v-.414),clear);
  vec3 paint=mix(field,trim,over(edge,w));
  paint=mix(paint,contrast,ribbon(edge-.034,.011,w));
  paint=mix(paint,accent,over(v-.903,w));
  return mix(paint,enamel,ribbon(v-.953,.016,w));
}
vec3 coverPrint(vec2 chart,float aa){
  float u=chart.x,v=-chart.y-2.;
  float line=v-.134-.087*u+.032*cos(8.83*u);
  float w=aa*1.13;
  vec3 coat=mix(enamel,trim,over(line,w));
  if(entrant==1||entrant==6||edition==4)coat=mix(coat,accent,ribbon(line+.067,.027,w));
  if(entrant==7)coat=mix(contrast,trim,over(line,w));
  coat=mix(coat,accent,ribbon(line-.042,.007,w));
  return mix(coat,contrast,ribbon(line,.011,w));
}
vec3 bladePaint(vec3 p,float aa) {
  if(entrant==0&&edition==0)return trim;
  float x=abs(p.x);
  vec3 tip=entrant==1||entrant==2||entrant==6?accent:enamel;
  vec3 c=trim;
  if(p.z>1.35){
    c=mix(c,tip,over(x-.361,aa));
    c=mix(c,contrast,ribbon(x-.335,.011,aa));
    if(x>.526){
      // Retain a dark frame around the cheek mark on the end plates.
      float border=p.y-.642+.245*(p.z-1.631);
      c=mix(tip,trim,over(border,aa));
      c=mix(c,contrast,ribbon(border-.026,.011,aa));
    }
  }else if(p.z< -1.955){
    float a=p.y-.123-.175*(2.571+p.z);
    c=mix(tip,trim,over(a,aa));
    c=mix(c,contrast,ribbon(a-.013,.006,aa));
  }else {
    c=mix(c,tip,.27);
  }
  return c;
}
`;

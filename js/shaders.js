// Real sizes throughout: 1.22 m lanes, 5 cm lines, a 30 m zone. x along the lane, y up, z to the runner's right.
const NOISE = `
uint hu(uvec2 v){v=v*1664525u+1013904223u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>16u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>16u;return v.x;}
float h2(vec2 p){return float(hu(uvec2(ivec2(p)+ivec2(40000)))>>8u)/16777215.;}
float n2(vec2 x){vec2 i=floor(x),f=x-i;f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p,int o){float a=.5,s=0.;for(int i=0;i<o;i++){s+=a*n2(p);p=mat2(.8,-.6,.6,.8)*p*2.03;a*=.5;}return s;}
`;
const LIGHT = `
const vec3 SUNC=vec3(5.4,3.15,1.55), SKY=vec3(.42,.46,.66), HAZE=vec3(1.05,.66,.42);
vec3 film(vec3 x,vec2 px){x*=.92;x=max(x,0.);x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);x=pow(clamp(x,0.,1.),vec3(1./2.2));float l=dot(x,vec3(.3,.59,.11));x=mix(vec3(l),x,1.06);return x+(h2(px)-.5)*.022;}
`;
export const V_FULL = `void main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0,1);}`;
export const WORLD = NOISE + LIGHT + `
uniform vec3 uEye,uR,uU,uF,uSun;uniform vec4 uLens,uView,uBox;uniform vec2 uRes,uFeet;uniform float uTape,uHas,uSpot;uniform int uTop;uniform sampler2D uMask,uPan;out vec4 O;
float band(float x,float c,float w,float px){float e=max(px,.0008);return clamp((w*.5-abs(x-c))/e+.5,0.,1.)*min(1.,w/e);}
float inside(float x,float a,float b,float px){return clamp((x-a)/px+.5,0.,1.)*clamp((b-x)/px+.5,0.,1.);}
// track surface, lines and tape. q = (x,z), px = size of one pixel on the ground along each axis
vec3 surface(vec2 q,vec2 px,out float gloss,out float grain,out float paint){
  float d=max(px.x,px.y),near=smoothstep(.02,.002,min(px.x,px.y)),lane=(q.y+.61)/1.22,k=floor(lane);bool on=q.y>-7.95&&q.y<1.85;gloss=0.;paint=0.;grain=0.;
  if(q.y<-8.35||q.y>2.75){float m=step(0.,sin(q.x*.55))*.10;float b=fbm(q*vec2(3.,3.),4),c=fbm(q*vec2(60.,38.),2);vec3 g=mix(vec3(.060,.105,.028),vec3(.150,.185,.052),b*.6+c*.5*near);return g*(.86+m)*(q.y>2.75?.8:1.);}
  float big=fbm(q*vec2(.35,.9),4),mid=fbm(q*vec2(2.3,5.)+7.,4),fine=n2(q*230.)*.6+n2(q*520.)*.4;grain=mix(.5,fine,near);
  vec3 c=mix(vec3(.300,.070,.043),vec3(.400,.112,.070),big);c*=.80+.34*mid;c*=mix(1.,.80+.40*fine,near);
  float wear=exp(-pow((fract(lane)-.5)/.24,2.));c=mix(c,c*vec3(.80,.80,.84),wear*.45*(.5+mid));   // where feet land, lane after lane
  float seam=band(fract(q.x/18.3)*18.3,9.,.012,px.x)*.35;c*=1.-seam;gloss=.55+.3*mid;
  if(!on)return c*.86;
  float w=0.;for(int i=0;i<9;i++){float z=.61+1.22*float(i-7);w=max(w,band(q.y,z,.05,px.y));}
  float lx=q.x+(k-0.)*3.4*step(.5,abs(k)),in_=step(.03,abs(fract(lane)-.0))*step(abs(fract(lane)-.5),.48);   // each lane is staggered; ours is lane 0 here
  float ends=max(band(lx,0.,.05,px.x),band(lx,30.,.05,px.x))*in_;
  float yel=0.;{float u=abs(fract(lane)-.5)*1.22;yel=max(inside(lx,.10,.10+.42*(1.-u/.40),px.x),inside(lx,29.48+.42*u/.40,29.90,px.x))*step(u,.40);yel=max(yel,band(lx,20.,.05,px.x)*step(.40,u)*step(u,.58));}
  float worn=smoothstep(.20,.52,fbm(q*vec2(9.,26.),4)+.24)*mix(1.,.72+.28*step(.32,fine),near);
  c=mix(c,vec3(.78,.75,.68)*(.82+.2*mid),w*worn);c=mix(c,vec3(.80,.77,.70)*(.82+.2*mid),ends*worn);c=mix(c,vec3(.86,.55,.07),yel*worn*.94);paint=max(max(w,ends),yel)*worn;
  return c;}
void main(){vec2 f=gl_FragCoord.xy;
  if(uTop==1){vec2 q=vec2(uView.w+(f.x-uView.x)/uView.z,(uView.y-f.y)/uView.z);vec2 px=vec2(1./uView.z);float gl,gr,pa;vec3 c=surface(q,px,gl,gr,pa);
    float th=max(.075,px.x*7.),t=inside(q.x,uTape-th*.5,uTape+th*.5,px.x)*inside(q.y,-.60,.60,px.y),ts=inside(q.x,uTape-th*.5+.05,uTape+th*.5+px.x*3.,px.x*2.)*inside(q.y,-.58,.66,px.y*2.);
    float ours=inside(q.y,-.61,.61,px.y);c*=mix(.40,1.,ours);if(uSpot>.5)c*=mix(1.,1.35,ours*inside(q.x,0.,30.,px.x));c*=1.-.55*ts*ours;c=mix(c,vec3(1.0,.80,.36)*(.9+.12*n2(q*vec2(90.,14.))),t);
    vec3 L=SUNC*.42+SKY*.30;float edge=smoothstep(0.,60.,uView.y+2.2*uView.z-f.y);c*=mix(1.,.62,smoothstep(1.85,3.2,q.y));O=vec4(film(c*L,f),1);return;}
  vec2 s=(f/uRes*2.-1.+vec2(-uLens.z,-uLens.w)*1.)*uLens.xy;vec3 d=normalize(uF+uR*s.x+uU*s.y);
  // The stadium is one painted picture on a 70 m drum around the track, so it slides past at about the right speed as the camera moves.
  vec2 hd=d.xz/length(d.xz);vec2 w=hd*70.+vec2(uEye.x-6.,uEye.z);float wl=length(w);vec2 pu=vec2((atan(w.y,w.x)+.42)/2.4,1.-(d.y/length(d.xz)*70./wl+.075)/.72);vec4 pan=texture(uPan,pu);{float k=smoothstep(.12,.01,pu.y);if(k>0.)pan=mix(pan,textureLod(uPan,vec2(pu.x,.10),8.),k);}vec3 haze=textureLod(uPan,vec2(pu.x,.874),6.).rgb;
  if(d.y>-.0012){vec3 sky=mix(vec3(.62,.60,.58),vec3(.36,.43,.55),smoothstep(0.,.5,d.y));O=vec4(mix(sky,pan.rgb,pan.a)+(h2(f)-.5)*.02,1);return;}
  float t=-uEye.y/d.y;vec2 q=uEye.xz+d.xz*t;vec2 px=max(abs(dFdx(q))+abs(dFdy(q)),vec2(.0004));float gl,gr,pa;vec3 al=surface(q,px,gl,gr,pa);
  float th=.05,tp=inside(q.x,uTape-th*.5,uTape+th*.5,px.x)*inside(q.y,-.585,.585,px.y);al=mix(al,vec3(.95,.70,.26)*(.88+.2*n2(q*vec2(160.,24.))),tp);
  float sh=1.;if(uHas>.5){vec2 u=(q-uBox.xy)/uBox.zw;float far=min(abs(q.x-uFeet.x),abs(q.x-uFeet.y));float l=clamp(1.2+far*1.1,0.,4.5);if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.)sh=1.-smoothstep(.12,.88,textureLod(uMask,u,l).r)*.96;vec2 c=vec2(uFeet.x,-.2),e=vec2(uFeet.y,.2);sh*=1.;}
  bool grass=q.y<-8.35||q.y>2.75;vec2 e=vec2(.004,0);float bump=grass?0.:smoothstep(.012,.0015,min(px.x,px.y));vec3 n=vec3(0,1,0);if(bump>0.){float a=n2(q*230.),bx=n2((q+e.xy)*230.),bz=n2((q+e.yx)*230.);n=normalize(vec3((a-bx)*.30*bump,1.,(a-bz)*.30*bump));}
  float nl=max(dot(n,uSun),0.)*1.9;vec3 h=normalize(uSun-d);float ro=grass?.9:mix(.55,.42,pa),nh=max(dot(n,h),0.),A=ro*ro,D=A*A/(3.14*pow(nh*nh*(A*A-1.)+1.,2.)),F=.035+.965*pow(1.-max(dot(h,-d),0.),5.);
  vec3 col=al*(SUNC*nl*sh+SKY*.55+vec3(.30,.16,.09)*.35)+SUNC*D*F*.055*sh*nl*(grass?.15:1.)+HAZE*pow(1.-max(-d.y,0.),9.)*(grass?.05:.16)*mix(.35,1.,sh);
  O=vec4(mix(mix(haze,film(col,f),exp(-t*.0075)),pan.rgb,pan.a),1);}`;

const SKIN = `layout(location=0)in vec3 aP;layout(location=1)in vec2 aM;layout(location=2)in vec3 aN;layout(location=3)in uvec4 aB;layout(location=4)in vec4 aW;uniform mat4 uB[17];mat4 bone(){return uB[aB.x]*aW.x+uB[aB.y]*aW.y+uB[aB.z]*aW.z+uB[aB.w]*aW.w;}`;
export const V_BODY = SKIN + `uniform mat4 uVP;out vec3 vP,vN,vR;out float vA;flat out int vM;void main(){mat4 m=bone();vec3 r=aP/16000.;vec4 p=m*vec4(r,1);vP=p.xyz;vN=mat3(m)*aN;vR=r;vA=aM.y/255.;vM=int(aM.x+.5);gl_Position=uVP*p;}`;
export const BODY = NOISE + LIGHT + `in vec3 vP,vN,vR;in float vA;flat in int vM;uniform vec3 uSun,uEye;uniform float uTeam;uniform vec2 uRes;out vec4 O;
// Clothes, hairline and shoes get their edges from the rest pose, so they stay sharp however coarse the mesh is.
int dress(vec3 r){float z=abs(r.z);if(r.y<.2)return vM==3&&r.y<.070+.30*max(-r.x-.02,0.)+.16*max(r.x-.0,0.)?3:r.y<.135?5:0;if(r.y>1.56)return r.y-1.715-(r.x-.02)*.62>0.&&vM!=1?4:0;if(z>.235||(r.y<1.40&&vM==0&&z>.19&&r.y>1.0))return 0;
  float neck=length(vec2(r.z,r.y-1.545+.36*clamp(r.x+.02,0.,1.)))-.112,arm=length((vec3(r.x+.01,r.y-1.418,z-.205))/vec3(1.7,1.,.62))-.108;
  if(r.y>.992)return neck>0.&&arm>0.?1:0;return r.y>.757+.035*abs(z-.09)/.09?2:0;}
void main(){vec3 n=normalize(vN),v=normalize(uEye-vP);int M=dress(vR);
  if(M==1||M==2){float a=fbm(vR.xy*vec2(26.,9.)+vR.z*21.,3),b=fbm((vR.xy+vec2(.006,0))*vec2(26.,9.)+vR.z*21.,3),c=fbm((vR.xy+vec2(0,.006))*vec2(26.,9.)+vR.z*21.,3);n=normalize(n+vec3(a-b,a-c,(a-b)*.7)*1.5);}
  float nl=dot(n,uSun),ro=.55,sss=0.;vec3 al;
  if(M==0){al=uTeam<.5?vec3(.235,.120,.070):vec3(.360,.200,.125);al*=.92+.16*fbm(vR.xy*30.+vR.z*17.,3);ro=.42;sss=.35;}
  else if(M==1){al=vec3(.030,.075,.330);al=mix(al,vec3(.90,.42,.08),smoothstep(.002,-.002,abs(vR.y-1.20)-.032));ro=.62;}
  else if(M==2){al=vec3(.018,.022,.040)*(1.+2.2*smoothstep(.002,-.002,abs(vR.y-.98)-.012));ro=.55;}
  else if(M==3){float z=abs(vR.z)-.101,st=smoothstep(.004,.0,abs(vR.y-.020-.30*(vR.x+.03)))*step(vR.x,.09)*step(.0,vR.x);al=mix(vec3(.80,.20,.035),vec3(.85,.80,.72),max(st,smoothstep(.018,.013,vR.y)));al*=1.-.45*smoothstep(.0035,.001,abs(vR.y-.019));ro=.45;}
  else if(M==5){al=vec3(.66,.63,.58)*(.86+.2*step(.5,fract(vR.y*140.)));ro=.8;}
  else{al=vec3(.020,.014,.011)*(uTeam<.5?1.:1.5)*(.6+.9*fbm(vR.xz*vec2(120.,120.)+vR.y*60.,2));ro=.6;}
  float lit=max(nl,0.),wrap=max((nl+sss)/(1.+sss),0.);vec3 h=normalize(uSun+v);float nh=max(dot(n,h),0.),A=ro*ro,D=A*A/(3.14*pow(nh*nh*(A*A-1.)+1.,2.)),fr=pow(1.-max(dot(n,v),0.),4.),F=.04+.96*pow(1.-max(dot(h,v),0.),5.);
  vec3 sun=SUNC*.92*(vec3(lit)+vec3(.9,.28,.12)*(wrap-lit)*step(.01,sss)),amb=mix(vec3(.46,.20,.12)*.75,SKY*.95,n.y*.5+.5);
  vec3 c=al*(sun*smoothstep(.22,.85,vA)+amb*vA*1.45)+SUNC*lit*D*F*.30+mix(SKY,HAZE,.6)*fr*.10*vA+SUNC*pow(1.-max(dot(n,v),0.),4.)*pow(max(dot(-v,uSun),0.),1.5)*max(nl+.35,0.)*.17*vA;
  O=vec4(film(c,gl_FragCoord.xy),1);}`;
export const V_SHADE = SKIN + `uniform vec3 uSun;uniform vec4 uBox;void main(){vec4 p=bone()*vec4(aP/16000.,1);vec2 q=p.xz-uSun.xz/uSun.y*max(p.y,0.);gl_Position=vec4((q-uBox.xy)/uBox.zw*2.-1.,0,1);}`;
export const SHADE = `out vec4 O;void main(){O=vec4(1);}`;
export const V_MARKS = `layout(location=0)in vec4 aI;layout(location=1)in float aS;uniform vec4 uView;uniform vec2 uRes;out vec2 vU;flat out int vK;flat out float vH;void main(){vec2 c=vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4,gl_VertexID==2||gl_VertexID==4||gl_VertexID==5)*2.-1.;vU=c;vK=int(aI.w+.5);vH=aI.y*37.+aI.z;vec2 s=(vK==1?vec2(.42,.085):vK==2?vec2(.17,.17):vec2(.20,.13))*aS;c*=s;float a=aI.z,k=cos(a),n=sin(a);c=vec2(c.x*k-c.y*n,c.x*n+c.y*k);vec2 q=aI.xy+c,f=vec2(uView.x+(q.x-uView.w)*uView.z,uView.y-q.y*uView.z);gl_Position=vec4(f/uRes*2.-1.,0,1);}`;
export const MARKS = NOISE + LIGHT + `in vec2 vU;flat in int vK;flat in float vH;out vec4 O;void main(){
  if(vK==1){float e=smoothstep(1.,.86,abs(vU.x))*smoothstep(1.,.75,abs(vU.y)),l=.35+.75*pow(1.-abs(vU.y-.25),2.);O=vec4(film(vec3(1.05,.34,.12)*l*2.1,gl_FragCoord.xy),e);return;}
  float r=length(vU);if(vK==2){float k=smoothstep(1.,.85,r)*smoothstep(.52,.68,r);O=vec4(film(vec3(1.,.78,.35)*2.6,gl_FragCoord.xy),k);return;}
  float g=n2(vU*5.+vH*9.)*.6+n2(vU*13.+vH*5.)*.4;float a=smoothstep(1.,.35,r+.5*(g-.5));O=vec4(film(vec3(.92,.88,.80)*2.2,gl_FragCoord.xy),a*(.55+.35*g));}`;
export const V_BATON = `uniform mat4 uVP;uniform vec3 uA,uB;uniform float uRad;out vec3 vP,vN;out float vT;void main(){int q=gl_VertexID/6,i=q%24,r=q/24,c=gl_VertexID%6;vec2 k=vec2(c==1||c==2||c==4,c==2||c==4||c==5);float a=(float(i)+k.x)/24.*6.28318;float ts[7]=float[7](0.,0.,.02,.98,1.,1.,1.),rs[7]=float[7](.72,.92,1.,1.,.92,.72,.72);int j=r+int(k.y);float t=ts[j],rr=rs[j];vec3 d=normalize(uB-uA),x=normalize(cross(d,vec3(.1,1,.2))),y=cross(d,x);vN=x*cos(a)+y*sin(a);vP=mix(uA,uB,t)+vN*uRad*rr;vT=t;gl_Position=uVP*vec4(vP,1);}`;
export const BATON = NOISE + LIGHT + `in vec3 vP,vN;in float vT;uniform vec3 uSun,uEye;uniform vec2 uRes;out vec4 O;void main(){vec3 n=normalize(vN),v=normalize(uEye-vP);if(dot(n,v)<0.)n=-n;float nl=max(dot(n,uSun),0.);vec3 h=normalize(uSun+v),r=reflect(-v,n);float s=pow(max(dot(n,h),0.),60.);vec3 al=vec3(.95,.62,.12);vec3 e=mix(vec3(.45,.17,.09),mix(HAZE,SKY,smoothstep(.0,.6,r.y)),smoothstep(-.12,.10,r.y));O=vec4(film(al*(SUNC*nl*.35+e*.75)+SUNC*s*.8,gl_FragCoord.xy),1);}`;

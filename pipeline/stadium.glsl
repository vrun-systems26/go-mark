// A small high school stadium at golden hour, painted once around the track. t = (azimuth from the running direction, tangent of elevation).
//@def SUN normalize(vec3(.9025,.156,.402))
//@def SUNI 24.
//@def BM 8.e-3
//@frame wide -.42 -.075 1.98 .645
const float EYE=1.45;
vec3 sunC(){return sunTrans(vec3(0,6360.05,0),SUN)*SUNI;}
vec3 air(vec3 d){return mix(skyB(normalize(vec3(d.x,.05,d.z)),3.5)*.8,sunC()*.085,.42*pow(max(dot(d,SUN),0.),5.));}
vec3 sky(vec3 d){vec3 c=skyB(d,0.);if(d.y>.002){vec2 u=d.xz/(d.y+.12)*.62;float w=fbm2(u*1.3+4.,4)*1.2,n=fbm2(u*vec2(.45,1.7)+w,7),k=smoothstep(.46,.76,n)*smoothstep(0.,.07,d.y),l=fbm2(u*vec2(.45,1.7)+w+SUN.xz*.14,5);vec3 lit=sunC()*.10;c=mix(c,skyB(vec3(0,1,0),7.)*.95+lit*(.22+1.7*clamp((n-l)*3.2+.42,0.,1.)+1.9*pow(max(dot(d,SUN),0.),10.)),k*.82);}
  return c+sunC()*1.3*smoothstep(.99982,.99995,dot(d,SUN))+sunC()*.05*pow(max(dot(d,SUN),0.),60.);}
// ---- things with shape: bleachers, press box, light poles, a fence. x: to the right, z: the running direction (metres)
float bx(vec3 p,vec3 c,vec3 b){return box(p-c,b);}
float bleach(vec3 p){vec3 q=p-vec3(33.,0,46.);if(abs(q.z)>27.||q.x<-2.||q.x>11.5)return max(max(abs(q.z)-26.,-q.x-1.),q.x-11.)+.4;
  float r=clamp(round(q.x/.76),0.,12.),y=.55+r*.36;float d=box(q-vec3(r*.76,y,0),vec3(.14,.022,26.));d=min(d,box(q-vec3(r*.76+.34,y-.30,0),vec3(.20,.018,26.)));     // seats and foot boards
  float s=clamp(round(q.z/2.6),-10.,10.)*2.6;vec3 u=q-vec3(0,0,s);d=min(d,box(vec3(u.x-4.6,u.y-(.55+4.6*.4737)+.35-(u.x-4.6)*.4737,u.z),vec3(4.6,.05,.03))*.9);float px=clamp(round(q.x/2.3),0.,4.)*2.3;float h=.2+px*.4737;d=min(d,box(vec3(q.x-px,q.y-h*.5,u.z),vec3(.035,h*.5,.035)));
  d=min(d,max(abs(length(vec2(q.x-9.7,q.y-5.95))-.02)-.0,abs(q.z)-26.));d=min(d,box(vec3(q.x-9.7,q.y-5.4,u.z),vec3(.02,.55,.02)));return d;}
float press(vec3 p){float d=bx(p,vec3(45.4,6.6,45.),vec3(1.5,1.35,6.5));d=max(d,-bx(p,vec3(43.7,6.9,45.),vec3(.5,.62,6.1)));d=min(d,bx(p,vec3(45.2,8.05,45.),vec3(2.0,.09,6.9)));return min(d,bx(p,vec3(45.6,2.7,45.),vec3(.12,2.7,6.)));}
float pole(vec3 p,vec3 c){vec3 q=p-c;float d=length(q.xz)-mix(.24,.11,clamp(q.y/24.,0.,1.));d=max(d,q.y-24.);for(int i=0;i<3;i++){float y=22.6+.95*float(i);d=min(d,box(q-vec3(0,y,0),vec3(.05,.05,2.5)));float z=clamp(round(q.z/.82),-3.,3.)*.82;vec3 u=q-vec3(-.22,y-.05,z);u.xy=mat2(.88,.47,-.47,.88)*u.xy;d=min(d,max(length(u)-.29,abs(u.x)-.16));}return d;}
float fence(vec3 p){vec3 q=p-vec3(21.,0,40.);float z=clamp(round(q.z/3.),-24.,24.)*3.;float d=max(length(vec2(q.x,q.z-z))-.03,q.y-1.22);d=min(d,length(vec2(q.x,q.y-1.2))-.022);return max(d,abs(q.z)-73.);}
float board(vec3 p){float d=bx(p,vec3(20.,5.2,112.),vec3(5.2,1.9,.25));d=min(d,bx(p,vec3(16.6,1.7,112.),vec3(.14,1.8,.14)));return min(d,bx(p,vec3(23.4,1.7,112.),vec3(.14,1.8,.14)));}
float map(vec3 p,out float id){float d=bleach(p);id=1.;float e=press(p);if(e<d){d=e;id=2.;}e=min(min(pole(p,vec3(31.,0,15.5)),pole(p,vec3(31.,0,82.))),pole(p,vec3(-46.,0,86.)));if(e<d){d=e;id=3.;}e=fence(p);if(e<d){d=e;id=4.;}e=board(p);if(e<d){d=e;id=5.;}return d;}
float map(vec3 p){float i;return map(p,i);}
vec3 nor(vec3 p,float e){vec2 k=vec2(1,-1);return normalize(k.xyy*map(p+k.xyy*e)+k.yyx*map(p+k.yyx*e)+k.yxy*map(p+k.yxy*e)+k.xxx*map(p+k.xxx*e));}
float march(vec3 o,vec3 d,out float id){float t=8.;for(int i=0;i<420;i++){float h=map(o+d*t,id);if(h<.0004*t)return t;t+=h*.85;if(t>150.)break;}id=0.;return 1e4;}
float shadow(vec3 o,vec3 d){float t=.12,s=1.;for(int i=0;i<60;i++){float h=map(o+d*t);s=min(s,16.*h/t);if(s<.01||t>40.)break;t+=clamp(h,.05,1.5);}return clamp(s,0.,1.);}
// ---- trees: crowns built from leaf clumps, in layers going back
vec4 trees(vec2 a,float dist,float gap,float seed,vec3 d){ // rgb, cover
  float X=a.x*dist,Y=a.y*dist+EYE,best=0.;vec3 col=vec3(0);float c0=floor(X/gap);
  for(int j=-2;j<=2;j++){float c=c0+float(j);float r1=h21(vec2(c,seed)),r2=h21(vec2(c,seed+9.)),r3=h21(vec2(c,seed+5.));if(r3<.10)continue;float x=(c+.5+(r1-.5)*.8)*gap,H=gap*mix(.75,1.55,r2),Wd=H*mix(.34,.60,r3);
    for(int k=0;k<9;k++){float fk=float(k),u=h21(vec2(c*13.+fk,seed+2.)),v=h21(vec2(c*7.+fk,seed+3.));vec2 ctr=vec2(x+(u-.5)*Wd*1.35*(1.-.45*v),H*(.42+.50*v));float R=Wd*mix(.30,.52,h21(vec2(c+fk*3.,seed+4.)))*(1.-.30*v);vec2 q=(vec2(X,Y)-ctr)/R;
      float leaf=fbm2(vec2(X,Y)*2.1+seed+fk,5),big=fbm2(vec2(X,Y)*.55+seed*3.+fk*2.,4),e=length(q)+(leaf-.5)*.75+(big-.5)*.6;float m=smoothstep(1.,.93,e);if(m<=0.)continue;float z=sqrt(max(0.,1.-min(1.,e*e)));vec3 n=normalize(vec3(q.x*cos(a.x)-z*sin(a.x),q.y+.15,-q.x*sin(a.x)-z*cos(a.x)));
      float edge=pow(clamp(e,0.,1.),4.),li=max(dot(n,SUN),0.),th=pow(max(dot(d,SUN),0.),3.);vec3 al=mix(vec3(.050,.070,.018),vec3(.135,.120,.030),h21(vec2(c,seed+1.))*.8+.4*(leaf-.4));vec3 k3=al*(sunC()*.36*(li*.9+edge*(.25+1.6*th)*(.4+leaf))+skyB(n,6.5)*1.0*(.30+.70*v)*(.55+.9*leaf));col=mix(col,k3,m);best=max(best,m);}
    float tr=smoothstep(.05,-.02,abs(X-x+.10*sin(Y*1.7+c))-.018*H)*step(Y,H*.5);if(tr>best){col=mix(col,vec3(.05,.035,.025)*skyB(-d,6.)*1.2,tr);best=max(best,tr);}}
  return vec4(col,best);}
vec3 far(vec2 a,vec3 d,out float cover){vec3 c=sky(d);cover=d.y>-.0015?1.:0.;float e=a.y;
  for(int i=2;i>=0;i--){float k=float(i),h=(.020+.017*k)*(.35+1.3*fbm2(vec2(a.x*(2.2+k)+k*17.+3.,k),6));float m=smoothstep(.0008,-.0008,e-h);c=mix(c,mix(vec3(.12,.12,.06)*skyB(vec3(0,1,0),6.)*1.1,air(d),clamp(.42+.15*k+.3*exp(-max(e,0.)/.02),0.,.96)),m*step(-.002,e));}
  float D[4]=float[4](230.,150.,105.,74.),G[4]=float[4](9.,10.5,9.5,9.);for(int i=0;i<4;i++){vec4 t=trees(a,D[i],G[i],float(i)*17.+3.,d);float base=smoothstep(-EYE/D[i]-.001,-EYE/D[i]+.001,e);t.a*=base;c=mix(c,mix(air(d),t.rgb,exp(-D[i]*.0042)),t.a);cover=max(cover,t.a);}
  return c;}
vec3 lit(vec3 p,vec3 d,float id){vec3 n=nor(p,.01);float nz=fbm3(p*3.,4);vec3 al=vec3(.42,.42,.44);float me=.6,ro=.42;if(id>1.5&&id<2.5){al=mix(vec3(.55,.50,.42),vec3(.40,.35,.29),smoothstep(.4,.7,fbm3(vec3(p.x,p.y*.4,p.z)*1.6,4)));me=0.;ro=.8;if(p.x<44.2&&p.y>6.2&&p.y<7.6)al=vec3(.03);}if(id>2.5)al*=.62;if(id>4.5){al=vec3(.030,.055,.15);me=0.;}
  float sh=max(dot(n,SUN),0.);if(sh>0.)sh*=shadow(p+n*.03,SUN);vec3 h=normalize(SUN-d);float nh=max(dot(n,h),0.),A=ro*ro,D=A*A/(PI*pow(nh*nh*(A*A-1.)+1.,2.)),F=pow(1.-max(dot(h,-d),0.),5.);vec3 f0=mix(vec3(.04),al,me);
  return al*(1.-me)*(sunC()*.42*sh+skyB(n,6.5)*(.6+.4*n.y)*1.5)+sunC()*.42*sh*(f0+(1.-f0)*F)*D*.25+(f0+(1.-f0)*pow(1.-max(dot(n,-d),0.),5.)*.5)*skyB(reflect(d,n),4.)*(.6+.6*nz);}
vec4 render(vec2 t,int pass,float rnd){vec3 o=vec3(0,EYE,0),d=normalize(vec3(sin(t.x),t.y,cos(t.x)));float id,cov;float k=march(o,d,id);vec3 c=far(t,d,cov);if(id>0.){vec3 p=o+d*k;if(p.y>0.){c=mix(air(d),lit(p,d,id),exp(-k*.0030));cov=1.;}}return vec4(c*cov,cov);}

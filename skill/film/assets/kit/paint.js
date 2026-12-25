/* Moving surfaces for g.paint and point formulas for g.dust. Each entry is GLSL.
   paint(p, q): p is pixels from the middle of the box, y down; q runs 0 to 1. Returns display colour and alpha.
   c[0..5] are the colours and k[0..7] the numbers given by the caller; USUAL has the numbers a caller leaves out. T is film time. A film adds its own with PAINTS.name = `...`. */
import { NET, SUNLIT } from "./glsl.js";
import { rnd } from "./math.js";
export const PAINTS = {
  /* Satin with long folds that run through it. c: shadow, body, light, gleam. k: size, speed, folds, gleam, turn */
  silk: `float cloth(vec2 u,float t){vec2 w=back(u*vec2(.6,1.05)-vec2(t*.45,t*.1),t*.5,.62*k[2]);return stir(w*vec2(.8,1.5),t*.3).x+.34*stir(w*vec2(1.7,2.6)+4.,-t*.35).x;}
vec4 paint(vec2 p,vec2 q){vec2 u=rot(k[4])*p/(430.*max(k[0],.05));float t=T*k[1],e=.004,h=cloth(u,t);vec2 d=vec2(cloth(u+vec2(e,0),t)-h,cloth(u+vec2(0,e),t)-h)/e;vec3 n=normalize(vec3(-d*.62,1.)),l=normalize(vec3(-.5,-.62,.6)),v=normalize(l+vec3(0,0,1));
 float f=dot(n,l),s=pow(max(dot(n,v),0.),14.),g=pow(max(dot(n,v),0.),90.),r=pow(1.-n.z,1.6);
 vec3 x=mix(toLin(c[0]),toLin(c[1]),smoothstep(-.25,.75,f));x=mix(x,toLin(c[2]),smoothstep(.45,1.05,f)*.55+s*.4);x+=toLin(c[3])*g*k[3]*.8+toLin(c[1])*r*.12;x*=.82+.3*smoothstep(-.8,.7,h);return vec4(toGam(x),1.);}`,
  /* Colours that drift through each other like oil paint, never grey between. c: up to 6. k: speed, softness, spread, swirl, light */
  mesh: `vec4 paint(vec2 p,vec2 q){float z=sqrt(hs.x*hs.y),t=T*k[0];vec2 a=hs/z,u=p/z,v=back(u*.8,t*.9,.5*k[3])/.8,h=vec2(0.);float w=0.,C=0.,l=0.,m=0.;
 for(int i=0;i<6;i++){float f=float(i);vec2 d=v-k[2]*a*vec2(.86*sin(t*(.8+.13*f)+f*2.4),.8*cos(t*(.62+.17*f)+f*1.7));float g=exp(-dot(d,d)*1.9/max(k[1]*k[1],.05))+1e-4;vec3 o=lab(c[i]);float r=length(o.yz);l+=o.x*g;C+=r*g;h+=o.yz*g/(r+.03);w+=g;m+=g*g;}
 l/=w;C*=(1.+.5*(1.-m/(w*w)))/w;vec3 n=stir(v*1.1+3.,t*.7);float r=k[4]*(.13*n.x+.1*dot(n.yz,vec2(-.5,-.8)));r*=r<0.?1.25-l:1.;l*=1.+r;h*=C*(1.-1.5*r*(r>0.?l:1.))/(length(h)+.06*w);return vec4(toGam(unlab(vec3(l,h))),1.);}`,
  /* Liquid metal that mirrors a studio. c: dark, body, light, tint. k: size, speed, bands, turn */
  chrome: `float pool(vec2 u,float t){vec2 w=u-vec2(0.,t*.15);w+=.85*vec2(stir(w*.62,t*.7).x,stir(w*.62+9.,-t*.8).x);w+=.16*vec2(stir(w*1.5,t).x,stir(w*1.5+4.,-t).x);return stir(w*.72,t*.5).x;}
vec4 paint(vec2 p,vec2 q){vec2 u=rot(k[3])*p/(430.*max(k[0],.05));float t=T*k[1],e=.004,h=pool(u,t);vec2 d=vec2(pool(u+vec2(e,0),t)-h,pool(u+vec2(0,e),t)-h)/e;vec3 n=normalize(vec3(-d*1.15,1.)),r=reflect(vec3(0,0,-1),n);
 float y=-r.y*.55+.2*r.x+.16*h,s=sin(y*6.2831853*k[2]+.6),f=pow(1.-n.z,1.5),w=fwidth(s)+.04;
 vec3 up=mix(toLin(c[2]),toLin(c[1]),smoothstep(.1,1.,s)),dn=mix(toLin(c[0]),toLin(c[1])*.6,smoothstep(-.2,-1.,s)),x=mix(dn,up,smoothstep(-w,w,s));x+=toLin(c[2])*pow(max(dot(n,normalize(vec3(-.42,-.62,.75))),0.),260.)*2.5;x=mix(x,toLin(c[3]),f*.4);return vec4(toGam(x),1.);}`,
  /* Thin veils of smoke that rise and fold, with a lamp in them. c: dark, smoke, light. k: size, speed, density, light x, light y, reach */
  smoke: `vec4 paint(vec2 p,vec2 q){vec2 u=p/(430.*max(k[0],.05)),o=p-vec2(k[3],k[4]);float t=T*k[1],a=0.,l=exp(-dot(o,o)/(k[5]*k[5]+1.));
 for(int j=0;j<4;j++){float f=float(j);vec2 v=u*(.62+.17*f)*vec2(1.,.72)+vec2(f*5.7,t*(.5+.16*f)+f*3.1);v=back(v,t*.7+f*2.,.22+.05*f);float h=stir(v,t*.5+f).x+.30*stir(v*2.2+f,-t*.6).x+.1*stir(v*4.9-f,t).x+.08;a+=(h>0.?exp(-h*3.4):exp(h*(17.-3.*f)))*(.55-.08*f);}
 a=max(a-.18,0.);vec3 lamp=toLin(c[2]),x=toLin(c[0])+lamp*l*l*.18;float d=1.-exp(-a*a*1.7*k[2]);return vec4(toGam(mix(x,toLin(c[1])*.55+lamp*l*(.35+1.2*a),d*(.35+.65*l))),1.);}`,
  /* A drop of ink that opens in water like a flower. Clear where there is no ink. c: ink, thin ink. k: seconds since the drop, x, y, reach, curl, sink */
  ink: `vec4 paint(vec2 p,vec2 q){float s=max(k[0],0.),e=k[3]*(1.-exp(-s*1.3))*(.72+.1*sqrt(s))+1.;vec2 u=p-vec2(k[1],k[2]);u.y-=k[5]*k[3]*(1.-exp(-s*.8));float a=0.,z=min(s*.4,1.);u/=e;
 for(int j=0;j<4;j++){float f=float(j);vec2 v=back(u*(1.25+.3*f)+f*5.7,s*.22+f,(.12+.3*z)*k[4])-f*5.7;v/=1.25+.3*f;vec3 n=stir(v*2.1+f*3.1,s*.18),m=stir(v*4.7-f*2.3,-s*.25),o=stir(v*10.3+f,s*.3);float d=1.-.2*f-length(v)-.30*abs(n.x)-.16*abs(m.x)-.07*abs(o.x);a+=smoothstep(0.,.05+.02*f,d)*(.16+.55*exp(-max(d,0.)*11.)+.3*exp(-max(d,0.)*2.5));}
 a=1.-exp(-a*(1.4+2.6*exp(-s*.9)));return vec4(toGam(mix(toLin(c[1]),toLin(c[0]),smoothstep(.3,.95,a))),a*smoothstep(0.,.03,s));}`,
  /* Flames that lick up from the lower edge. Black where nothing burns: lay it over a picture with add: 1. c: ember, flame, core. k: size, speed, height, sway, heat */
  fire: `vec4 paint(vec2 p,vec2 q){float z=330.*max(k[0],.05),t=T*k[1],y=(hs.y-p.y)/max(k[2],1.),a=0.;vec2 u=vec2(p.x,p.y-hs.y)/z;
 for(int j=0;j<4;j++){float f=float(j);vec2 v=u*vec2(1.25+.28*f,.5+.09*f)*(1.+.12*f)+vec2(f*7.3,t*(1.15+.22*f)),s=vec2(0.);float r=(.10+.34*min(y,1.2))*k[3];
  for(int i=0;i<4;i++){vec3 n=stir(v*1.1+s,t*.9+f*2.),m=stir(v*2.6-s,-t*1.7+f);v-=r*(vec2(n.z,-n.y)*vec2(.42,.3)+.4*vec2(m.z,-m.y)*vec2(.42,.3));}
  float h=stir(v*1.15,t*.8+f).x*.62+stir(v*2.5+f,-t*1.3).x*.26+stir(v*5.3-f,t*2.).x*.1,d=.62+h*1.15-y*(1.02+.1*f)+.15*exp(-y*5.);a+=smoothstep(0.,.14+.40*y,d)*(.09+.36*smoothstep(.1,1.35,d))*(1.-.12*f);}
 a*=k[4];vec3 x=mix(toLin(c[0]),toLin(c[1]),smoothstep(.12,.62,a));x=mix(x,toLin(c[2]),smoothstep(.62,1.35,a))*(a*a*1.5+3.*pow(max(a-.55,0.),2.));x+=toLin(c[0])*.05*k[4]*exp(-y*2.4);return vec4(toGam(x*smoothstep(1.5,.55,y)),1.);}`,
  /* Water that fills the box to a line, swings after a push and comes to rest. Clear above the line. c: deep, shallow, light. k: level, seconds since the push, push, lean, light, bubbles */
  water: `float swing(float x,float s,float o){float y=0.;for(int i=1;i<7;i++){float n=float(i),w=sqrt(n*9400./hs.x)*(1.+.02*n);y+=sin(w*s+o*n)*exp(-s*(.55+.28*n))*cos(n*3.14159*(x/hs.x*.5+.5))/pow(n,1.25);}return y;}
float top(float x,float s,float o){float r=x/90.+o*3.;return -k[2]*swing(x,s,o)+tan(clamp(k[3],-1.2,1.2))*x+(1.2+.05*k[2]*exp(-s*.5))*(sin(r+T*1.9)+.6*sin(r*1.9-T*2.7+1.)+.35*sin(r*3.7+T*4.1));}
vec4 paint(vec2 p,vec2 q){float s=max(k[1],0.),lv=hs.y-2.*hs.y*k[0],y0=lv+top(p.x,s,0.),yb=lv-hs.y*.035-6.+top(p.x*.94+20.,s+.05,.16)*.8,d=p.y-y0,dp=clamp(d/(2.*hs.y*max(k[0],.05)),0.,1.),w=fwidth(p.y)*.75;
 float ed=min(hs.x-abs(p.x),hs.y-p.y),wall=exp(-max(ed,0.)/14.);vec2 u=vec2(p.x+d*.35,p.y)/170.;float sh=stir(vec2(u.x*.9+T*.12,d/1500.),T*.5).x+.6*stir(vec2(u.x*2.1-T*.1,d/900.),-T*.7).x;
 vec3 deep=toLin(c[0]),sha=toLin(c[1]),li=toLin(c[2]),x=mix(sha,deep,pow(dp,.62));x+=li*k[4]*(max(sh,0.)*.34*exp(-dp*2.6)+.30*exp(-max(d,0.)/26.));
 float b=0.;for(int i=0;i<14;i++){float f=float(i),h=h11(f+3.1),v=.12+.2*h11(f+9.7),a=fract(h+T*v),r=2.+5.*h11(f+5.3);vec2 o=vec2((h11(f+1.7)*2.-1.)*hs.x*.9+9.*sin(T*3.+f*4.),mix(hs.y+20.,lv,a));float e=length(p-o);b+=(1.-smoothstep(r-1.,r+.6,e))*(.22+.9*smoothstep(r*.45,r,e))*smoothstep(0.,.1,a)*step(o.y,hs.y);}x+=li*b*k[5]*.5;
 x*=1.-.35*wall;float back=smoothstep(-w,w,p.y-yb)*(1.-smoothstep(-w,w,d)),m=smoothstep(-w,w,d);vec3 tp=mix(sha*1.25+li*.10,li*.55+sha*.6,smoothstep(yb,y0,p.y));x=mix(tp,x,m);x+=li*k[4]*(bell(d-1.5,2.4)*1.3+.35*bell(p.y-yb-1.,1.6));return vec4(toGam(x),max(m,back)*.999);}`,
  /* Sun through moving water on the floor of a pool. c: deep, shallow, light. k: size, speed, strength, colour split */
  caustic:
    NET
    + `vec4 paint(vec2 p,vec2 q){vec2 u=p/(250.*max(k[0],.05));float t=T*k[1],m=.75+.45*stir(u*.23,t*.2).x;vec3 r=net(u,t,k[3])*m,b=mix(toLin(c[1]),toLin(c[0]),smoothstep(0.,1.,q.y+.14*stir(u*.2+3.,t*.15).x));return vec4(toGam(b*(.6+.7*r)+toLin(c[2])*r*r*k[2]*.9),1.);}`,
  /* Northern lights: curtains that hang over the viewer and ripple. c: night, lower, upper, far. k: size, speed, strength, horizon */
  aurora: `vec4 paint(vec2 p,vec2 q){float t=T*k[1],m=hs.y;vec3 r=normalize(vec3(p.x/m,2.*(k[3]-q.y)+.06,1.35)),s=vec3(0.),x=mix(toLin(c[0]),toLin(c[0])*2.2+toLin(c[3])*.05,smoothstep(.35,-.05,r.y));
 if(r.y>.01){vec2 d=r.xz/r.y*.62/max(k[0],.05),W[4];float F[4];for(int j=0;j<4;j++){float f=float(j)/3.;vec2 v=d*(1.+.95*f*f+.25*f)+vec2(0.,t*.03);vec3 a=stir(v*.55+vec2(0.,t*.03),t*.13),b=stir(v*1.5+4.,-t*.22);W[j]=(.275*a.yz+.13*b.yz)*smoothstep(.05,.62,r.y);F[j]=.2+.8*smoothstep(-.35,.5,stir(v*.4-3.,t*.05).x);}
  vec2 was=vec2(0.);for(int i=0;i<15;i++){float f=float(i)/14.,z=f*2.999,n=fract(z);int j=int(z);vec2 v=d*(1.+.95*f*f+.25*f)+vec2(0.,t*.03),w=v+mix(W[j],W[j+1],n);if(i==0)was=w-d*.02;vec3 a=stir(w*vec2(.9,.55),t*.1);float e=dot(a.yz*vec2(.9,.55),w-was)*.7,g=.075;was=w;
   float l=g/sqrt(g*g+e*e)*exp(-a.x*a.x/(g*g+e*e));l*=max(.5+1.1*stir(vec2(w.x*5.,w.y*1.2),t*.8).x,0.)*mix(F[j],F[j+1],n);s+=mix(toLin(c[1]),toLin(c[2]),smoothstep(.08,.75,f))*l*exp(-f*2.2)*smoothstep(0.,.08,f+.03);}
  s*=1.1*k[2]*smoothstep(.13,.50,r.y);}
 return vec4(toGam(x+s),1.);}`,
  /* A storm cloud lit from inside. c: dark, cloud, lightning. k: strikes at three times in seconds (0 for none), size, wind, bolt (0 keeps it in the cloud), ground */
  storm: `float flash(float s){return s<0.?0.:exp(-s*14.)+.62*step(.13,s)*exp(-(s-.13)*6.);}
float jag(float y,float n){float s=0.,a=1.;for(int i=0;i<5;i++){float i0=floor(y),f=y-i0;s+=a*(mix(h21(vec2(i0,n)),h21(vec2(i0+1.,n)),f)-.5);y=y*2.13+3.7;a*=.52;}return s;}
float puff(vec2 u,float t){vec3 n=stir(u*.5+3.,t*.5);vec2 v=u*vec2(1.,1.35)+.10*vec2(n.z,-n.y);float h=.42*n.x+.12,m=.60;for(int i=0;i<6;i++){float a=stir(v,t*(.8+.5*float(i))).x;h+=m*(sqrt(a*a+.004)-.25);v=mat2(1.72,1.18,-1.18,1.72)*v+vec2(4.1,2.7);m*=.5;}return h;}
vec4 paint(vec2 p,vec2 q){float z=520.*max(k[3],.05),t=T*k[4]*.12,E=.02;vec2 u=p/z;u.x-=t*.5;float h=puff(u,t),hy=puff(u-vec2(.35*E,E),t);
 float g=q.y+.07*stir(vec2(u.x*1.4,t),1.).x+.05*h,cl=smoothstep(.84,.50,g),up=clamp(.42+(h-hy)/E*.20,0.,1.),d=clamp(h*.8+.45,0.,1.);vec3 dk=toLin(c[0]),cc=toLin(c[1]),li=toLin(c[2]),x=mix(dk,mix(dk,cc,(.25+.75*up)*(.35+.65*d)*smoothstep(1.1,.0,q.y)*1.5),cl);x+=cc*.12*exp(-abs(g-.84)*8.);
 for(int i=0;i<3;i++){float s=T-k[i];if(k[i]<=0.||s<0.||s>1.4)continue;float n=k[i]*7.13+float(i)*3.7,f=flash(s);vec2 o=vec2((h11(n)-.5)*1.3*hs.x,hs.y*(-.42+.3*h11(n+1.)));float r=length((p-o)*vec2(.8,1.25))/z;
  x+=li*f*cl*(exp(-r*r*2.4)*(.12+1.5*pow(1.-d,1.4))+exp(-r*1.7)*up*d*.5);
  float y=(p.y-o.y)/(hs.y*(2.*k[6]-1.)-o.y);if(k[5]>0.&&y>0.&&y<1.){float b=0.,px=o.x+190.*(jag(y*5.,n)-jag(0.,n))+y*140.*(h11(n+2.)-.5),dx=abs(p.x-px),W=2.6;b+=exp(-dx*dx/(W*W))*6.+7./(dx+9.)+.35*exp(-dx/90.);
   for(int j=0;j<4;j++){float a=.12+.17*float(j)+.08*h11(n+float(j)),y1=(y-a)/(.22+.2*h11(n+5.+float(j)));if(y1<0.||y1>1.)continue;float bx=o.x+190.*(jag(a*5.,n)-jag(0.,n))+a*140.*(h11(n+2.)-.5)+(h11(n+9.+float(j))>.5?1.:-1.)*y1*170.+90.*(jag(y*7.,n+20.+float(j))-jag(a*7.,n+20.+float(j))),z1=abs(p.x-bx);b+=(1.-y1)*(exp(-z1*z1/3.)*2.6+2.2/(z1+7.));}
   x+=li*b*f*k[5]*smoothstep(0.,.25,y+(1.-cl)*.2)*smoothstep(1.,.985,y);}
  x+=li*f*.05*(1.-cl);}
 return vec4(toGam(x),1.);}`,
  /* Evening sky with long clouds lit from below. c: top, middle, horizon, sun. k: horizon, clouds, sun x, wind, stars */
  sky: `vec4 paint(vec2 p,vec2 q){float y=q.y/max(k[0],.01),t=T*k[3]*.02;vec3 A=lab(c[0]),B=lab(c[1]),C=lab(c[2]),m=mix(mix(A,B,smoothstep(0.,.75,y)),C,smoothstep(.25,1.1,y));float r=mix(mix(length(A.yz),length(B.yz),smoothstep(0.,.75,y)),length(C.yz),smoothstep(.25,1.1,y));m.yz*=mix(1.,(r+.02)/(length(m.yz)+.02),.35);vec3 x=unlab(m),sun=toLin(c[3]);
 vec2 g=(q-vec2(k[2],k[0]))*vec2(hs.x/hs.y,1.);float gl=exp(-length(g*vec2(.8,1.6))*3.4),ha=exp(-dot(g,g)*9.),D=smoothstep(.08,.6,luma(x));x+=sun*(gl*.5+ha*.35)*(1.-.5*D);
 float d=max(k[0]-q.y,0.)+.05;vec2 v=vec2((q.x-k[2])*hs.x/hs.y/d*.55,.62/d);v.x+=t*4.;vec3 n=stir(v*vec2(.5,1.1)+3.,t*3.);vec2 w=v+.5*vec2(n.z*.8,-n.y*.35);float s=0.,a=.6;vec2 o=w*vec2(.42,1.5);for(int i=0;i<6;i++){s+=a*stir(o,t*(3.+2.*float(i))).x;o=o*vec2(2.1,1.9)+vec2(5.3,1.7);a*=.53;}
 float cl=clamp(smoothstep(.02,.75,s+.35*k[1]-.12)*k[1]*smoothstep(.02,.12,d-.04),0.,1.),un=stir(w*vec2(.42,1.5)+vec2(0.,.22),t*3.).x-stir(w*vec2(.42,1.5),t*3.).x,b=clamp(.5+un*1.6+gl*.6-.25*cl,0.,1.);
 vec3 sh=x*mix(.5,.9,D)+toLin(c[2])*.05,lit=mix(toLin(c[2]),sun,.35+.5*gl)*mix(.42+1.1*gl,1.05,D);x=mix(x,mix(sh,lit,b),cl*mix(.35,.9,D))+(1.-D)*lit*b*cl*.45;
 float st=0.;for(int i=0;i<2;i++){float z=i==0?38.:61.;vec2 b=p/z,j=floor(b),h=h22(j+float(i)*17.);vec2 f=(fract(b)-.15-.7*h)*z;float e=h21(j+float(i)*31.+4.);st+=step(.8,e)*exp(-dot(f,f)/(.7+1.3*pow(h21(j+8.),6.)))*(.3+.7*h21(j+2.))*(.75+.25*sin(T*(1.+3.*h.x)+h.y*40.));}
 x+=st*k[4]*2.*smoothstep(.55,.0,y)*(1.-cl);return vec4(toGam(x),1.);}`,
  /* A clear night with a band of far stars. A trail draws every star out into an arc round the pole, as a long exposure does. c: top, low, star, band. k: density, twinkle, turn in rounds a second, trail in rounds, pole x, pole y, band, shooting star at (seconds, 0 for none) */
  night: `vec4 paint(vec2 p,vec2 q){vec3 x=mix(toLin(c[0]),toLin(c[1]),smoothstep(-.1,1.1,q.y)),st=toLin(c[2]);vec2 o=p-vec2(k[4],k[5]);float R=length(o),A=atan(o.y,o.x)/6.2831853,tr=max(k[3],0.);
 vec2 u=rot(-T*k[2]*6.2831853)*o/900.;vec2 bd=rot(.62)*(u+vec2(.15,-.22));vec3 n=stir(bd*1.3+3.,1.);float f=0.,a=.55;vec2 v=bd*vec2(1.6,2.6)+.18*n.yz;for(int i=0;i<5;i++){f+=a*stir(v,2.+float(i)).x;v=mat2(1.7,1.1,-1.1,1.7)*v+2.3;a*=.56;}
 float by=bd.y+.09*n.x,w=exp(-by*by*13.),core=exp(-by*by*40.-pow(bd.x-.1,2.)*1.5),rift=1.-.62*smoothstep(-.05,.38,f+.42*exp(-pow((by+.03)/.07,2.))-.22),band=w*rift*(.85+.3*n.x);x+=(toLin(c[3])*band*.13+st*vec3(1.1,.9,.74)*core*rift*.10)*k[6];
 vec3 S=vec3(0.);for(int l=0;l<3;l++){float g=l==0?5.:l==1?9.:26.,N=l==0?26.:l==1?16.:9.,i0=floor(R/g);for(int j=-1;j<2;j++){float b=i0+float(j);if(b<0.)continue;float cell=min(max(floor(6.2831853*(b+.5)/N),1.),900.),cs=(A-T*k[2])*cell;for(int m=0;m<2;m++){if(m==1&&tr<1e-5)continue;float id=floor(cs)-float(m),w0=mod(id,cell);vec2 h=h22(vec2(b,w0)+float(l)*71.),h2=h22(vec2(w0,b)+float(l)*33.+9.);if(h2.x>k[0]*(l==2?.42:tr>1e-5?.4:.75))continue;
   float mg=l==2?.5+1.8*pow(h2.y,3.):.12+.5*h2.y*h2.y,dA=cs/cell-(id+.12+.76*h.x)/cell;dA-=clamp(dA,0.,min(tr,1.1/cell));vec2 e=vec2(dA*6.2831853*R,R-(b+.2+.6*h.y)*g);float z=l==2?1.1+.7*h2.y:.75,d2=dot(e,e)/(z*z),tw=1.-k[1]*(.5+.5*sin(T*(2.+5.*h.x)+h.y*50.))*step(tr,1e-5);S+=mg*(exp(-d2)+(l==2?.035/(1.+d2*.12):0.))*tw*mix(st*vec3(1.15,.9,.72),st*vec3(.75,.9,1.2),h.x);}}}
 x+=S*(.75+.8*w*rift*k[6]);
 float sh=T-k[7];if(k[7]>0.&&sh>0.&&sh<1.1){vec2 a0=vec2(-.42*hs.x,-.62*hs.y),d0=normalize(vec2(1.,.42));float hd=1500.*(1.-exp(-sh*2.2)),tl=max(hd-620.*exp(-sh*1.1),hd*.12);vec2 e=p-a0;float al=dot(e,d0),ac=abs(e.x*d0.y-e.y*d0.x),pr=clamp((al-tl)/max(hd-tl,1.),0.,1.),wd=.5+1.6*pr;x+=st*(exp(-ac*ac/(wd*wd))*3.+.10*exp(-ac/9.))*pr*pr*step(tl,al)*(1.-smoothstep(hd-2.,hd+2.,al))*smoothstep(1.1,.35,sh)+st*exp(-dot(e-d0*hd,e-d0*hd)/18.)*3.*smoothstep(.9,.3,sh);}
 return vec4(toGam(x),1.);}`,
  /* A film of oil on water: bands of colour that follow its thickness. c: ground, light. k: size, speed, bands, strength, gloss */
  oil: `float film(vec2 u,float t){vec2 w=back(u*.6+vec2(0.,t*.15),t*.4,.34);return stir(w*.85,t*.3).x+.30*stir(w*2.+3.,-t*.4).x+.08*stir(w*4.3,t*.5).x;}
vec4 paint(vec2 p,vec2 q){vec2 u=p/(430.*max(k[0],.05));float t=T*k[1],e=.01,h=film(u,t);vec2 d=vec2(film(u+vec2(e,0),t)-h,film(u+vec2(0,e),t)-h)/e;vec3 n=normalize(vec3(-d*.22,1.));float z=(1.5+.95*h)*k[2]*max(n.z,.2);
 vec3 a=.5-.5*cos(6.2831853*z*vec3(1.,1.21,1.43)),b=mix(a,a*a*(3.-2.*a),.4);float fr=pow(1.-n.z,.8);vec3 l=toLin(c[1]),g=toLin(c[0]);float s=pow(max(dot(n,normalize(vec3(-.35,-.55,.8))),0.),60.),sky=.35+.65*smoothstep(-.8,.7,dot(n.xy,vec2(-.5,-.85))*3.+h*.3);
 return vec4(toGam(g*(1.-.5*luma(b))+l*b*k[3]*(.6*sky+.5*fr)+l*s*k[4]*.8),1.);}`,
  /* Cracked holographic foil: every shard sends its own rainbow, and the colours run when it is tilted. c: base, light. k: tilt x, tilt y (-1 to 1), size, rainbow, sparkle */
  foil: `vec3 bow(float x){vec3 a=cos(6.2831853*(x+vec3(0.,.33,.67)))*.5+.5;return a*a*(3.-2.*a);}
vec4 paint(vec2 p,vec2 q){float z=150.*max(k[2],.05);vec2 u=p/z,tl=vec2(k[0],k[1]),b=rot(.5)*u;b.x+=.35*b.y;vec3 x=toLin(c[0]),li=toLin(c[1]),s=vec3(0.);float glint=0.,edge=0.;
 for(int i=0;i<2;i++){float f=float(i);vec4 v=voronoi((i==0?b*.75:rot(1.1)*b*1.35)+f*7.);vec2 h=h22(v.zw+f*31.),dir=normalize(h-.5+1e-3),n=(h22(v.zw+f*31.+5.)-.5)*1.5;float ph=dot(u,dir)*.42+dot(tl,dir)*2.2+h.x*3.+dot(tl,vec2(.7,1.1));vec2 m=n+tl*1.6+(p/hs)*.5;float g=exp(-dot(m,m)*2.2);
  s+=bow(ph)*(.16+1.1*g)*(i==0?.75:.45);glint+=pow(g,5.)*(i==0?.8:.4);edge+=exp(-v.y*26.)*(.15+g)*.5;}
 float ln=dot(p/hs,vec2(.55,.75))-dot(tl,vec2(.8,.9))*1.1;vec3 r=bow(ln*.9+.1*stir(u*.3,1.).x)*exp(-ln*ln*2.);
 vec2 c0=p/9.,j=floor(c0),h=h22(j);float sp=0.;vec2 m=(h22(j+7.)-.5)*2.4+tl*2.6+(p/hs)*.7;sp=exp(-dot(m,m)*60.)*exp(-dot(fract(c0)-.2-.6*h,fract(c0)-.2-.6*h)*30.);
 x=x*(.55+.5*glint+.25*exp(-ln*ln*3.))+li*(s*k[3]*.42+r*k[3]*.22+edge*.25+glint*.30)+li*sp*k[4]*5.;return vec4(toGam(x),1.);}`,
  /* Sun through a window on a wall, with leaves that sway in front of it and dust in the air. c: wall, light. k: x, y, height, slant, panes across, panes down, leaves, dust */
  window:
    SUNLIT
    + `vec4 paint(vec2 p,vec2 q){vec2 a=sunlit(p-vec2(k[0],k[1]),max(k[2],1.),k[3],max(vec2(k[4],k[5]),1.),k[6],T);float lit=a.x,gl=exp(-max(a.y,0.)/(k[2]*.42+1.)),in_=smoothstep(12.,-12.,a.y);vec3 w=toLin(c[0]),l=toLin(c[1]);
 float pl=.5*stir(p/7.,1.).x+.5*stir(p/17.,2.).x;vec3 x=w*(.30+.10*(1.-q.y)+.22*gl*l)*(1.+.035*pl)+(w*.8+.2*sqrt(luma(w)))*l*lit*1.25*(1.+.05*pl);
 float du=0.;for(int i=0;i<3;i++){float n=float(i),sz=110.+70.*n;vec2 u=(p+vec2(14.*T*(.4+n*.3)+20.*sin(T*.3+n),-9.*T*(1.+n*.5)+16.*sin(T*.5+n*2.)))/sz,j=floor(u),h=h22(j+n*13.),e=(fract(u)-.2-.6*h)*sz;float r=(1.2+2.6*h21(j+n))*(1.+n*.9);du+=step(.45,h21(j+n*5.+2.))*(1.-smoothstep(r*.4,r*1.5,length(e)))*(.55+.45*sin(T*(1.+h.x)+h.y*30.))/(1.+n*1.2);}
 x+=l*du*k[7]*.5*(.12+.88*in_)*(.4+.6*gl);return vec4(toGam(x),1.);}`,
  /* Stars that rush past at the speed of light. c: dark, near, far. k: x, y, speed, density, length, twist */
  warp: `vec4 paint(vec2 p,vec2 q){vec2 u=p-vec2(k[0],k[1]);float R=length(u)+.5,a=atan(u.y,u.x)/6.2831853+k[5]*log(R)*.08;vec3 x=toLin(c[0])+toLin(c[2])*(.05*exp(-R/320.)+.10*exp(-R/60.));
 for(int i=0;i<5;i++){float f=float(i),n=floor(k[3]*(.55+.45*f)),A=a*n+f*.37,b=mod(floor(A),n),h=h11(b+f*91.7),h2=h11(b*1.7+f*37.1+5.);if(h2>.72)continue;float z=fract(h*13.7-T*k[2]*(.28+.12*h2)),r0=(60.+520.*h*h)/(z*1.4+.03),r1=(60.+520.*h*h)/((z+k[4]*.42)*1.4+.03),al=clamp((R-r1)/max(r0-r1,1.),0.,1.),w=max(.7,.35+1.5*(1.-z)*(1.-z)),e=(abs(fract(A)-.5))/n*6.2831853*R;
  float m=smoothstep(w+.8,w-.6,e)*step(r1,R)*(1.-smoothstep(r0-1.5*w,r0+1.,R));x+=mix(toLin(c[2]),toLin(c[1]),al*al)*m*al*al*(.25+1.6*(1.-z)*(1.-z))*smoothstep(1.,.86,z)*(.4+.9*h);}
 return vec4(toGam(x),1.);}`,
  /* A ride through a tunnel with strips and rings of light. c: dark, strips, rings, far end. k: speed, bend, turn, strips, rings, squareness */
  tunnel: `vec4 paint(vec2 p,vec2 q){float t=T*k[0]*2.2,m=min(hs.x,hs.y),z=2.;vec2 u=p/m;mat2 M=rot(k[2]*T);vec2 e;float r;for(int i=0;i<7;i++){float s0=min(z,14.);vec2 o=k[1]*.055*s0*vec2(sin(s0*.16+T*.5)-sin(T*.5),.6*(cos(s0*.13+T*.4)-cos(T*.4)));e=M*(u-o/(1.+.03*s0*s0));vec2 b=abs(e);float s=2.+6.*k[5];r=pow(pow(b.x*.72+1e-4,s)+pow(b.y+1e-4,s),1./s);z=clamp(1.1/max(r,.012),.3,90.);}
 float a=atan(e.y,e.x)/6.2831853,Z=z+t,fg=exp(-z*.085)*smoothstep(34.,12.,z),n=max(k[3],1.),w=fwidth(Z)+1e-4;if(w>8.)w=8.;vec3 x=toLin(c[0])*(.35+.9*fg);float A=a*n,b=abs(fract(A)-.5),id=mod(floor(A),n),aw=n*z/(6.2831853*m)*1.6;
 float dz=Z*.32+h11(id+3.)*7.,sg=floor(dz),on=step(.38,h21(vec2(sg,id))),fz=abs(fract(dz)-.5),lz=smoothstep(.40+w*.32,.40-w*.32,fz)*on,co=smoothstep(.055+aw,.055-aw*.5,b),gl=exp(-b*9.);
 x+=toLin(c[1])*lz*(co*2.6+gl*.34)*fg*(.6+.6*h21(vec2(sg,id+9.)));
 float rz=Z*.22,rf=abs(fract(rz)-.5),rw=w*.22,ri=smoothstep(.022+rw,.022-min(rw,.021),rf)*min(1.,.03/(rw+.03)*1.6);x+=toLin(c[2])*k[4]*(ri*1.9+exp(-rf*13.)*.30)*fg*(.55+.45*step(.4,h11(floor(rz+.5))));
 float pn=smoothstep(.0,.05+w,abs(fract(Z*.5)-.5)*2.-.02)*.5+.5;x*=mix(1.,pn,.4);x+=toLin(c[3])*(exp(-r*r*420.)*2.4+exp(-r*15.)*.9+exp(-r*5.)*.18);return vec4(toGam(x),1.);}`,
  /* Laser beams that sweep through haze. c: dark, beam, second beam. k: x, y, beams, spread, swing, speed, width, haze */
  lasers: `vec4 paint(vec2 p,vec2 q){vec2 o=vec2(k[0],k[1]);float t=T*k[5];vec3 x=toLin(c[0]);vec3 n=stir(p/420.+vec2(t*.10,-t*.05),t*.3),n2=stir(p/170.+vec2(-t*.16,t*.03)+n.yz*.3,-t*.5);float hz=max(.62+.6*n.x+.42*n2.x+.2*stir(p/70.+n2.yz*.4+vec2(t*.3,0.),t).x,.06),aim=atan(-o.x,-o.y+.01),N=clamp(k[2],1.,16.);vec2 v=p-o;float D=length(v);
 for(int i=0;i<16;i++){float f=float(i);if(f>=N)break;float s=N>1.?f/(N-1.)-.5:0.,a=aim+k[3]*s*(1.+.35*sin(t*.7))+k[4]*sin(t*1.1+s*2.2)+k[4]*.35*sin(t*2.3+f*.9);vec2 d=vec2(sin(a),cos(a));float al=dot(v,d),ac=abs(v.x*d.y-v.y*d.x);if(al<=0.)continue;vec3 l=toLin(mod(f,2.)<.5?c[1]:c[2]);float w=k[6]+al*.0006,fa=exp(-al/2600.);x+=l*fa*(exp(-ac*ac/(w*w))*(1.6+1.4*hz)+k[7]*hz*(.34*exp(-ac/(9.+al*.004))+.13*exp(-ac/(70.+al*.05)))+.9*exp(-ac*ac/(w*w*.12)));}
 x+=toLin(c[1])*(exp(-D/26.)*1.8+exp(-D/180.)*.12*k[7]);return vec4(toGam(x),1.);}`,
  /* A low sun behind drifting cloud, its rays coming through the gaps. c: sky, cloud, sun. k: x, y, size, speed, cover, rays, disc */
  sun: `float veil(vec2 u,float t){vec3 n=stir(u*vec2(.8,1.5)+vec2(t*.5,0.),t*.6);return n.x*.75+.42*stir(u*vec2(2.1,3.6)+vec2(t*.8,3.)+.25*n.yz,-t).x;}
vec4 paint(vec2 p,vec2 q){float z=520.*max(k[2],.05),t=T*k[3]*.12;vec2 s=vec2(k[0],k[1]),d=s-p;float D=length(d)/z,c0=.45-.9*k[4],h=veil(p/z,t)+.18*stir(p/z*vec2(6.,9.)+t,t*4.).x+.08*stir(p/z*vec2(13.,19.),t*5.).x,m=smoothstep(c0-.22,c0+.55,h);
 float a=0.,w=0.;for(int i=0;i<16;i++){float f=(float(i)+.5)/16.,g=exp(-f*1.5);a+=(1.-smoothstep(c0-.10,c0+.16,veil((p+d*(.06+.9*f))/z,t)))*g;w+=g;}a/=w;
 vec3 sky=toLin(c[0]),cl=toLin(c[1]),su=toLin(c[2]);float hal=exp(-D*2.1),core=exp(-D*D*26.),dk=1.-smoothstep(k[6]-1.5,k[6]+1.5,length(d));vec3 x=sky*(.75+.5*hal)+su*(hal*.42+core*.6);
 float ed=m*(1.-m)*4.;vec3 cc=cl*(.35+.65*smoothstep(1.4,-.2,h))+su*(ed*(.18+1.5*hal*hal)+.32*exp(-D*3.4)*(1.-m*.6));x+=su*dk*4.*k[6]/(k[6]+.01);x=mix(x,cc,m*.93);
 vec2 e=d/(length(d)+1.);float ry=smoothstep(-.35,.45,stir(e*2.7+vec2(t*.6,3.),t*3.).x+.55*stir(e*6.3+5.,-t*4.).x+.25*stir(e*13.,t*5.).x);ry=mix(1.,ry,smoothstep(.04,.35,D)*.85);x=x*(1.-.25*k[5]*exp(-D*.6)*(1.-.6*ry))+su*k[5]*pow(a,1.7)*ry*exp(-D*.75)*1.35;return vec4(toGam(max(x,0.)),1.);}`,
  /* A city at night whose windows light up one after another. c: sky, wall, warm light, cool light. k: share lit, window, drift (px), warm share, height, haze */
  city: `vec4 paint(vec2 p,vec2 q){vec3 sky=toLin(c[0]),wl=toLin(c[1]),x=mix(sky*.5,sky*1.5+toLin(c[2])*.05*k[5],pow(clamp(q.y,0.,1.),1.6));float lit=clamp(k[0],0.,1.);
 for(int l=0;l<4;l++){float f=float(l),s=mix(.34,1.15,f/3.),z=max(k[1],4.)*s,W=z*9.,u=(p.x+k[2]*s)/W+f*13.7,b=floor(u);float h=h11(b+f*51.),up=hs.y*(1.-2.*k[4]*(1.06-.21*f)*(.55+.45*h)*(h>.86?1.12:1.));up=floor(up/z)*z;float gx=fract(u)*W,inset=z*floor(h11(b+f*9.)*2.)*.5+z*.25,lx=gx-inset,wd=W-inset*2.+z*.25;if(p.y<up||lx<0.||lx>wd-z*.25)continue;
  float hzf=(1.-f/3.)*k[5];float yy=(p.y-up)/z*1.0,ry=yy/1.35;vec2 g=vec2(lx/z,ry),id=floor(g),w=fract(g);vec3 e=vec3(id,b+f*97.);float n=floor(wd/z-.25);if(id.x>=n||id.y<.5){x=mix(wl*(.32+.5*h),sky*1.4,hzf*.75);continue;}
  float r=h31(e),r2=h31(e+7.3),r3=h31(e+19.1),row=h21(vec2(id.y,b+f)),th=clamp(r*.82+row*.18,0.,1.),on=smoothstep(th,th+.012,lit*1.02)*step(.0001,lit);
  vec2 aa=fwidth(g)*.9+1e-4,wa=smoothstep(vec2(.16),vec2(.16)+aa,w)*smoothstep(vec2(.16),vec2(.16)+aa,1.-w);float pane=wa.x*wa.y,mul=1.-.75*(1.-smoothstep(.02,.02+aa.x,abs(w.x-.5)))*step(8.,z);
  float bl=step(w.y,.16+.68*r3*step(.55,r2)),cur=mix(1.,.35,bl),grad=.65+.6*(1.-w.y);vec3 li=(r2<k[3]?toLin(c[2]):toLin(c[3]))*(.35+1.5*r3*r3+.35*r);vec3 wall=wl*(.42+.5*h)*(.8+.4*q.y);
  vec3 y=mix(wall,wall*.35+sky*.35,pane*mul)+li*on*pane*mul*cur*grad*1.25+li*on*.05;x=mix(y,sky*1.4+toLin(c[2])*.02,hzf*.75);}
 return vec4(toGam(x),1.);}`,
  /* A lamp from above: a cone of lit haze, its pool on the floor, and dust. c: dark, light. k: x, y (the pool), radius, haze, dust, lamp x, lamp height */
  spot: `vec4 paint(vec2 p,vec2 q){vec2 o=vec2(k[0],k[1]);float r=max(k[2],1.),H=max(k[6],50.);vec3 l=toLin(c[1]),dk=toLin(c[0]);vec2 e=(p-o)/vec2(r,r*.30);float d=length(e),pool=smoothstep(1.12,.45,d)*(.62+.38*exp(-d*d*1.6)),v=clamp((o.y-p.y)/H,-.4,1.2),cx=mix(o.x,o.x+k[5],v),R=mix(r,r*.07,clamp(v,0.,1.)),s=(p.x-cx)/R,ch=sqrt(max(1.-s*s,0.)),fr=o.y+r*.30*ch;
 ch=smoothstep(0.,1.,ch);float in_=smoothstep(fr+3.,fr-r*.22,p.y)*step(v,1.),up=clamp(v,0.,1.);vec3 n=stir(vec2(p.x-cx,p.y*.6)/240.+vec2(T*.10,T*.13),T*.35),n2=stir(p/95.+n.yz*.35+vec2(-T*.13,T*.2),-T*.5);float hz=.85+.30*n.x+.20*n2.x;
 float beam=ch*in_*(.25+.75*up)*min(r/R,5.)*.34*hz;vec3 x=dk*(1.+.25*(1.-q.y))+l*pool*(.85+.05*n2.x)*step(-1e3,p.y)+l*beam*k[3]+l*k[3]*.05*exp(-abs(s)*1.4)*exp(-max(p.y-o.y,0.)/(r*.12))+dk*exp(-d*.8)*.8;
 float m=0.;for(int i=0;i<3;i++){float f=float(i),z=92.+64.*f;vec2 u=(p+vec2(18.*T*(f-1.)+22.*sin(T*.4+f),-T*(7.+6.*f)+14.*sin(T*.6+f*2.)))/z+f*9.,j=floor(u),h=h22(j+f*7.);vec2 g=(fract(u)-.2-.6*h)*z;float w=(1.+2.4*h21(j+3.))*(1.+f*.8);m+=(1.-smoothstep(w*.3,w*1.4,length(g)))*(.5+.5*sin(T*(1.+h.x)+h.y*40.))*step(.4,h21(j+1.))/(1.+f);}
 x+=l*m*k[4]*1.5*ch*in_*min(r/R,3.)*.5;return vec4(toGam(x),1.);}`,
  /* Lights far out of focus, sliding at their own depths. c: dark, then lights. k: size, count, slide in px a second, brightness, twinkle */
  bokeh: `vec4 paint(vec2 p,vec2 q){vec3 x=toLin(c[0])*(.8+.5*q.y);for(int i=0;i<48;i++){if(float(i)>=k[1])break;float f=float(i),dp=fract(f*.61803+.13);vec2 h=fract(f*vec2(.75488,.56984)+.2+.12*h22(vec2(f,3.7))),A=hs+k[0]*2.;vec2 o=vec2((fract(h.x+T*k[2]*(.25+dp)/(2.*A.x))*2.-1.)*A.x,(h.y*2.-1.)*hs.y*.92);o.y+=10.*sin(T*.5+f);float r=k[0]*(.22+1.08*dp*dp),s=r*.5;vec2 d=p-o,v=d+o/hs*r*.34;float a=length(d),b=length(v),g=-smin(-a,r*.18-b,r*.16);if(a>r*1.1)continue;
  vec3 R=r*vec3(1.012,1.,.985),w=vec3(1.2+r*.09*dp*dp),m=1.-smoothstep(R-w,R+w,vec3(g)),ri=exp(-(R-g)/(r*.045+1.));vec3 l=toLin(c[1+int(mod(f*3.+floor(f*.31),4.))]);float tw=1.-k[4]*(.5+.5*sin(T*(1.2+2.*h.x)+f*4.));x+=l*m*(.42+.95*ri+.38*smoothstep(.1,1.,a/r))*k[3]*tw*(.26+.6*h11(f+7.))*mix(2.4,.5,dp);}return vec4(toGam(x),1.);}`,
  /* Light burning in from the side of the film. Lay it over with add: 1. c: outer, middle, core. k: how far in 0 to 1, side 1 or -1, width, tilt */
  leak: `vec4 paint(vec2 p,vec2 q){float s=(k[1]<0.?1.-q.x:q.x)+(q.y-.5)*k[3],w=max(k[2],.05);vec3 n=stir(vec2(s*1.1,q.y*1.3)+vec2(T*.12,T*.05),T*.6),n2=stir(vec2(s*2.4,q.y*2.1)+n.yz*.35,-T*.9);float d=(mix(-.35,1.35,k[0])-s)/w+.38*n.x+.13*n2.x,e=max(d,0.),u=min(d,0.),A=exp(-u*u*5.),b=exp(-e*1.5);float m=A*mix(b,1.,.12);
 vec3 x=toLin(c[0])*m*.95+toLin(c[1])*pow(m,2.2)*(.9+.4*n2.x)+toLin(c[2])*pow(m,6.)*(1.1+.5*n.x);float g=exp(-pow((s-mix(1.5,-.2,k[0]))/(w*.5),2.)-pow(q.y-.35,2.)*3.);x+=toLin(c[0])*g*.10;return vec4(toGam(max(x,0.)),1.);}`,
  /* A round wash of light, for behind a subject on a hit: a: 0.42 * decay(t, 2.4). c: light. k: x, y, spread */
  glow: `vec4 paint(vec2 p,vec2 q){vec2 d=(p-vec2(k[0],k[1]))/max(k[2],1.);return vec4(c[0],exp(-.5*dot(d,d)));}`,
  /* A floor of lines that runs to the horizon. c: ground, line, glow. k: horizon y, cell, speed, line, glow */
  grid: `vec4 paint(vec2 p,vec2 q){float y=p.y-k[0],m=hs.y/540.;vec3 x=toLin(c[0]),l=toLin(c[1]),g=toLin(c[2]);if(y>0.){float z=900.*m/max(y,.5);vec2 u=vec2(p.x*z/(900.*m),z*.9+T*k[2])*3./max(k[1],.05),f=abs(fract(u)-.5),w=vec2(z/(900.*m),z*.9/max(y,.5))*3./max(k[1],.05);vec2 e=.5-f,a=vec2(k[3]*.5),cv=smoothstep(a+w*.75,a-w*.75,e)*min(vec2(1.),(k[3]+w*.4)/w),gl=exp(-e*13.)*.13*min(vec2(1.),.25/w);float fd=exp(-z*.10);x=mix(x*.55,x,smoothstep(0.,1.,q.y));x+=l*(max(cv.x,cv.y)*1.25+cv.x*cv.y*.8+gl.x+gl.y)*fd;}
 float a=abs(y)/m;x+=g*k[4]*(exp(-a*.22)*1.1+exp(-a*.030)*.55+exp(-a*.0065)*.20);return vec4(toGam(x),1.);}`,
  /* Rings that spread from a point, quick at first, thinning as they go. c: ground, new ring, old ring. k: x, y, reach, rings a second, life in seconds, width */
  rings: `vec4 paint(vec2 p,vec2 q){float d=length(p-vec2(k[0],k[1])),n=T*k[3],L=max(k[4],.05);vec3 x=toLin(c[0]);for(int i=0;i<12;i++){float j=floor(n)-float(i),a=(T-j/max(k[3],.01))/L;if(j<0.||a>=1.||a<0.)continue;float r=k[2]*(1.-pow(1.-a,2.6)),w=k[2]*k[5]*.5*(1.-a)*smoothstep(0.,.06,a)+.4,m=1.-smoothstep(w-.8,w+.8,abs(d-r));x=mix(x,toLin(mix(c[1],c[2],a)),m*smoothstep(1.,.55,a));}return vec4(toGam(x),1.);}`,
  /* Printed dots that grow with a moving light until they join. c: paper, ink. k: cell, x, y, reach, turn, invert */
  halftone: `vec4 paint(vec2 p,vec2 q){float z=max(k[0],2.);vec2 u=rot(k[4])*p/z,o=p-vec2(k[1],k[2]);float l=exp(-dot(o,o)/(k[3]*k[3]+1.))+.24*stir(p/420.+vec2(T*.1,0.),T*.7).x;l=clamp(k[5]>.5?1.-l:l,.02,.98);vec2 a=cos(6.2831853*u);float v=.5+.25*(a.x+a.y),th=l<.5?1.-.5*pow(l*2.,1.05):.5*pow((1.-l)*2.,1.05),w=2.4/z*(.25+.75*sqrt(clamp(4.*v*(1.-v),0.,1.)));return vec4(toGam(mix(toLin(c[0]),toLin(c[1]),smoothstep(th-w,th+w,v))),1.);}`,
  /* Paper with fibres, lit from one side. c: paper, shade. k: size, relief, fibres, light turn */
  paper: `float sheet(vec2 p){float h=.30*stir(p/3.2,1.).x+.38*stir(p/7.5,2.).x+.5*stir(p/19.+3.,3.).x+.8*stir(p/61.,4.).x;for(int l=0;l<2;l++){float f=float(l),z=34.+30.*f;vec2 u=p/z+f*5.3,i0=floor(u);for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){vec2 g=i0+vec2(i,j),r=h22(g+f*17.);if(r.x+r.y>.35+k[2]*1.3)continue;vec2 d=rot(r.x*17.)*(u-g-.5-(r-.5)*.8);d.y+=(r.y-.5)*1.6*d.x*d.x;h+=1.5*exp(-pow(d.y*z/(.75+.5*f),2.))*smoothstep(.62,.35,abs(d.x))*(.5+r.y);}}return h;}
vec4 paint(vec2 p,vec2 q){vec2 u=p/max(k[0],.05),l=vec2(cos(k[3]*6.2831853+3.9),sin(k[3]*6.2831853+3.9));float e=.7,h=sheet(u),g=(sheet(u-l*e)-h)/e,m=stir(p/330.,1.).x*.6+stir(p/120.,2.).x*.4;vec3 a=toLin(c[0]),b=toLin(c[1]);float s=clamp(.5+g*.20*k[1],0.,1.);return vec4(toGam(mix(b,a,.74+.24*smoothstep(.15,.6,s))*(1.+.16*(s-.5)*k[1]+.035*m*k[1])),1.);}`,
  /* The sun coming up behind the edge of a planet. c: space, air, sun. k: sun x, risen 0 to 1, top y, radius, stars */
  horizon: `vec4 paint(vec2 p,vec2 q){float R=max(k[3],50.);vec2 o=vec2(0.,k[2]+R),v=p-o;float d=length(v)-R,rs=clamp(k[1],0.,1.),an=k[0]/R,sx=R*atan(v.x*cos(an)+v.y*sin(an),-v.y*cos(an)+v.x*sin(an)),g=R/1500.;vec3 sp=toLin(c[0]),ai=toLin(c[1]),su=toLin(c[2]),x=sp;
 float sg=(150.+900.*rs)*g,I=smoothstep(0.,.25,rs+.02)*rs*(1./(1.+sx*sx/(sg*sg)))+.02*rs,I2=rs*exp(-sx*sx/(sg*sg*.18));vec2 S=o+R*vec2(sin(an),-cos(an))+vec2(0.,-26.*g*smoothstep(.55,1.,rs)+14.*g*(1.-rs));float ds=length(p-S);
 if(d>0.){float st=0.;for(int i=0;i<2;i++){float z=i==0?34.:57.;vec2 u=p/z,j=floor(u),h=h22(j+float(i)*17.),f=(fract(u)-.15-.7*h)*z;float e=h21(j+float(i)*31.);st+=step(.74,e)*exp(-dot(f,f)/(.6+1.3*pow(h21(j+8.),6.)))*(.25+.75*h21(j+2.));}x+=st*k[4]*(1.-min(1.,.75*rs+I))*smoothstep(4.,40.,d);
  x+=ai*(exp(-d/(15.*g))*1.5+exp(-d/(58.*g))*.42+exp(-d/(230.*g))*.10)*I*1.3+mix(ai,su,.6)*exp(-d/(5.*g))*I*2.+su*exp(-d/(26.*g))*I2*1.1;}
 else x=mix(sp*.35,sp,.2)+ai*(exp(d/(7.*g))*.9+exp(d/(60.*g))*.12+exp(d/(300.*g))*.035)*I*(1.+.25*stir(p/vec2(210.,60.)+3.,1.).x)+su*exp(d/(20.*g))*I2*.5;
 float vis=smoothstep(-13.*g,6.*g,d)*smoothstep(.25,.95,rs);x+=su*(exp(-ds*ds/(330.*g*g))*7.*vis+exp(-ds/(44.*g))*.95*rs*(.3+.7*vis)+exp(-ds/(240.*g))*.14*rs*rs+exp(-abs(p.y-S.y)/(2.6*g))*exp(-abs(p.x-S.x)/(420.*g))*.85*rs*rs*vis)+ai*exp(-ds/(300.*g))*.12*rs*rs;return vec4(toGam(x),1.);}`,
};
/* The random character of point i, for a cloud whose points need no places of their own: dust(4000, bits). r is the radius in pixels. */
export const bits = (i, r = 2) => ({ a: [0, 0, 0, r], s: [rnd(i, 1), rnd(i, 2), rnd(i, 3), rnd(i, 4)] });
/* dust(P, S, O, C): fills in place, radius in pixels, opacity and colour from pa, pb, sd, k, c and T.
   form is how far a dot is turned, how thin it is and what it is: 0 a disc, 1 a sheet of paper, 2 a petal. */
const DOT = `
#ifndef FORM
vec3 form;
#endif
void line(vec2 v,float r,inout float S){float l=clamp(length(v)*.011,r,30.);form=vec3(atan(v.y,v.x+1e-4),r/l,0.);
#ifdef FORM
S=l;
#else
S=r*1.2;
#endif
}
void dust(inout vec3 P,inout float S,inout float O,inout vec3 C)`;
export const DUST = {
  /* From the places in a to the places in b. k: progress, burst, stagger, swirl, jitter */
  morph:
    DOT
    + `{float e=clamp(k[0]*(1.+k[2])-sd.x*k[2],0.,1.);e=e*e*e*(e*(e*6.-15.)+10.);float h=sin(e*3.14159);P=mix(pa.xyz,pb.xyz,e);vec3 n=stir(P.xy/330.+vec2(0.,T*.2),T*.5);vec2 d=vec2(n.z,-n.y)*.75+(sd.yz-.5)*.9;P.xy+=d*h*k[1]*(.45+.8*sd.w);P.z+=h*k[1]*(sd.z-.3)*1.2;float a=h*k[3]*(.5+.5*sd.y);P.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*P.xy;P.xy+=k[4]*vec2(sin(T*2.+sd.x*40.),cos(T*1.7+sd.y*40.));S=mix(pa.w,pb.w,e);C=mix(c[0],c[1],clamp(e+(sd.z-.5)*.5,0.,1.));}`,
  /* Motes that hang in moving air around their places in a. k: speed, reach, twinkle */
  drift:
    DOT
    + `{float t=T*k[0];vec3 n=stir(pa.xy/420.+vec2(t*.35,-t*.2),t*1.4),m=stir(pa.xy/170.+sd.xy*3.,t*2.3);P=pa.xyz+k[1]*vec3(n.z*.9+m.z*.35+.35*sin(t*(1.+sd.x)+sd.y*40.),-n.y*.9-m.y*.35+.35*cos(t*(1.1+sd.y)+sd.z*40.),sin(t+sd.w*40.));S=pa.w;O=1.-k[2]*(.5+.5*sin(T*(1.+3.*sd.w)+sd.x*50.));C=mix(c[0],c[1],sd.z);}`,
  /* Thrown from a in every direction. c: young, old. k: seconds since the burst, speed, drag, gravity, life */
  burst:
    DOT
    + `{float t=max(k[0],0.),l=k[4]*(.45+.55*sd.w),ray=step(.45,fract(sd.w*7.3)),D=max(k[2],.01)*(.6+.9*sd.y),q=(1.-exp(-D*t))/D,i=floor(sd.x*26.),an=mix(sd.x*6.2831853,(i+.9*h11(i+5.))*.2416610+(sd.y-.5)*.07,ray),z=mix(sd.y*2.-1.,(h11(i+41.)-.5)*1.3,ray),r=sqrt(1.-z*z);vec3 d=vec3(cos(an)*r,sin(an)*r,z)*mix(.12+pow(sd.z,2.)*1.1,(.40+1.1*h11(i+23.))*pow(sd.z,.6),ray)*k[1];P=pa.xyz+d*q+vec3(0.,k[3]*t*t*.5,0.);float f=clamp(1.-t/l,0.,1.);line(d.xy*exp(-D*t)+vec2(0.,k[3]*t),pa.w*(.35+.65*f),S);O=k[0]<=0.?0.:f*(.35+.65*f)*(1.-.5*(1.-f)*(.5+.5*sin(t*37.+sd.w*60.)));C=mix(c[1],c[0],f*f);}`,
  /* Glowing bits that rise and go out, over and over; b is the width and the depth they start in. c: young, old. k: speed, sway, life, start time */
  embers:
    DOT
    + `{float l=max(k[2],.05)*(.6+.8*sd.w),a=(T-k[3])/l+sd.x,f=fract(a),n=floor(a),t=f*l;vec2 h=vec2(fract(sd.y*7.+n*.371),fract(sd.z*5.+n*.733));P=pa.xyz+vec3((h.x-.5)*pb.x,-k[0]*t*(.5+sd.w),(h.y-.5)*pb.z);vec3 w=stir(P.xy/210.+vec2(0.,T*.7),T*.9),x=stir(P.xy/70.+vec2(3.,T*1.1),T*1.6);P.xy+=k[1]*f*vec2(w.z+x.z*.45,-w.y*.4);S=pa.w*(.6+1.6*pow(sd.w,5.))*(1.-.55*f);O=smoothstep(0.,.08,f)*pow(1.-f,1.4)*step(0.,a-sd.x)*(.70+.30*sin(T*(9.+9.*h.y)+h.x*50.));C=mix(c[0],c[1],f);}`,
  /* Sparks that fly from a, fall and bounce on a floor. c: hot, warm, cold. k: seconds since the first, how long they keep coming, direction, spread, speed, gravity, floor y, life */
  sparks:
    DOT
    + `{float t=k[0]-sd.x*k[1],l=max(k[7],.05)*(.45+.75*sd.w),an=k[2]+(sd.y+fract(sd.z*7.31)-1.)*k[3],v=k[4]*(.2+.95*sd.z),s=max(t,0.),g=max(k[5],1.),y=k[6]-pa.y;vec2 u=vec2(cos(an),sin(an))*v,q=vec2(0.);
 for(int i=0;i<5;i++){float d=max(y-q.y,0.),h=(-u.y+sqrt(u.y*u.y+2.*g*d))/g;if(s<h||i==4){q+=u*s+vec2(0.,.5*g*s*s);u.y+=g*s;break;}q+=vec2(u.x*h,d);u=vec2(u.x*(.55+.3*fract(sd.y*17.)),-(u.y+g*h)*(.22+.3*fract(sd.y*11.)));s-=h;}
 q.y=min(q.y,y);P=pa.xyz+vec3(q,(fract(sd.w*13.7)-.5)*v*.6*t/(1.+t));float f=clamp(t/l,0.,1.);line(u,pa.w*(1.-.45*f),S);O=step(0.,t)*(1.-f)*(.75+.25*sin(t*50.+sd.x*90.));C=f<.35?mix(c[0],c[1],f/.35):mix(c[1],c[2],(f-.35)/.65);}`,
  /* Paper bits that are thrown, slow down in the air and turn as they fall. c: up to six colours. k: seconds since the throw, direction, spread, speed, gravity, drag, flutter */
  confetti:
    DOT
    + `{float t=max(k[0]-sd.x*.10,0.),d=max(k[5],.1)*(.7+.6*sd.y),an=k[1]+(sd.y+fract(sd.z*7.1)-1.)*k[2],v=k[3]*(.25+.85*sd.w),e=(1.-exp(-d*t))/d,vt=k[4]/d,sl=k[6]*(1.-exp(-t*1.6)),w=2.2+3.*fract(sd.z*3.7),h=sd.x*40.,a=sd.y*30.+t*(4.+8.*sd.w)*(1.+1.5*exp(-1.8*t)),q=cos(a);
 P=pa.xyz+vec3(vec2(cos(an),sin(an))*v*e+vec2(0.,vt*(t-e))+sl*vec2(40.*sin(w*t+h)+15.*sin(2.3*w*t+h*2.),11.*cos(2.*(w*t+h))),(fract(sd.x*17.3)-.5)*v*.8*e);form=vec3(sd.x*6.28+t*(sd.z-.5)*3.+.6*sin(w*t+h),.10+.90*abs(q),1.);S=pa.w*(.75+.5*sd.z);O=step(1e-4,k[0]);C=c[int(fract(sd.z*31.7)*5.999)]*(q<0.?.86:1.)*(.84+.16*abs(q))+.35*pow(max(cos(a-.7),0.),30.);}`,
  /* Snow that falls through a deep space and never ends. c: near, far. k: fall, wind, gusts, depth, width, height */
  snow:
    DOT
    + `{float z=mix(-1700.,1000.,sd.z)*k[3],g=(2400.-z)/2400.,v=k[0]*(.7+.6*sd.w),h=fract(sd.x*517.)*40.;vec2 b=max(vec2(k[4],k[5]),1.)*g*1.06,x=sd.xy*b+vec2(k[1]*T*(.7+.6*sd.y),v*T);x+=k[2]*vec2(22.*sin(T*(.8+sd.w)+h)+8.*sin(T*(2.1+sd.x)+sd.y*50.),6.*cos(T*(1.3+sd.y)+sd.w*40.));vec2 f=fract(x/b);P=pa.xyz+vec3((f-.5)*b,z);vec3 n=stir(P.xy/620.+vec2(T*.15,0.),T*.5);P.xy+=k[2]*34.*vec2(n.z,-n.y*.5);float r=smoothstep(200.,1000.,z);S=pa.w*(.7+1.1*sd.w*sd.w)*(1.+3.2*r*r);O=mix(1.,.30,r)*mix(.45,1.,smoothstep(-1700.,-300.,z));C=mix(c[1],c[0],smoothstep(-1700.,200.,z));}`,
  /* Petals that rock and turn as they come down. c: light side, dark side, edge of the tree. k: fall, wind, gusts, depth, width, height */
  petals:
    DOT
    + `{float z=mix(-1300.,900.,sd.z)*k[3],g=(2400.-z)/2400.,v=k[0]*(.65+.7*sd.w),w=1.1+1.5*sd.w,h=fract(sd.x*517.)*40.,sw=sin(w*T+h);vec2 b=max(vec2(k[4],k[5]),1.)*g*1.08,x=sd.xy*b+vec2(k[1]*T*(.6+.8*sd.y),v*T);x+=k[2]*vec2(58.*sw+16.*sin(2.7*w*T+h*3.),-17.*cos(2.*(w*T+h)));P=pa.xyz+vec3((fract(x/b)-.5)*b,z+40.*cos(w*T+h));vec3 n=stir(P.xy/700.+vec2(T*.12,0.),T*.4);P.xy+=k[2]*46.*vec2(n.z,-n.y*.5);
 float a=T*(1.1+1.9*sd.y)+sd.w*50.,q=cos(a)*.75+.25*sw;form=vec3(sd.y*6.28+T*(sd.x-.5)*1.7+.7*cos(w*T+h),.18+.82*abs(q),2.);S=pa.w*(.7+.6*sd.w);O=mix(1.,.75,smoothstep(300.,900.,z));C=mix(mix(c[0],c[2],sd.x*.7),c[1],smoothstep(.35,-.35,q))*(.80+.25*abs(q));}`,
  /* A galaxy: stars on ovals that turn with their distance, which is what makes the arms; tilt it with rx. c: core, disc, arms, clusters. k: radius, wind of the arms, speed, core, thickness */
  galaxy:
    DOT
    + `{float u=sd.x<k[3]?pow(sd.x/max(k[3],.01),.9)*.34:.10+.95*pow((sd.x-k[3])/max(1.-k[3],.01),.62),a=u*k[0],ec=mix(1.,.70,smoothstep(.06,.30,u)*smoothstep(1.15,.75,u)),th=u*5.6*k[1]-T*.03*k[2],ph=sd.y*6.2831853+T*k[2]*.16/(u+.12);
 vec2 e=vec2(cos(ph)*a*ec,sin(ph)*a);float j=fract(sd.w*91.7),l=fract(sd.z*57.3)*6.283;P=pa.xyz+vec3(mat2(cos(th),sin(th),-sin(th),cos(th))*e+vec2(cos(l),sin(l))*j*j*70.*(.3+u),(sd.z+fract(sd.w*13.)-1.)*k[0]*(k[4]*(.4+u)+.16*exp(-u*u*60.)));
 float arm=pow(.5+.5*cos(2.*(ph)),3.)*smoothstep(.10,.35,u),b=pow(sd.w,14.);S=pa.w*(.55+.6*sd.w+2.2*b*arm);O=(.30+.55*arm+1.2*exp(-u*u*40.)+b)*smoothstep(1.08,.80,u)*(1.-.25*sin(T*(1.+3.*sd.z)+sd.w*60.));C=mix(c[0],c[1],smoothstep(.03,.34,u));C=mix(C,c[2],arm*.85);C=mix(C,c[3],step(.93,sd.z)*arm*step(.35,u));}`,
  /* Bits that run round a middle on their own tilted rings, each with a tail. c: head, tail. k: radius, rings, tilt, speed, tail in radians, width */
  orbits:
    DOT
    + `{float n=max(floor(k[1]),1.),i=floor(sd.x*n),f=fract(sd.x*n),h=fract(i*.61803+.17),h2=fract(i*.75488+.4),r=k[0]*(.55+.45*(i+.5)/n*1.6)*(1.+.02*sin(T+i)),b=f*f*k[4],a=h*6.2831853+T*k[3]*(1.5-.7*h2)*(h2<.5?-1.:1.)-b*(h2<.5?-1.:1.),x=(h2-.5)*2.6*k[2],y=h*3.1416*k[2];vec3 q=vec3(cos(a),sin(a),0.)*r+(sd.yzw-.5)*k[5]*(1.+f*2.5);
 q.yz=mat2(cos(x),sin(x),-sin(x),cos(x))*q.yz;q.xz=mat2(cos(y),sin(y),-sin(y),cos(y))*q.xz;P=pa.xyz+q;float g=1.-f;S=pa.w*(.35+.65*g+1.2*exp(-f*40.));O=g*sqrt(g)*(.45+.55*smoothstep(-r,r,q.z));C=mix(c[1],c[0],exp(-f*7.));}`,
  /* A stream along a path. k: x, y of four points that bend it. b[0] is its width in pixels (60 when it is 0). The t of g.dust sets how fast it runs. c: start, end */
  stream:
    DOT
    + `{float u=fract(sd.x+T*.34*(.75+.5*sd.y)),v=1.-u,wd=(pb.x>0.?pb.x:60.),o=(sd.z+sd.w-1.);vec2 a=vec2(k[0],k[1]),b=vec2(k[2],k[3]),d=vec2(k[4],k[5]),e=vec2(k[6],k[7]),q=a*v*v*v+b*3.*v*v*u+d*3.*v*u*u+e*u*u*u,m=(b-a)*v*v+(d-b)*2.*v*u+(e-d)*u*u;m/=length(m)+1e-3;vec3 n=stir(q/260.+o*.7-vec2(T*.5,0.),T*.8);o=o*(.35+.65*sin(u*3.1416))+n.x*.55+.18*sin(u*13.-T*3.+sd.w*6.);P=pa.xyz+vec3(q+vec2(-m.y,m.x)*o*wd,sd.y*60.-30.+n.y*wd*.4);
 float s=pow(sd.w,6.);S=pa.w*(.5+.6*sd.z+1.6*s);O=smoothstep(0.,.10,u)*smoothstep(1.,.88,u)*(.45+.55*sd.z+s);C=mix(c[0],c[1],u);}`,
  /* A shape or word, its places in a, that the wind takes away from left to right. c: at rest, in the wind. k: how far 0 to 1, wind x, wind y, whirls, edge, width of the shape */
  dissolve:
    DOT
    + `{float x=clamp(pa.x/max(k[5],1.)+.5,0.,1.),n=stir(pa.xy/130.,2.).x*.5+.5,g=k[0]*(1.+k[4]+.45)-(x+(n*.6+sd.x*.4)*k[4]),t=max(g,0.)/.45,e=t*t*(1.1+.9*sd.y);vec3 a=stir(pa.xy/300.+vec2(-t*.5,t*.12),t*1.1),b=stir(pa.xy/110.+vec2(-t*.8,3.),t*1.9+sd.z);P=pa.xyz+vec3(vec2(k[1],k[2])*e*(.6+.8*sd.w)+k[3]*t*vec2(a.z+.45*b.z,-a.y-.45*b.y)*(.6+.8*sd.z),(sd.w-.4)*260.*e);float f=clamp(t/(1.05+.5*sd.y),0.,1.);S=pa.w*(1.-.75*f);O=(1.-f)*(1.-f*f);C=mix(c[0],c[1],smoothstep(0.,.45,t));}`,
  /* The other way round: bits come in on a curl, brake and make the shape whose places are in a; they start at b, or anywhere around when b is empty. c: on the way, at rest. k: how far 0 to 1, stagger, curl in radians, reach, tremble */
  gather:
    DOT
    + `{float w=k[1],o=(sd.x*.55+.45*clamp(length(pa.xy)/900.,0.,1.))*w,u=clamp((k[0]*(1.+w)-o),0.,1.),e=1.-pow(1.-u,4.),r=1.-e;vec3 s=length(pb.xyz)>0.?pb.xyz:pa.xyz*.35+vec3(cos(sd.y*6.2831853),sin(sd.y*6.2831853)*.62,sd.w-.35)*k[3]*(.55+.7*sd.z);vec3 d=s-pa.xyz;float a=r*r*k[2]*(.6+.8*sd.w);d.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*d.xy;P=pa.xyz+d*r;vec3 n=stir(P.xy/240.+sd.xy*.3,T*.8);P.xy+=vec2(n.z,-n.y)*k[4]*3.*r+(sd.yz-.5)*k[4]*smoothstep(1.,.62,u)*2.*min(1.,u*4.)*r;S=pa.w*mix(.75+.8*sd.w,1.,e);O=smoothstep(0.,.16,u)*mix(.75,1.,e);C=mix(c[0],c[1],smoothstep(.45,1.,e));}`,
  /* A field of dots that heaves like the sea, seen from low down. a is the place in it, -.5 to .5 across and away. c: low, high. k: width, depth, height, speed, x and z of a ring that runs out, its age in s (0 none) */
  waves:
    DOT
    + `{float t=T*k[3];vec2 g=pa.xy*vec2(k[0],k[1]),u=g/900.;float h=stir(u+vec2(t*.10,t*.16),t*.55).x+.42*stir(u*2.3-vec2(t*.2,0.),-t*.8).x;if(k[6]>0.){float r=length(g-vec2(k[4],k[5])),x=(r-k[6]*1500.)/170.;h+=1.5*exp(-x*x)*exp(-k[6]*1.1);}P=vec3(g.x,-h*k[2],g.y);float e=smoothstep(-.7,.9,h);S=(pa.w>0.?pa.w:2.)*(.7+.6*e);O=(.16+.84*e*e)*smoothstep(.5,.36,abs(pa.y))*smoothstep(.5,.40,abs(pa.x));C=mix(c[0],c[1],e);}`,
};
/* Numbers a caller may leave out, for the surfaces and then for the clouds. Something that happens once shows a moment in its middle, or its state at rest. */
export const USUAL = {
  silk: [1.6, 0.35, 0.3, 0.6, 0.8],
  mesh: [0.3, 1, 1, 0.6, 0.6],
  chrome: [1, 0.4, 0.7, 0.4],
  smoke: [1, 0.3, 1, 0, 0, 700],
  ink: [2, 0, 0, 420, 1, 0.3],
  fire: [1, 1, 700, 1, 1],
  water: [0.6, 60, 70, 0, 1, 0.5],
  caustic: [1, 1, 1, 0.12],
  aurora: [1, 1, 1, 0.9],
  storm: [0, 0, 0, 1, 1, 1, 0.92],
  sky: [0.8, 0.7, 0.5, 1, 0.5],
  night: [1, 0.5, 0.002, 0, 200, -300, 1, 0],
  oil: [1, 0.3, 1, 1, 0.5],
  foil: [0, 0, 1, 1, 0.5],
  window: [0, 0, 700, 0.45, 2, 3, 1, 0.5],
  warp: [0, 0, 1, 90, 0.5, 0],
  tunnel: [1, 0.5, 0, 10, 1, 0.6],
  lasers: [0, -620, 9, 1.3, 0.35, 1, 2.5, 0.7],
  sun: [300, -200, 1, 1, 0.5, 1, 46],
  city: [0.6, 26, 0, 0.75, 0.8, 0.5],
  spot: [0, 260, 420, 0.5, 0.5, 0, 1100],
  bokeh: [150, 40, 40, 1, 0.4],
  leak: [0.5, 1, 0.5, 0.3],
  glow: [0, 0, 440],
  grid: [0, 1, 1, 0.02, 0.5],
  rings: [0, 0, 900, 1.2, 1.8, 0.08],
  halftone: [14, 0, 0, 700, 0.4, 0],
  paper: [1, 1, 0.5, 0.6],
  horizon: [0, 0.7, 120, 1500, 0.5],
  morph: [0, 200, 0.4, 0, 3],
  drift: [0.3, 60, 0.5],
  burst: [0.3, 900, 2.5, 0, 1.4],
  embers: [160, 40, 3, 0],
  sparks: [0.5, 0.5, -1.57, 1.2, 1300, 2400, 300, 1.3],
  confetti: [0.8, -1.57, 0.9, 2300, 900, 2.6, 1],
  snow: [130, 50, 1, 1, 2100, 1300],
  petals: [150, 90, 1, 1, 2100, 1300],
  galaxy: [760, 1, 1, 0.22, 0.05],
  orbits: [380, 7, 1, 1, 1.2, 6],
  stream: [-1050, 300, -300, -700, 300, 700, 1050, -300],
  dissolve: [0, 700, -160, 170, 0.35, 1400],
  gather: [1, 0.45, 1.1, 900, 26],
  waves: [4200, 3600, 120, 1, 0, 0, 0],
};

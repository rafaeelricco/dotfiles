/* Ways from one scene to the next for g.transition(name, p, first, second, { k, c, ease }). p runs from 0 to 1 and both scenes keep playing.
   PACE holds the ease and the seconds that suit the weight of each one, CHANGE the moment its sound belongs on.
   So that it falls on a beat: g.transition('tear', land(t, beat, 'tear'), a, b).
   Each entry is GLSL: tr(v) returns the picture at progress p, A(v) and B(v) read the two scenes (Am and Bm mirror past the edge).
   In k, sizes are pixels on a frame whose short side is 1080, and x, y is a place in pixels from the middle or a direction. */
import { bezier, clamp, inOutS, leave, settle } from "./math.js";
const AT = `vec2 px(vec2 v){return vec2(v.x-.5,.5-v.y)*R;}
vec2 uv(vec2 q){return vec2(q.x,-q.y)/R+.5;}
vec2 aa(){return fract(vec2(.7548777,.5698403)*(seed+.5))-.5;}
float jit(vec2 v){return fract(h21(floor(v*R)+.5)+seed*.618034);}
vec2 wide(vec2 v,int i){return fract(vec2(.7548777,.5698403)*(seed*8.+float(i)+.5)+.2*vec2(jit(v),jit(v+.31)))-.5;}
float io(float x){x=clamp(x,0.,1.);return x*x*x*(x*(x*6.-15.)+10.);}
float fast(){return pow(max(1.-abs(2.*p-1.),0.),.8);}
vec3 shade(float l){return mix(vec3(.10,.085,.20),vec3(1.),clamp(l,0.,1.));}
vec3 tint(float f){return max(vec3(1.-2.*f,1.-abs(2.*f-1.),2.*f-1.),0.)*vec3(4.,2.,4.);}
`;
/* A wall of solid pieces, each turning about its own middle. n across and down; deep is the share of the width: 1 is a cube that turns a quarter, less is a card that turns half; to is the side it runs to (0 0: from the middle out). */
const FIELD = `vec3 field(vec2 v,vec2 n,float deep,vec2 to,float spread,float mess,float lift){
 vec2 J=aa(),q=px(v)+J,s=R/n,hit=vec2(0.),c0=floor(q/s+n*.5);float F=1.6*max(R.x,R.y),best=1e9,li=1.,up1=1.,gl=0.,ed=0.,id=-1.,mid=dot(to,to)>0.?0.:1.;vec3 o=vec3(0.,0.,F),d=vec3(q,-F);bool cube=deep>.99;
 for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){vec2 c=c0+vec2(float(i),float(j));if(c.x<0.||c.y<0.||c.x>=n.x||c.y>=n.y)continue;vec2 m=(c+.5)/n-.5,C=m*R,h=h22(c+3.7);
  float w=mid>.5?length(C)/length(R)*2.:dot(m,to)/(abs(to.x)+abs(to.y))+.5,t=smoothstep(0.,1.,p*(1.+spread+mess)-spread*w-mess*h.x),k1=sin(t*3.14159265);bool up=mid>.5?h.y<.5:abs(to.x)>=abs(to.y);float W=up?s.x:s.y,sg=mid>.5?(h.x<.5?1.:-1.):(up?to.x:to.y)<0.?-1.:1.;
  float a=sg*t*(cube?1.5707963:3.14159265),D=W*deep*.5,z=lift*W*k1,ca=cos(a),sa=sin(a);vec3 b=vec3(s*.5,D),P=o-vec3(C,z-D),e=d;
  if(up){P.xz=vec2(ca*P.x-sa*P.z,sa*P.x+ca*P.z);e.xz=vec2(ca*e.x-sa*e.z,sa*e.x+ca*e.z);}else{P.yz=vec2(ca*P.y-sa*P.z,sa*P.y+ca*P.z);e.yz=vec2(ca*e.y-sa*e.z,sa*e.y+ca*e.z);}
  vec3 r=1./e,t1=(-b-P)*r,t2=(b-P)*r,mn=min(t1,t2),mx=max(t1,t2);float t0=max(max(mn.x,mn.y),mn.z);if(t0>min(min(mx.x,mx.y),mx.z)||t0<0.||t0>=best)continue;best=t0;
  vec3 H=P+e*t0,N=t0==mn.z?vec3(0.,0.,-sign(e.z)):t0==mn.x?vec3(-sign(e.x),0.,0.):vec3(0.,-sign(e.y),0.);float U=up?H.x:H.y,V=up?H.y:H.x,Nu=up?N.x:N.y;
  id=2.;if(N.z>.5)id=0.;else if(cube){if(Nu*sg<-.5){id=1.;U=H.z*sg;}}else if(N.z<-.5){id=1.;U=-U;}
  hit=C+(up?vec2(U,V):vec2(V,U));float nz=ca*N.z-sa*Nu,nu=ca*Nu+sa*N.z,dz=(o.z+d.z*t0)/W;li=(.30+.70*max(nz,0.))*(1.-.55*smoothstep(.02,.9,-dz));up1=1.+.16*k1*lift;gl=k1*exp(-pow((nu*sg+.40)*6.,2.))*step(.1,nz);
  vec2 g2=(up?s:s.yx)*.5-abs(vec2(U,V));ed=k1*exp(-min(g2.x,g2.y)/2.2);}
 if(id<-.5){vec3 x=vec3(0.);for(int i=0;i<4;i++)x+=Bm(v+wide(v,i)*.22);return max(mix(vec3(luma(x)),x,1.5),0.)*(cube?.04:.22);}
 vec2 w=clamp(uv(hit-J),0.,1.);vec3 x=id<.5?A(w):id<1.5?B(w):mix(A(w),B(w),.5)*.3+.05;return x*shade(li)*up1*(1.+.8*gl+.7*ed)+.035*gl+.05*ed;}
`;
/* Clear, thick liquid with the next scene in it: d is the distance to its edge (negative inside), n points out, w is how wide the edge bends the picture. */
const GEL = `vec3 gel(vec2 v,float d,vec2 n,float w){float b=clamp(1.+d/w,0.,1.),l=dot(n,normalize(vec2(-.5,-.86)));b=b*b*b;vec3 x;for(int j=0;j<3;j++)x[j]=Bm(uv(px(v)-n*b*w*1.35*(1.+(float(j)-1.)*.14)))[j];
 return x*(1.-.20*b)+(pow(max(l,0.),4.)*b*.95+pow(max(-l,0.),5.)*b*.45)+.5*exp(-pow((d+2.2)/1.7,2.))*(.3+.7*abs(l));}
`;
/* Spots that spread and run together: the distance a point still has from them, in units of 1/1080 of the short side. from is the side they start on (0 0: anywhere inside); all is the distance that covers the frame. */
const BLOT = `float spots(vec2 u,vec2 from){vec2 S=R/min(R.x,R.y)*1080.;float d=1e4;for(int i=0;i<6;i++){float f=float(i);vec2 h=h22(vec2(f*1.7,3.1))-.5,o;if(dot(from,from)>0.){vec2 n=normalize(from);o=n*(.5*(abs(n.x)*S.x+abs(n.y)*S.y)+30.)+vec2(-n.y,n.x)*((f+.5)/6.-.5+h.x*.12)*(abs(n.x)*S.y+abs(n.y)*S.x);}else o=h*S*(i==0?.22:.86);d=smin(d,length(u-o)*(.88+.3*h11(f+.3))+(i==0?0.:60.+260.*h11(f+.6)),70.);}return d;}
float all0(vec2 from){vec2 S=R/min(R.x,R.y)*540.;return max(max(spots(S,from),spots(-S,from)),max(spots(S*vec2(1.,-1.),from),spots(S*vec2(-1.,1.),from)));}
vec2 rough(vec2 u,float a){return u+a*(62.*vec2(gn(vec3(u/310.,1.)),gn(vec3(u/310.,7.)))+27.*vec2(gn(vec3(u/92.,2.)),gn(vec3(u/92.,9.)))+10.*vec2(gn(vec3(u/30.,3.)),gn(vec3(u/30.,5.)))+4.5*(vec2(noise(u/8.),noise(u/8.+40.))-.5));}
`;
export const TRANSITIONS = {
  /* The camera whips to the next scene. For another place at the same pace; not into a quiet scene. k: x, y (direction), smear .35, gap .4 (how long the two run into each other) */
  whip:
    AT
    + `vec3 tr(vec2 v){vec2 d=vec2(k[0],-k[1]);float dd=dot(d,d),g=1.+max(k[3],.001),s=k[2]*fast(),j=jit(v);vec3 x=vec3(0.);
 for(int i=0;i<14;i++){vec2 w=v+d*(p*g+((float(i)+j)/14.-.5)*s);x+=mix(Am(w),Bm(w-d*g),smoothstep(1.,g,dot(w-.5,d)/dd+.5));}return x/14.;}`,
  /* A cut at full speed: the first picture leaves at its fastest, the next is already moving the same way and brakes. For a cut on a beat; not when both share one ground, then move only the things with through() of camera.js. k: x, y (pixels each side travels), smear .3 */
  dash:
    AT
    + `vec3 tr(vec2 v){vec2 d=vec2(k[0],-k[1])/R;float e=p<.5?2.*p:2.*p-2.,s=k[2]*fast(),j=jit(v);vec3 x=vec3(0.);for(int i=0;i<10;i++){vec2 w=v-d*(e+((float(i)+j)/10.-.5)*s);x+=p<.5?Am(w):Bm(w);}return x/10.;}`,
  /* The next scene slides over; the old one falls back and darkens. For screens, pages and lists; not for a change of mood. k: x, y (direction), depth .3, shade .5 */
  cover:
    AT
    + `vec3 tr(vec2 v){vec2 d=vec2(k[0],-k[1]),w=v+d*(p-1.),h=w+aa()/R,e=(h-clamp(h,0.,1.))*R;float f=length(e);if(f<=0.){float l=dot(abs(d),d.x+d.y>0.?h*R:(1.-h)*R);return B(w)*(1.+.5*exp(-l/3.)*(1.-p));}return Am(v+d*p*k[2])*(1.-k[3]*p)*(1.-.55*exp(-f/(90.+160.*(1.-p)))*smoothstep(0.,.05,p));}`,
  /* Straight through a point of the picture. For a step closer on a hit; not while there is text to read. k: x, y, smear .5, way 1 (in) or -1 (out), colour split .5 */
  punch:
    AT
    + `vec3 tr(vec2 v){vec2 o=uv(vec2(k[0],k[1]));float s=k[2]*fast(),j=jit(v),z=k[3]>0.?(p<.5?exp(-1.7*p):exp(1.1*(1.-p))):(p<.5?exp(1.1*p):exp(-1.7*(1.-p)));vec3 x=vec3(0.),n=x;
 for(int i=0;i<18;i++){float f=(float(i)+j)/18.;vec2 w=o+(v-o)*z*(1.-(f-.3)*s);vec3 m=mix(vec3(1.),tint(f),k[4]);x+=(p<.5?Am(w):Bm(w))*m;n+=m;}return x/n;}`,
  /* From one world into another during a zoom that already runs: the new one shows through from the middle. For two scenes that both push in; not between still ones. k: x, y, old grows to 1.36, new starts at .8, smear .12, middle first 1.5 */
  dive:
    AT
    + `vec3 tr(vec2 v){vec2 o=uv(vec2(k[0],k[1]));float s=k[4]*4.*p*(1.-p),j=jit(v),r=length(px(v)-vec2(k[0],k[1]))/(.5*length(R)+length(vec2(k[0],k[1]))),m=smoothstep(0.,1.,p*(1.+k[5])-k[5]*r);vec3 x=vec3(0.);for(int i=0;i<10;i++){vec2 q=(v-o)*(1.-((float(i)+j)/10.-.5)*s);x+=mix(Am(o+q/mix(1.,k[2],p)),Bm(o+q/mix(k[3],1.,p)),m);}return x/10.*(1.+2.2*m*(1.-m));}`,
  /* A turn around the middle. For energy and play; not with long text. k: angle 1.6, smear .4, zoom .3 */
  roll:
    AT
    + `vec3 tr(vec2 v){vec2 q=px(v);float s=fast(),j=jit(v),z=1.+k[2]*s,a=(p<.5?p:p-1.)*k[0];vec3 x=vec3(0.);for(int i=0;i<18;i++){vec2 w=uv(rot(-a-((float(i)+j)/18.-.5)*k[1]*s)*q/z);x+=p<.5?Am(w):Bm(w);}return x/18.;}`,
  /* The picture is pulled into long lines, they race past, and the next one snaps out of them. For a jump in time or place; not between pale scenes, which give no lines. k: x, y (direction), where the lines are taken .5, ragged 1 */
  stretch:
    AT
    + `vec3 tr(vec2 v){bool h=abs(k[0])>abs(k[1]);vec2 w=h?v:v.yx;float g=h?k[0]:-k[1],U=min(R.x,R.y)/1080.,y=(w.y-.5)*(h?R.y:R.x)/U,e=1.-abs(2.*p-1.),z=exp(-5.2*smoothstep(0.,.86,e)),a=g>0.?w.x:1.-w.x;
 float n=.50*noise(vec2(y/74.,3.))+.32*noise(vec2(y/19.,8.))+.18*noise(vec2(y/5.5,5.)),b=(p-.5)*7.+.5+(n-.5)*4.*k[3]*smoothstep(0.,.5,e),d=(a-b)*3.;w.x=k[2]+(w.x-k[2])*z;vec3 A0=A(h?w:w.yx),B0=B(h?w:w.yx);return mix(B0,A0,smoothstep(-.06,.06,d))*(1.+1.3*exp(-abs(d)*2.2)*smoothstep(.35,1.,e));}`,
  /* The picture slides on and its colours arrive one after another, so every edge is a rainbow half way. For music and night life; not where colours must stay true. k: x, y (direction), spread .3 */
  prism:
    AT
    + `vec3 tr(vec2 v){vec2 d=vec2(k[0],-k[1]);float dd=dot(d,d),j=jit(v);vec3 x=vec3(0.),n=x;for(int i=0;i<18;i++){float f=(float(i)+j)/18.;vec2 w=v+d*io(p*(1.+k[2])-f*k[2]);vec3 m=tint(f)+.02;x+=(dot(w-.5,d)/dd+.5<1.?Am(w):Bm(w-d))*m;n+=m;}return x/n;}`,
  /* The picture is sucked into a point and the next one bursts out of it. For the one big turn of a film; not before a quiet scene. c: light. k: x, y, twist 2.2, flash 1 */
  implode:
    AT
    + `vec3 tr(vec2 v){vec2 o=vec2(k[0],k[1]),j=aa(),q=px(v)+j-o;float far=.5*length(R)+length(o),e=1.-abs(2.*p-1.),K=1.7*far*far*e*e,r=length(q),s=sqrt(r*r+K),a=k[2]*e*K/(r*r+K);
 vec2 w=uv(o+rot(p<.5?a:-a)*q*(s/max(r,.5))-j);vec3 x=p<.5?Am(w):Bm(w);float f=e*e*e*e;return x*(1.+f*(1.6*exp(-r/(.5*far))-.35))+L(c[0])*k[3]*(f*(3.*exp(-r*r/(.012*far*far))+.5*exp(-r/(.16*far)))+2.2*e*exp(-r*r/(.0035*K+1.)));}`,
  /* The film slips in the projector: frames run past and the next scene locks in. For memories and chapters; not in a clean product world. k: frames 3, pull back .2 */
  reel:
    AT
    + `vec3 tr(vec2 v){float w=smoothstep(0.,.2,p)*smoothstep(1.,.78,p),N=floor(k[0]),u=min(R.x,R.y)/1080.,g=74.*u,P=R.y+g,j=jit(v);vec2 J=aa(),q0=(px(v)+J)*(1.+k[1]*w);
 float Y=N*io((p-.12)/.7)+.16*bell(p-.1,.045)*smoothstep(0.,.05,p)+.075*exp(-(p-.80)*16.)*sin((p-.80)*42.)*smoothstep(.80,.87,p)*smoothstep(1.,.92,p),dY=N*(io((p-.11)/.7)-io((p-.13)/.7));q0.x+=w*u*9.*(noise(vec2(T*19.,2.))-.5);vec3 x=vec3(0.);
 for(int i=0;i<6;i++){float s=q0.y+(Y+((float(i)+j)/6.-.5)*dY*.35)*P,f=floor(s/P+.5);vec2 q=vec2(q0.x,s-f*P);float d=sbox(q,R*.5,34.*u*w);vec3 y=vec3(.012,.008,.006);
  if(d<.75){vec2 a=uv(q-J);y=f<N*.5?A(clamp(a,0.,1.)):B(clamp(a,0.,1.));}else{float X=abs(q.x)-R.x*.5-78.*u,h=sbox(vec2(X,(fract(s/P*6.)-.5)*P/6.),vec2(34.,46.)*u,13.*u);y+=vec3(1.6,1.45,1.2)*(1.-smoothstep(-1.,1.,h))+vec3(.2,.1,.04)*exp(-max(h,0.)/(16.*u));}x+=y;}
 x/=6.;x*=1.+w*(.16*(noise(vec2(T*31.,7.))-.5)+.5*bell(p-.47,.12));float sc=h11(floor((v.x+floor(T*24.)*.137)*R.x/3.));return x+w*.22*step(.9965,sc)*vec3(1.,.93,.8);}`,
  /* The two scenes are two sides of a turning block. For two sides of one thing; not for a story that flows on. k: x, y (which way it turns), light .7 */
  cube:
    AT
    + `vec3 tr(vec2 v){bool h=abs(k[0])>=abs(k[1]);vec2 J=aa(),q=px(v)+J,S=h?R:R.yx;float g=h?sign(k[0]):sign(k[1]);if(!h)q=q.yx;q.x*=g;float a=p*1.5707963,l=S.x*.5,F=1.55*max(S.x,S.y),z0=l*(sin(a)+cos(a)-1.)+.16*S.x*sin(p*3.14159);
 vec3 o=vec3(0.,0.,F),d=vec3(q,-F),x;float best=1e9,id=-1.,U=0.,V=0.,li=1.;for(int i=0;i<2;i++){float t=i==0?-a:1.5707963-a;vec3 n=vec3(sin(t),0.,cos(t)),r=vec3(cos(t),0.,-sin(t)),C=vec3(0.,0.,-l-z0)+n*l;float dn=dot(d,n);if(dn>=0.)continue;float s=dot(C-o,n)/dn;vec3 P=o+d*s-C;float A0=dot(P,r);if(s>0.&&s<best&&abs(A0)<=l+.6&&abs(P.y)<=S.y*.5+.6){best=s;id=float(i);U=A0;V=P.y;li=1.-k[2]*(1.-n.z*n.z)+k[2]*.35*max(n.x,0.)*n.z;}}
 if(id>=0.){vec2 e=vec2(U*g,V);if(!h)e=e.yx;vec2 w=clamp(uv(e-J),0.,1.);return (id<.5?A(w):B(w))*shade(li)*max(li,1.);}
 x=vec3(0.);for(int i=0;i<6;i++){vec2 w=v+wide(v,i)*.5;x+=mix(Am(w),Bm(w),p);}return x/6.*.22;}`,
  /* A bar of light crosses, and what it has passed is the next scene. For a result or a before and after with the same layout; not between unrelated pictures. c: light. k: turn 0, light 1, width 7, reach 170 */
  scan:
    AT
    + `vec3 tr(vec2 v){float U=min(R.x,R.y)/1080.;vec2 q=rot(k[0])*(px(v)+aa())/U;float E=.5*(R.x*abs(cos(k[0]))+R.y*abs(sin(k[0])))/U+.45*k[3],d=q.x-mix(-E,E,p),w=smoothstep(0.,.08,p)*smoothstep(1.,.92,p),a=abs(d),b=exp(-a/60.)*w*9.*U/R.x;
 float n=.78+.30*gn(vec3(q.y/210.,T*3.,1.))+.16*gn(vec3(q.y/47.,T*5.,4.));vec2 g=floor(q/19.),h=h22(g+7.),f=fract(q/19.)-.5-(h-.5)*.7;float dust=step(.80,h21(g+3.))*exp(-dot(f,f)*(90.+300.*h.x))*exp(-a/(.75*k[3]))*(.5+.5*sin(T*9.+h.y*40.));
 vec2 s=vec2(cos(k[0]),-sin(k[0]))*b;vec3 y=d>0.?A(v-s):B(v+s),l=L(c[0])*k[1]*w;y*=1.+l*n*(d>0.?3.2*exp(-a/(.42*k[3])):.85*exp(-a/k[3]));
 return y+l*(n*(11.*bell(d,k[2])+1.3*exp(-a/(3.2*k[2]))*vec3(.9,.95,1.)+.16*exp(-a/(.3*k[3])))+2.2*dust);}`,
  /* A glowing edge eats the picture and chars what lies ahead of it. For endings and danger; not for a friendly brand. c: tint of the fire (white keeps it natural). k: roughness 1, light 1, char 1, x -.6, y 1 (the side it starts on; 0 0 is from the inside) */
  burn:
    AT
    + BLOT
    + `vec3 tr(vec2 v){float U=min(R.x,R.y)/1080.;vec2 q=px(v)+aa(),u=q/U,from=vec2(k[3],k[4]);float r=p*(all0(from)+70.+80.*k[0])-30.-30.*k[0],D=spots(rough(u,k[0]),from)-r+7.*(noise(u/4.5)-.5),w=smoothstep(0.,.03,p)*smoothstep(1.,.94,p),fl=.62+.76*noise(vec3(u/40.,T*6.));vec3 F=L(c[0])*k[1]*w;
 if(D<0.)return B(v)*(1.-.60*w*exp(D/24.))+F*fl*vec3(1.,.27,.04)*(1.5*exp(D/3.)+.085*exp(D/80.));
 float ch=D/(58.*max(k[2],.05))+.62*(noise(u/21.)-.5)+.34*(noise(u/6.)-.5),h=exp(-D/8.5),vein=pow(1.-abs(2.*noise(u/13.+vec2(0.,T*.3))-1.),5.);vec3 x=A(v)*mix(vec3(1.),vec3(1.,.74,.48),.75*w*exp(-D/(105.*max(k[2],.05))))*mix(1.,smoothstep(.10,1.35,ch),w);
 x+=F*fl*(vec3(1.,.80,.42)*10.*h*h*h*h+vec3(1.,.25,.03)*3.*pow(h,1.6)+vec3(.8,.055,.008)*(.75*exp(-D/24.)+1.1*vein*exp(-D/30.))+vec3(1.,.30,.05)*.05*exp(-D/130.));
 float s=0.;for(int i=0;i<3;i++){float f=float(i),z=34.+24.*f;vec2 g=u/z+vec2(.42*sin(T*2.3+u.y/110.+f*2.),T*(4.6+2.2*f)),c0=floor(g),m=h22(c0+11.*f);vec2 e=fract(g)-.25-.5*m;s+=step(.84,h21(c0+5.*f))*exp(-dot(e,e)*z*z/(1.6+3.2*m.x))*(.35+.65*sin(T*14.+m.y*50.));}return x+F*vec3(1.,.40,.09)*7.*max(s,0.)*exp(-max(D-6.,0.)/120.);}`,
  /* Ink drops on the picture and spreads; the next scene comes up inside it. For something handmade or poetic; not for speed. c: ink. k: roughness 1, how far the ink runs ahead 95, x 0, y 0 (the side it starts on; 0 0 is from the inside) */
  ink:
    AT
    + BLOT
    + `vec3 tr(vec2 v){float U=min(R.x,R.y)/1080.;vec2 q=px(v)+aa(),u=q/U,from=vec2(k[2],k[3]);float lag=k[1]*(.45+.9*noise(u/140.+5.))*smoothstep(0.,.25,p)*smoothstep(1.,.80,p)+6.,f=spots(rough(u,k[0]*1.15),from),D=f-(p*(all0(from)+k[1]+45.)-26.),E=D+lag+(1.-smoothstep(0.,.3,p))*40.,w=smoothstep(1.,.9,p);
 float fe=noise(u/5.)*.65+noise(u/2.2)*.35,a=1.-smoothstep(-1.5,1.5+11.*fe*fe,D),b=1.-smoothstep(-2.,2.+22.*fe*fe,E);vec3 A0=A(v)*(1.-.30*w*exp(-max(D,0.)/24.)*(.4+fe)),I=L(c[0])*(.62+.55*noise(u/120.+3.)+.5*exp(min(D,0.)/9.));vec3 y=B(v);float s=exp(min(E,0.)/30.)*w;
 y*=mix(vec3(1.),(.30+.70*L(c[0])/(max(max(L(c[0]).r,L(c[0]).g),L(c[0]).b)+.02))*(.62+.5*fe),s*.85);y*=1.-.10*w*exp(-pow((E+46.)/12.,2.))*fe;return mix(mix(A0,I,a),y,b);}`,
  /* Drops of clear liquid swell and run together with the next scene inside. For drinks, care and soft brands; not over small text, which the rims bend. k: drops 7, rim 46, melt 110, colour split .5 */
  liquid:
    AT
    + `float fld(vec2 q){float d=1e4,far=length(R)*.5;for(int i=0;i<12;i++){if(float(i)>=k[0])break;float f=float(i);vec2 h=h22(vec2(f*2.3,8.1)),o=(h-.5)*R*.95;if(i==0)o=vec2(0.);float t0=.42*f/max(k[0]-1.,1.),e=clamp((p-t0)/(1.-t0),0.,1.),r=(e*e*(.55+.6*e))*far*1.06-6.;o+=14.*vec2(sin(T*2.1+f*2.),cos(T*1.7+f*3.));float a=atan(q.y-o.y,q.x-o.x);r*=1.+.05*sin(a*3.+T*3.+f)*(1.-e);d=smin(d,length(q-o)-r,k[2]);}return d;}
vec3 tr(vec2 v){vec2 q=px(v)+aa();float d=fld(q);d=mix(d,-999.,smoothstep(.93,1.,p));vec2 n=vec2(fld(q+vec2(1.5,0.))-fld(q-vec2(1.5,0.)),fld(q+vec2(0.,1.5))-fld(q-vec2(0.,1.5)));n/=max(length(n),1e-4);float w=smoothstep(0.,.08,p);
 if(d>0.)return Am(v+vec2(n.x,-n.y)*(-10.*exp(-d/26.)*w)/R)*(1.-.42*w*exp(-d/30.));float b=clamp(1.+d/k[1],0.,1.),l=dot(n,normalize(vec2(-.5,-.86)));b=b*b*b;vec3 x;for(int j=0;j<3;j++){float e=1.+(float(j)-1.)*k[3]*.3;x[j]=Bm(uv(px(v)-n*b*k[1]*1.35*e))[j];}
 return x*(1.-.16*b)+w*(vec3(1.)*(pow(max(l,0.),4.)*b*.95+pow(max(-l,0.),5.)*b*.45)+.5*bell(d+2.2,1.6)*(.3+.7*abs(l)));}`,
  /* The picture is paper: it tears from one edge to the other and the halves are pulled away. For a break with the old, print, comedy; not for a gentle change. k: turn .16, roughness 1, shadow .6 */
  tear:
    AT
    + `float g1(float s,float o){return gn(vec3(s,o,.5));}
vec3 tr(vec2 v){vec2 J=aa(),q=px(v)+J,u=rot(k[0])*q;float ca=abs(cos(k[0])),sa=abs(sin(k[0])),Ly=.5*(R.y*ca+R.x*sa),Lx=.5*(R.x*ca+R.y*sa),t=clamp(p-(u.y+Ly)/(2.*Ly)*.42,0.,1.)/.58,X=(Lx+90.)*1.04*pow(t,2.3),o=smoothstep(0.,.05,t);
 float e=k[1]*(46.*g1(u.y/300.,1.)+17.*g1(u.y/74.,2.)+6.*g1(u.y/21.,3.)+2.2*noise(vec2(u.y/3.1,4.))),wl=o*k[1]*(9.+34.*noise(vec2(u.y/60.,9.))+7.*noise(vec2(u.y/9.,2.))),wr=o*k[1]*(3.+10.*noise(vec2(u.y/44.,5.)));
 float l=u.x+X,r=u.x-X,dl=l-e,dr=e-r;bool L0=dl<=0.,R0=dr<0.;if(!L0&&!R0){float s=min(dl/1.,dr/1.),sh=max(exp(-dl/(30.+X*.10)),exp(-dr/(30.+X*.10)));return B(v)*(1.-k[2]*sh*o*smoothstep(1.,.75,t));}
 float d=L0?-dl:-dr,wd=L0?wl:wr;vec2 a=uv(rot(-k[0])*vec2(L0?l:r,u.y)-J);vec3 y=Am(a);float fib=.86+.16*noise(vec2(d/2.3,u.y/2.3))+.12*noise(q/1.7);vec3 paper=L(vec3(.965,.955,.935))*fib*(.72+.28*smoothstep(0.,.8,d/max(wd,.5)));
 y*=1.-o*(.34*exp(-max(d-wd,0.)/150.)-.30*exp(-max(d-wd,0.)/34.));return mix(paper,y,max(1.-o,smoothstep(wd-.8,wd+.8+1.6*noise(q/2.1),d)));}`,
  /* Bands of colour chase each other across, and the next scene comes with the last one. For brand films, in the brand's colours; not between realistic pictures. c: up to three colours. k: x, y (direction), lag .16, wave 1, bands 3 */
  flood:
    AT
    + `vec3 tr(vec2 v){bool h=abs(k[0])>=abs(k[1]);float g=h?sign(k[0]):sign(k[1]);vec2 J=aa(),q=px(v)+J;if(!h)q=q.yx;q.x*=g;vec2 S=h?R:R.yx;float u=q.y/S.y,n=clamp(floor(k[4]),1.,3.),tot=1.+k[2]*n,E=S.x*.5,m=S.x*k[3];vec3 x;float eA=io(p*tot),eB=io(p*tot-k[2]*n);
 vec2 sa=vec2(-eA*.10*g,0.),sb=vec2((1.-eB)*.24*g,0.);if(!h){sa=-sa.yx;sb=-sb.yx;}x=Am(v+sa);float P=0.;
 for(int i=0;i<4;i++){float f=float(i);if(f>n)break;float e=io(p*tot-k[2]*f),a=sin(e*3.14159),s=mix(-E-m*.16,E+m*.16,e)+a*m*(.055*sin(u*7.4+T*5.+f*1.9)+.028*sin(u*15.6-T*7.4+f)+.05*cos(u*3.14159));float d=s-q.x;if(d>0.){vec3 y=f>n-.5?Bm(v+sb):L(c[i])*(i>0&&c[i]==c[i-1]?1.-.22*f:1.);x=y;P=0.;}else P=max(P,exp(d/70.)*a);}
 return x*(1.-.22*P);}`,
  /* A ball of glass rolls across and leaves the next scene behind it. For a closer or better look at the same thing; not for a hard beat. k: x, y (direction), size .6 (of the frame's other side), colour split .5 */
  lens:
    AT
    + `vec3 tr(vec2 v){bool h=abs(k[0])>=abs(k[1]);float g=h?sign(k[0]):sign(k[1]);vec2 J=aa(),q=px(v)+J;if(!h)q=q.yx;q.x*=g;vec2 S=h?R:R.yx;float r=k[2]*S.y,X=mix(-S.x*.5-r-30.,S.x*.5+r+30.,p),w=smoothstep(0.,.05,p)*smoothstep(1.,.95,p);vec2 a=q-vec2(X,0.);float d=length(a);
#define TO(z) (h?vec2((z).x*g,(z).y):vec2((z).y,(z).x*g))
 if(d>r){if(a.x<0.)return B(v)*(1.-.30*w*exp(-(d-r)/60.));return A(v)*(1.-.42*w*exp(-(d-r)/70.))*(1.+.35*w*exp(-(d-r)/26.)*max(dot(a/d,normalize(vec2(.5,.8))),0.));}
 float z=d/r,b=pow(z,5.);vec2 n=a/max(d,1.);vec3 x;for(int j=0;j<3;j++)x[j]=Bm(uv(TO(vec2(X,0.)+a*mix(.80,1.,z*z)-n*b*r*.5*(1.+(float(j)-1.)*k[3]*.16))))[j];
 float l=dot(n,normalize(vec2(-.55,-.83))),f=pow(z,7.);vec2 s=(a/r-vec2(-.42,-.52));float hi=exp(-dot(s*vec2(1.,1.6),s*vec2(1.,1.6))*26.);x*=1.-.42*pow(z,9.);return x+vec3(1.)*(.9*hi+f*(1.1*pow(max(l,0.),3.)+.6*pow(max(-l,0.),4.)))+.9*bell(d-r+2.5,2.2);}`,
  /* Upright bars turn like a billboard, one after another. For signs, cities, a new offer; not while there is text to read. k: bars 12, x 1, y 0 (the way it runs), spread .55 */
  slats:
    AT
    + FIELD
    + `vec3 tr(vec2 v){float n=max(k[0],1.);return field(v,abs(k[1])>=abs(k[2])?vec2(n,1.):vec2(1.,n),1.,vec2(k[1],k[2]),k[3],0.,.1);}`,
  /* The picture is a wall of cards that flip over in a wave. For many things at once, as in a team or a catalogue; not for one quiet object. k: cards across 10, x 1, y .6 (the way it runs; 0 0 is from the middle out), spread 1.3, lift .7 */
  tiles:
    AT
    + FIELD
    + `vec3 tr(vec2 v){float n=max(k[0],1.),c=max(R.x,R.y)/n;return field(v,max(floor(R/c+.5),1.),.07,vec2(k[1],k[2]),k[3],.12,k[4]);}`,
  /* The picture is a field of solid cubes that lift and turn to their next side. For the loudest moment; not on a short beat. k: cubes across 14, x 0, y 0 (the way it runs; 0 0 is from the middle out), spread .7, lift 1 */
  blocks:
    AT
    + FIELD
    + `vec3 tr(vec2 v){float n=max(k[0],1.),c=max(R.x,R.y)/n;return field(v,max(floor(R/c+.5),1.),1.,vec2(k[1],k[2]),k[3],.12,k[4]);}`,
  /* The picture is a pane of glass: it cracks from one point, holds, and the pieces fall. For a blow, with its sound on the first frame; not in a calm film. k: x, y, light 1, how far they are thrown 1 */
  shatter:
    AT
    + `vec2 shard(float i,vec2 o,float far){float j=i<4.?0.:i<11.?1.:i<20.?2.:i<30.?3.:4.,n=j<.5?4.:j<1.5?7.:j<2.5?9.:j<3.5?10.:7.,b=j<.5?0.:j<1.5?4.:j<2.5?11.:j<3.5?20.:30.;vec2 h=h22(vec2(i,3.7))-.5;float a=((i-b)+.5*j+h.x*.62)/n*6.2831853,r=j<.5?.045:j<1.5?.15:j<2.5?.36:j<3.5?.66:1.02;return o+far*r*(1.+h.y*.34)*vec2(cos(a),sin(a));}
vec3 tr(vec2 v){vec2 J=aa(),q=px(v)+J,o=vec2(k[0],k[1]);float far=.5*length(R)+length(o)*.6,U=min(R.x,R.y)/1080.,F=1.5*max(R.x,R.y),best=1e9,E0=0.,id=-1.,run=far*1.25*pow(clamp(p/.11,0.,1.),.8);vec2 hit=vec2(0.),c0=hit;vec3 N=vec3(0.,0.,1.);
 for(int i=0;i<37;i++){float f=float(i);vec2 s=shard(f,o,far),dir=s-o;float L0=length(dir)/far;vec3 h=vec3(h22(vec2(f,9.1)),h11(f*1.7+.3));float d0=.15+.20*L0+.13*h.x,t=clamp((p-d0)/(1.-d0),0.,1.),g=t*t;
  float tilt=smoothstep(0.,.14,p)*(1.-L0*.5),ang=(.035*tilt+t*(.9+4.4*h.y)*(.6+t))*(h.z<.5?-1.:1.);vec3 ax=normalize(vec3(h22(vec2(f,2.3))-.5,(h.x-.5)*.35)+1e-3);
  vec3 C=vec3(s+normalize(dir+1e-3)*k[3]*U*(5.*smoothstep(0.,.12,p)*(1.-L0*.6)+170.*t*(1.-.3*t))+vec2(0.,(1.75*R.y+240.*U)*g*(1.+.25*h.y)),k[3]*U*(260.+520.*h.z)*t*(1.-.6*t));
  float c=cos(ang),sn=sin(ang);vec3 n=vec3(ax.z*ax.x*(1.-c)+ax.y*sn,ax.z*ax.y*(1.-c)-ax.x*sn,c+ax.z*ax.z*(1.-c)),e=vec3(q,-F),P0=vec3(0.,0.,F);float dn=dot(e,n);if(abs(dn)<1e-4)continue;float w=dot(C-P0,n)/dn;if(w<=0.||w>=best)continue;
  vec3 P=P0+e*w-C;P=P*c-cross(ax,P)*sn+ax*dot(ax,P)*(1.-c);vec2 l=P.xy+s;float rb=far*(.14+.42*L0);if(dot(P.xy,P.xy)>rb*rb)continue;float ed=1e5;for(int j=0;j<37;j++){if(j==i)continue;vec2 z=shard(float(j),o,far),y=z-s;ed=min(ed,.5*length(y)-dot(P.xy,y)/length(y));if(ed<0.)break;}
  if(ed<0.||abs(l.x)>R.x*.5+1.||abs(l.y)>R.y*.5+1.)continue;best=w;id=f;hit=l;c0=s;E0=ed;N=n*sign(-dn);}
 if(id<0.)return B(v);float on=smoothstep(run,run-90.*U,length(hit-o)),mv=smoothstep(0.,.12,1.-N.z),b=exp(-E0/(9.*U));vec3 x=Am(uv(hit+N.xy*26.*U*on-J));
 float sp=exp(-pow(dot(hit-c0,vec2(.8,.6))/(75.*U)-(N.x+N.y)*8.,2.)),li=.40+.60*max(N.z,0.);x*=mix(vec3(1.),shade(li),mv);return x+k[2]*on*(vec3(.80,.95,1.)*(exp(-E0/(1.3*U))*(.5+.5*h11(id+.5))+.16*b)+sp*mv*(.30+.55*luma(x)));}`,
  /* Upright strips run up and down past each other at different depths, with light on their edges. For technology and effects reels; not over a face or a logo. c: light. k: strips 9, spread .35, depth .16, light 1 */
  plates:
    AT
    + `vec3 tr(vec2 v){vec2 J=aa(),q=px(v)+J;float n=max(k[0],1.),W=R.x/n,F=1.5*max(R.x,R.y),c0=floor(q.x/W+n*.5),best=-1.,id=0.,U=min(R.x,R.y)/1080.;vec2 hit=vec2(0.);float w0=0.,sh=0.,hz=0.;
 for(int i=-2;i<3;i++){float c=c0+float(i);if(c<0.||c>=n)continue;float h=h11(c+.7),d=abs((c+.5)/n-.5)*2.,t=io(p*(1.+k[1])-k[1]*(.75*d+.25*h)),w=sin(t*3.14159265),z=k[2]*R.x*w*(.25+.75*h),s=(F-z)/F,X=(q.x-((c+.5)/n-.5)*R.x)*s,e=W*.5-abs(X);
  if(e<0.){if(z>hz)sh=max(sh,exp(e/(26.*U+.22*z))*min(z/(60.*U),1.));continue;}if(z>=best){if(best>=0.&&best<z)sh=0.;best=z;id=c;hit=vec2(((c+.5)/n-.5)*R.x+X,q.y*s+(mod(c,2.)<.5?1.:-1.)*t*R.y);w0=w;hz=z;}}
 for(int i=-2;i<3;i++){float c=c0+float(i);if(c<0.||c>=n||c==id)continue;float h=h11(c+.7),d=abs((c+.5)/n-.5)*2.,t=io(p*(1.+k[1])-k[1]*(.75*d+.25*h)),w=sin(t*3.14159265),z=k[2]*R.x*w*(.25+.75*h),e=W*.5-abs((q.x-((c+.5)/n-.5)*R.x)*(F-z)/F);if(z>best)sh=max(sh,exp(e/(20.*U+.20*z))*min((z-best)/(70.*U),1.));}
 float up=mod(id,2.)<.5?1.:-1.,y=hit.y*up-R.y*.5;bool nx=y>0.;vec2 P=vec2(hit.x,nx?hit.y-up*R.y:hit.y),w=uv(P-J);vec3 x=nx?B(clamp(w,0.,1.)):A(clamp(w,0.,1.));float e=W*.5-abs(hit.x-((id+.5)/n-.5)*R.x);
 x*=shade((1.-.62*sh)*(1.-.22*w0*(1.-best/(k[2]*R.x+1.))));return x+L(c[0])*k[3]*w0*(1.5*exp(-e/(1.6*U))+.16*exp(-e/(22.*U))+.9*exp(-abs(y)/(2.*U))+.12*exp(-abs(y)/(40.*U)));}`,
  /* Two doors swing open and light from the next scene falls through. For an arrival or a launch; not into a scene darker than this one. k: x 1, y 0 (0 1 opens up and down), light 1, thickness 34 */
  doors:
    AT
    + `vec3 tr(vec2 v){bool h=abs(k[0])>=abs(k[1]);vec2 J=aa(),q=px(v)+J,S=h?R:R.yx;if(!h)q=q.yx;float U=min(R.x,R.y)/1080.,F=1.45*max(R.x,R.y),a=atan(F,S.x*.5)*1.03*p,sd=q.x<0.?-1.:1.,X=abs(q.x),H=S.x*.5,ca=cos(a),sa=sin(a),w=smoothstep(0.,.05,p);
 float gap=H*(1.-ca),t=(F*ca-H*sa)/(F*ca-X*sa),s=1e5,z;vec3 g=vec3(0.);for(int i=0;i<4;i++)g+=Bm(v+wide(v,i)*.34)/4.;g=g*.75+.25*max(max(g.r,g.g),g.b);
 vec3 x;bool on=false;if(ca>1e-3||X>H){z=F*(1.-t);s=ca>.2?(H-X*t)/ca:z/max(sa,1e-3);on=t>0.&&t<=1.0001&&s>=-.5&&s<=H;}
 if(on){vec2 c=vec2(sd*(H-s),q.y*t);if(!h)c=c.yx;x=A(clamp(uv(c-J),0.,1.));float d=H-s;x*=shade(1.-(.80*smoothstep(.0,1.1,a))*(.55+.45*s/H));x+=g*k[2]*w*(1.1*exp(-d/(4.*U))+.30*exp(-d/(60.*U+gap*.25))*(1.-.6*p));return x;}
 vec2 fr=vec2(H-H*ca,H*sa),bk=fr+vec2(sa,ca)*vec2(1.,-1.)*k[3]*U;float xa=fr.x*F/(F-fr.y),xb=bk.x*F/(F-bk.y);if(X<max(xa,xb)&&X>min(xa,xb)&&a<1.5){float m=clamp((X-min(xa,xb))/max(max(xa,xb)-min(xa,xb),1e-3),0.,1.);return g*k[2]*(.35+.9*m)*w+A(v)*.04;}
 vec3 y=Bm(.5+(v-.5)/(1.+.10*(1.-smoothstep(0.,1.,p))*(1.-p)));return y*(1.-.35*exp(-max(xa-X,0.)/(70.*U))*(1.-p))+g*k[2]*.5*(1.-p)*(1.-p);}`,
  /* The page folds over its middle, and the next scene is printed on its back. For print, cards and steps; not when the subject sits on the fold. k: x -1, y 0 (the way it folds), shadow .6 */
  fold:
    AT
    + `vec3 tr(vec2 v){bool h=abs(k[0])>=abs(k[1]);float g=(h?k[0]:k[1])<0.?1.:-1.,U=min(R.x,R.y)/1080.;vec2 J=aa(),q=px(v)+J,S=h?R:R.yx;if(!h)q=q.yx;q.x*=g;float F=1.5*max(R.x,R.y),a=p*3.14159265,H=S.x*.5,best=1e9,s0=0.;vec2 hit=vec2(0.);float an=0.;
 float x0=0.,z0=0.,sgm=H/8.,sn=sin(a);for(int i=0;i<8;i++){float f=(float(i)+.5)/8.,b=a-.42*sn*(f*2.-1.),cb=cos(b),sb=sin(b),x1=x0+cb*sgm,z1=z0+sb*sgm;float dn=q.x*sb+F*cb;
  if(abs(dn)>1e-3){float t=(F*cb-z0*cb+x0*sb)/dn,X=q.x*t,z=F*(1.-t),u=(X-x0)*cb+(z-z0)*sb;if(t>0.&&t<best&&u>=-.6&&u<=sgm+.6&&abs(q.y*t)<=S.y*.5+.6){best=t;s0=float(i)*sgm+u;hit=vec2(s0,q.y*t);an=b;}}x0=x1;z0=z1;}
#define TO(z) (h?vec2((z).x*g,(z).y):vec2((z).y,(z).x*g))
 float tip=x0*F/max(F-z0,1.),w=smoothstep(0.,.04,p)*smoothstep(1.,.96,p);if(best<1e8){an=a-.42*sn*(2.*hit.x/H-1.);float nz=cos(an)*F/length(vec3(q,F))+sin(an)*(-q.x)/length(vec3(q,F));bool fr=cos(an)*F+sin(an)*q.x>0.;vec2 P=vec2(fr?hit.x:-hit.x,hit.y);
  vec3 x=fr?A(clamp(uv(TO(P)-J),0.,1.)):B(clamp(uv(TO(P)-J),0.,1.));float l=mix(1.,fr?.42+.58*max(nz,0.):.50+.50*max(-nz,0.),w)*(1.-.22*sn*exp(-hit.x/(60.*U)));return x*shade(l)+(x*.6+.03)*w*bell(an-1.95,.22)*(fr?0.:1.);}
 vec3 y=q.x>0.?B(v):A(v);float d=max(q.x>0.?q.x-max(tip,0.):min(tip,0.)-q.x,0.);float sh=q.x>0.?(1.-smoothstep(0.,1.,p*1.7))*(.55+.45*exp(-d/(200.*U))):smoothstep(.35,.95,p)*exp(-d/(140.*U));return y*shade(1.-k[2]*w*sh)*(1.-.22*sn*exp(-abs(q.x)/(60.*U)));}`,
  /* The picture breaks: a few big rectangles jump, one shows big pixels, one is smeared, each state held. For products cut to a beat, also more than once; not in a soft film. k: states 4, rectangles 3, jump .14 */
  slices:
    AT
    + `vec3 tr(vec2 v){float n=max(floor(k[0]),2.),s=min(floor(floor(p*15.+.5)/15.*n+.001),n-1.),N=floor(k[1]+.5);bool nx=s>=ceil(n*.5);vec2 w=v,q=vec2(v.x,1.-v.y);float how=0.;bool b=nx;
 for(int i=0;i<6;i++){float f=float(i);if(f>=N)break;vec2 h=h22(vec2(s*3.1+f,1.7)),z=f<.5?vec2(.37,.44):vec2(.10+.32*h.y,.07+.24*h.x),o=vec2((1.-z.x)*mix(.12,.88,h22(vec2(f+5.,s*1.3)).x),(1.-z.y)*mix(.1,.9,h22(vec2(s*2.7,f+8.)).y));
  if(q.x<o.x||q.x>o.x+z.x||q.y<o.y||q.y>o.y+z.y)continue;vec2 m=(h22(vec2(f*2.+1.,s+4.))-.5);m/=max(abs(m.x),abs(m.y));bool ho=h.x<.5;w=v+vec2(ho?m.x:m.x*.25,ho?m.y*.15:m.y)*k[2]*(f<.5?1.:1.4);b=f<.5?nx:h.y<.5;how=s==0.&&f>.5&&f<1.5?1.:s==1.&&f>.5&&f<1.5?2.:0.;}
 if(how==1.){vec2 c=R/vec2(R.x>R.y?22.:12.,R.x>R.y?12.:22.),e=fract(vec2(.7548777,.5698403)*(seed+.5));w=(floor(w*R/c)+e)*c/R;}vec3 x=vec3(0.);if(how==2.){float j=jit(v);for(int i=0;i<10;i++){float e=((float(i)+j)/10.-.5)*.10;x+=nx?Bm(w+vec2(e,0.)):Am(w+vec2(e,0.));}return x*.1;}return b?Bm(w):Am(w);}`,
  /* Three cuts of light through the middle, then the six wedges fly apart. For action, on three hits; not without sound. c: light. k: x, y, turn -.42, light 1, time of the last cut .42 */
  slash:
    AT
    + `vec3 tr(vec2 v){vec2 J=aa(),q=px(v)+J-vec2(k[0],k[1]);float U=min(R.x,R.y)/1080.,far=.5*length(R)+length(vec2(k[0],k[1])),t3=k[4],lit=0.;vec2 o=vec2(0.);float e=max(p-t3-.10,0.)/(.90-t3),D=(e*e*(1.35-.35*e))*far*1.5+min(max(p-t3-.06,0.)*400.,10.)*U*step(t3,p);
 for(int i=0;i<3;i++){float f=float(i),a=k[2]+f*1.0471976,t0=i==0?0.:i==1?t3*.38:t3,t=(p-t0);vec2 d=vec2(cos(a),sin(a)),nn=vec2(-d.y,d.x);float run=clamp(t/.05,0.,1.),on=step(0.,t),s=dot(q,nn),l=dot(q,d)*(i==1?-1.:1.),w=U*(3.+min(t*70.,8.))*smoothstep(-far,-far*.4,mix(-far,far*1.4,run)-l-far*.2);
  if(on<.5)continue;float ahead=step(l,mix(-far*1.05,far*1.05,run));o+=nn*sign(s)*4.*U*ahead*(1.-step(t3+.06,p));lit+=ahead*(exp(-pow(s/w,2.)*2.)*2.6+.5*exp(-abs(s)/(16.*U)))*(1.-smoothstep(t3+.05,t3+.13,p))*(.55+.45*exp(-t*14.));}
 vec3 x;if(p<t3+.06)x=Am(uv(q-o+vec2(k[0],k[1])-J));else{float a=atan(q.y,q.x)-k[2];x=B(v);float sh=0.,ed=1e5;bool hit=false;
  for(int i=0;i<6;i++){float b=k[2]+(float(i)+.5)*1.0471976;vec2 d=vec2(cos(b),sin(b)),z=q-d*(D+4.*U);float dist=dot(z,d)*.5-abs(dot(z,vec2(-d.y,d.x)))*.8660254;if(dist>0.){x=Am(uv(z+vec2(k[0],k[1])-J))*(1.-.35*e);ed=dist;hit=true;break;}sh=max(sh,exp(dist/(26.*U+D*.12)));}
  if(!hit)x*=1.-.45*sh*(1.-e*e);else x+=L(c[0])*k[3]*(1.2*exp(-ed/(1.8*U))+.12*exp(-ed/(20.*U)))*(1.-e);}
 return x+L(c[0])*k[3]*lit;}`,
  /* The picture falls into bigger and bigger pixels, held a few frames each, and comes out as the next scene. For games and data; not next to soft physical moves. k: biggest pixel 120, steps 4 */
  mosaic:
    AT
    + `vec3 tr(vec2 v){float n=max(floor(k[1]),1.),P=floor(p*36.+.5)/36.,e=1.-abs(2.*P-1.),s=min(floor(e*(n+1.)+.001),n),z=k[0]*min(R.x,R.y)/1080.*pow(2.,s-n);if(s<1.)return P<.5?A(v):B(v);vec2 q=px(v),c=floor(q/z),j=fract(vec2(.7548777,.5698403)*(seed+.5));vec2 w=clamp(uv((c+j)*z),0.,1.);
 float h=h21(c+31.*s),m=(P-.5)*(n+1.)+.5;bool b=s>n-.5?h<m:P>.5;vec2 f=(fract(q/z)-.5)*z,g=z*.5-abs(f);float ed=1.-smoothstep(0.,2.2*min(R.x,R.y)/1080.,min(g.x,g.y));return (b?B(w):A(w))*(1.+(.10*(h11(h+.5)-.5))*(s/n))*(1.-.10*ed*(s/n));}`,
  /* A digital fault: slabs jump sideways, colours come apart, pieces of the next scene break through. For failure and night; not for a product that must look reliable. k: strength 1, pieces 1 */
  glitch:
    AT
    + `vec3 tr(vec2 v){float T0=floor((floor(T*60.+.5)+.5)/60.*24.),w=smoothstep(0.,.22,p)*smoothstep(1.,.78,p)*k[0],g=w*(.30+.70*h11(T0*1.7)),s=0.,far=0.;bool b=floor(p*36.+.5)>=18.;vec2 u=vec2(v.x,1.-v.y);float near=k[1]*(1.-abs(2.*p-1.));
 for(int i=0;i<5;i++){vec2 h=h22(vec2(float(i)*2.7,T0)),m=h22(vec2(T0*1.9,float(i)+4.));float z=.012+.16*h.y*h.y*h.y;if(abs(u.y-h.x)<z&&m.y<.25+.75*g){s=(m.x-.5)*(.07+.30*step(.6,h.y))*g;far=step(.55,m.y)*step(h.x*.6+.2,near+.15);}}
 for(int i=0;i<4;i++){vec2 h=h22(vec2(float(i)*3.3+20.,T0)),m=h22(vec2(T0*2.3,float(i)+14.)),z=vec2(.05+.16*m.x,.02+.09*m.y*m.y);vec2 e=abs(u-h);if(e.x<z.x&&e.y<z.y&&h11(T0+float(i)*7.)<near*1.15){far=1.;s+=(m.y-.5)*.2;}}
 if(far>.5)b=!b;float sp=(.003+.016*h11(T0*.7))*g;vec2 a=v+vec2(s,step(.88,h11(T0+.9))*g*.05);vec3 x;for(int i=0;i<3;i++){vec2 o=a+vec2((float(i)-1.)*sp*(1.+3.*step(1e-5,abs(s))),0.);x[i]=(b?Bm(o):Am(o))[i];}
 float ln=step(1.-.05*g,h21(vec2(floor(u.y*R.y/min(R.x,R.y)*216.),T0)));x=mix(x,vec3(h21(vec2(floor(u.x*R.x/min(R.x,R.y)*90.),T0+floor(u.y*216.))))*1.1,ln*.8*step(h21(vec2(floor(u.x*7.),T0)),.5));return x*(1.+.2*g*step(.80,h11(T0+.4)));}`,
  /* Small squares pop on in steps, a glowing edge runs ahead of them. For software and games; not with natural footage. c: up to three glow colours, from the squares outward. k: x 1, y .5 (the way it runs), square 46, ragged .22, glow 1 */
  pixels:
    AT
    + `vec3 hue(int i){return c[0]==c[1]&&c[1]==c[2]?L(c[0])*(i==0?vec3(1.,.82,.58):i==1?vec3(1.,.32,.045):vec3(.75,.035,.15)):L(c[i]);}
vec3 tr(vec2 v){float U=min(R.x,R.y)/1080.,z=k[2]*U;vec2 q=px(v),c0=floor(q/z),m=(c0+.5)*z,d=vec2(k[0],k[1]),D=normalize(d);float E=.5*(R.x*abs(D.x)+R.y*abs(D.y)),u=dot(m,D)/(2.*E)+.5,r=dot(m,vec2(-D.y,D.x))/(60.*U),h=h21(c0+3.),h2=h21(c0+17.);
 float wv=.5+.275*sin(r*.62+1.)+.15*sin(r*1.43+3.1)+.075*sin(r*3.1+.7),Q=floor(floor(p*48.+.5)/2.)/24.,cell=z/(2.*E),t=u+k[3]*(wv-.5)+.05*(h-.5),lo=-.36*k[3]-.02,hi=1.+.36*k[3]+.02,fr=mix(lo-cell*4.,hi+cell*1.,Q),a=(t-fr)/cell;if(a<0.)return B(v)*(1.+.5*exp(a*1.2));
 vec2 f=abs(q-m);float sz=a<.6?1.:a<1.6?.92:a<2.8?.62:.4,on=step(max(f.x,f.y),z*.5*sz)*step(a,a<2.8?9.:3.2+2.4*step(h2,.3));vec3 x=A(v);if(on<.5||a>5.6)return x;float o=step(h2,.12)*step(max(f.x,f.y),z*.5*sz-3.*U);vec3 g=a<1.1?hue(0)*1.5:a<2.8?hue(1)*1.25:hue(2);return mix(mix(x,g,k[4]),x,o);}`,
  /* Dots of the next scene grow in a wave until they meet. For print, fashion and flat colour; not between two busy pictures. k: x 1, y 1 (the way it runs; 0 0 is from the middle out), dot 60, spread .65 */
  dots:
    AT
    + `vec3 tr(vec2 v){float U=min(R.x,R.y)/1080.,z=k[2]*U;vec2 J=aa(),q=px(v)+J,d=vec2(k[0],k[1]),s=vec2(1.,.8660254)*z;float best=-1e9,g=0.,r0=0.;vec2 c=vec2(0.);
 for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){float row=floor(q.y/s.y+.5)+float(j),off=mod(row,2.)*.5,co=floor(q.x/s.x-off+.5)+float(i)+off;vec2 m=vec2(co*s.x,row*s.y);float u=dot(d,d)>0.?dot(m,d)/(R.x*abs(d.x)+R.y*abs(d.y))+.5:length(m)/length(R)*2.,t=clamp((p*(1.+k[3])-k[3]*u),0.,1.),r=z*(.64*(1.-pow(1.-t,1.6)))-1.*step(t,0.);float e=r-length(q-m);if(e>best){best=e;c=m;r0=r;g=t;}}
 if(best<0.){return A(v)*(1.-.35*exp(best/(5.*U))*smoothstep(0.,.2,g)*(1.-smoothstep(.8,1.,g)));}float w=1.-smoothstep(.55,1.,g),l=dot(normalize(q-c+1e-3),normalize(vec2(-.5,-.8)));vec2 a=uv(c+(q-c)*mix(1.,.82,w)-J);return Bm(a)*(1.+w*.35*l*exp(-best/(6.*U)));}`,
  /* A window in the shape of something opens onto the next scene, waits, and grows past the frame; its cut edge is thick and lit. For a first look through a sign or a word; not when the next scene is empty there. c: edge. k: x, y, shape (0 circle, 1 star, 2 heart, 3 square, 4 hexagon, 5 eye, 6 the layer in tex, x y inside a stroke), size 330, edge 26, light 1 */
  iris:
    AT
    + `uniform sampler2D tm;
float unit(vec2 q){float s=floor(k[2]+.5);if(s<.5)return length(q)-1.;if(s<1.5){float a=mod(atan(q.x,-q.y)+.62831853,1.2566371)-.62831853;vec2 f=length(q)*vec2(cos(a),abs(sin(a)));return dot(f-vec2(1.,0.),vec2(.3955,.9185));}if(s<2.5){q.y-=.1;q.x=abs(q.x);return min((q.x+abs(q.y)-.70711)*.70711,length(q-vec2(.35355,-.35355))-.5);}if(s<3.5)return sbox(q,vec2(.84),.3);if(s<4.5){q=abs(q);return max(dot(q,vec2(.866025,.5)),q.y)-.866025;}return length(vec2(q.x,abs(q.y)+.75))-1.25;}
float win(vec2 q,float s){if(k[2]<5.5)return unit(q/s)*s;vec2 o=vec2(k[0],k[1]),w=uv(o+q*k[3]/s),e=.75/R;float m=textureLod(tm,w,0.).a,x=textureLod(tm,w+vec2(e.x,0.),0.).a-textureLod(tm,w-vec2(e.x,0.),0.).a,y=textureLod(tm,w+vec2(0.,e.y),0.).a-textureLod(tm,w-vec2(0.,e.y),0.).a;float g=length(vec2(x,y));float d=(.5-m)/max(g,.02)*1.5;d=abs(d)>8.?sign(d)*1e4:d*s/k[3];return p>.7?min(d,length(q)-length(R)*1.1*pow((p-.7)/.3,2.)):d;}
vec3 tr(vec2 v){float U=min(R.x,R.y)/1080.,s0=k[2]>5.5?k[3]:k[3]*U,f=floor(k[2]+.5),in0=f<.5?1.:f<1.5?.3955:f<2.5?.56:f<3.5?.84:f<4.5?.866:f<5.5?.5:.04;vec2 J=aa(),o=vec2(k[0],k[1]),q=px(v)+J-o;float far=.5*length(R)+length(o),pop=1.-pow(1.-min(p/.36,1.),3.),g=max(p-.24,0.)/.76,s=max(s0*pop*exp(log(max(far/in0*1.12/s0,1.))*pow(g,2.3)),.01);if(f<5.5)q=rot(.7*(1.-pop))*q;
 float d=win(q,s),th=k[4]*U*(.4+.6*pop)*(1.+1.6*g);vec2 rr=2.*wide(v,0);bool tx=f>5.5;if(d>0.){vec3 x=A(v);float near=tx?.8*step(win(q+64.*U*rr*length(rr),s),0.):exp(-d/(50.*U));return x*(1.-.35*near*pop)+L(c[0])*k[5]*(1.6*exp(-d/(2.*U))+.20*near)*pop*(1.-g*.5);}
 vec2 n=vec2(win(q+vec2(1.,0.),s)-win(q-vec2(1.,0.),s),win(q+vec2(0.,1.),s)-win(q-vec2(0.,1.),s));n/=max(length(n),1e-4);vec2 in1=th*vec2(.30,.42);float e=win(q-in1*(tx?1.5:1.),s)+(tx?0.:th*.55),dk=tx?step(0.,win(q-in1*(1.5+2.5*jit(v)),s)):exp(-max(-e,0.)/(26.*U));float z=1.+.22*(1.-p)*(1.-p);vec3 y=Bm(.5+(v-.5)/z);
 vec3 wall=L(c[0])*k[5]*(tx?.8:1.15+1.1*dot(n,vec2(.42,.90)))*(.55+.45*clamp(1.+d/th,0.,1.));y*=1.-.5*dk*(1.-g*.6);return mix(y,wall+B(v)*.1,smoothstep(-.7,.7,e));}`,
  /* A box in the picture (a card, a button) opens until it is the next scene, or the picture shrinks into one. For apps, when the box holds the next scene; not without such a box. k: x, y, w, h, radius, way 1 (opens) or -1 (shrinks) */
  card:
    AT
    + `vec3 tr(vec2 v){bool go=k[5]>=0.;float U=min(R.x,R.y)/1080.,e=go?p:1.-p;vec2 J=aa(),q=px(v)+J,c0=vec2(k[0],k[1]),b0=vec2(k[2],k[3]);float s0=sqrt(b0.x*b0.y),side=exp(mix(log(s0),log(sqrt(R.x*R.y)),e)),as=exp(mix(log(b0.x/b0.y),log(R.x/R.y),smoothstep(0.,.75,e)));
 vec2 b=side*vec2(sqrt(as),1./sqrt(as)),o=c0*(1.-e);float r=min(mix(k[4],k[4]*1.6+20.*U,smoothstep(0.,.3,e))*(1.-smoothstep(.72,1.,e)),min(b.x,b.y)*.5),d=sbox(q-o,b*.5,r),zg=pow(side/s0,.42),z=max(b.x/R.x,b.y/R.y);
 vec2 wg=uv(c0+(q-o)/zg-J),wb=uv(c0+(q-o)*b0/b-J),wc=uv((q-o)/z-J);if(d>.0){vec3 x=go?Am(wg):Bm(wg);return x*(1.-.5*e)*(1.-.34*exp(-d/(20.*U+50.*U*sin(e*3.14159)))*smoothstep(0.,.12,e));}
 float m=smoothstep(0.,1.,(e-.05)*9.-.7*(.5+.5*(q.x-o.x)/b.x+.5*(q.y-o.y)/b.y));vec3 y=go?mix(Am(wb),B(clamp(wc,0.,1.)),m):mix(Bm(wb),A(clamp(wc,0.,1.)),m);return y+.35*exp(d/(1.6*U))*smoothstep(0.,.1,e)*(1.-smoothstep(.75,1.,e));}`,
  /* The picture is squeezed into a line of light, and the line opens as the next scene. For switching off and on; not in the middle of a thought. c: light, ground. k: lying 0 or upright 1, light 1, line 5 */
  line:
    AT
    + `vec3 tr(vec2 v){bool up=k[0]>.5;vec2 J=aa(),q=px(v)+J;if(up)q=q.yx;vec2 S=up?R.yx:R;float U=min(R.x,R.y)/1080.,h=k[2]*U/S.y,t1=clamp(p/.44,0.,1.),t2=clamp((p-.54)/.46,0.,1.),a=p<.5?exp(log(h)*pow(t1,2.2)):exp(log(h)*pow(1.-t2,2.6)),nar=smoothstep(.27,.46,p)*(1.-smoothstep(.53,.68,p)),l=1.-.34*nar,hot=clamp(log(a)/log(h),0.,1.);
 vec2 w=vec2(q.x/l,q.y/a);if(up)w=w.yx;vec2 b=vec2(S.x*l,S.y*a)*.5,e=abs(q)-b;float d=max(e.x,e.y),out0=length(max(e,0.));float bright=hot*hot;vec3 G=c[1]==c[0]?vec3(.0035,.0035,.006):L(c[1]);vec3 gl=L(c[0])*k[1]*bright*(.75*exp(-out0/(14.*U))+.20*exp(-out0/(110.*U)));if(d>0.)return G+gl;
 vec3 x=p<.5?A(clamp(uv(w-J),0.,1.)):B(clamp(uv(w-J),0.,1.));return mix(x*(1.+1.4*hot),L(c[0])*k[1]*7.,smoothstep(.55,1.,hot))+gl*exp(d/(34.*U));}`,
  /* Light leaks into the camera, burns out the picture, and the next one is there when it clears. For memories, summer, music; not over flat graphics. c: tint of the light (white keeps it warm). k: strength 1, x 1, y .3 (the way it runs) */
  flare:
    AT
    + `vec3 hot(float f){return mix(mix(mix(vec3(.16,.004,.02),vec3(.95,.07,.02),smoothstep(0.,.45,f)),vec3(1.5,.42,.05),smoothstep(.35,1.05,f)),vec3(2.0,1.30,.62),smoothstep(.95,2.2,f));}
vec3 tr(vec2 v){float M=max(R.x,R.y),e=smoothstep(0.,.40,p)*smoothstep(1.,.60,p),x0=mix(-1.,1.,p);vec2 q=px(v)/M,d=normalize(vec2(k[1],k[2])+1e-4),n=vec2(-d.y,d.x),w=q+.07*vec2(gn(vec3(q*2.6,T*.9)),gn(vec3(q*2.6,T*.9+7.)));float far=.5*(abs(d.x)*R.x+abs(d.y)*R.y)/M,wide=.5*(abs(n.x)*R.x+abs(n.y)*R.y)/M,f=0.;
 for(int i=0;i<7;i++){float g=float(i);vec2 h=h22(vec2(g*3.3,5.)),m=h22(vec2(9.,g*2.1));vec2 z=w-d*(x0*(far+.25)*(.75+.7*h.x)+(h.y-.5)*far*1.5)-n*(m.x-.5)*2.2*wide;z=vec2(dot(z,d),dot(z,n));f+=(.45+.75*m.y)*exp(-(z.x*z.x+z.y*z.y*.35)/(.004+.026*h.x));}
 f*=.62+.55*fbm(vec2(dot(w,n)*3.2+4.,dot(w,d)*1.4-T*.6));float pk=exp(-pow((p-.5)/.085,2.));f=k[0]*(f*1.30*e+pk*(1.15+.5*gn(vec3(w*2.2,T))));float cov=1.-exp(-f*1.35),m=smoothstep(.47,.53,p+.05*(noise(w*3.+2.)-.5));vec3 S=mix(A(v),B(v),m);return S*(1.-.92*cov)+hot(f)*L(c[0])*cov*(.95+.25*pk);}`,
  /* The picture goes out of focus until its lights are discs, and the next one comes into focus. For a soft change of time or place; not for flat graphics without lights. k: disc 110, bright spots 1 */
  focus:
    AT
    + `vec3 tr(vec2 v){float U=min(R.x,R.y)/1080.,e=1.-abs(2.*p-1.),r=k[0]*U*e*e*(3.-2.*e),z=1.+.05*e*e;vec2 g=vec2(jit(v),jit(v+.31))*.030;vec3 a=vec3(0.),b=a;float na=0.,nb=0.;for(int i=0;i<14;i++){vec2 s=fract(vec2(.7548777,.5698403)*(seed*14.+float(i)+.5)+g);float t=s.y*6.2831853;vec2 w=.5+(v-.5)/z+sqrt(s.x)*r*vec2(cos(t),sin(t))/R;
  vec3 x=Am(w),y=Bm(w);float u=1.+k[1]*4.*e*max(luma(x)-.35,0.),o=1.+k[1]*4.*e*max(luma(y)-.9,0.);a+=x*u;b+=y*o;na+=u;nb+=o;}a/=na;b/=nb;float m=smoothstep(0.,1.,(p-.5)*4.6+.5+.35*(sqrt(luma(b))-sqrt(luma(a))));vec3 y=mix(a,b,m)*(1.+.8*m*(1.-m));return max(mix(vec3(luma(y)),y,1.+2.4*m*(1.-m)),0.);}`,
  /* Smoke rolls in, hides everything, and thins out over the next scene. For a reveal; not for a short beat. c: light on the smoke. k: thickness 1, size 1, x .25, y -1 (the way it runs) */
  smoke:
    AT
    + `float den(vec3 P){vec3 w=P+.30*vec3(gn(P*.9+3.),gn(P*.9+9.),gn(P*.9+15.));return 1.9*(.52*abs(gn(w*.9))+.30*abs(gn(w*2.1+5.))+.16*abs(gn(w*4.7+2.))+.09*abs(gn(w*10.+8.)))+.22;}
vec3 tr(vec2 v){vec2 q=px(v),d=normalize(vec2(k[2],k[3])+1e-4);float M=max(R.x,R.y),j=jit(v),far=.5*(abs(d.x)*R.x+abs(d.y)*R.y),u=dot(q,d)/far*.5+.5+.14*gn(vec3(q/M*3.,2.)),a=smoothstep(.18*u,.18*u+.29,p)*(1.-smoothstep(.51+.17*u,.83+.17*u,p));if(p<.5&&a<=0.)return A(v);if(p>=.5&&a<=0.)return B(v);
 vec3 amb=vec3(0.),C=amb;for(int i=0;i<4;i++){vec2 w=v+wide(v,i)*.45;amb+=mix(Am(w),Bm(w),smoothstep(.2,.8,p))*.25;}amb=max(mix(vec3(luma(amb)),amb,1.5),0.);
 float Tr=1.,thr=mix(1.12,.60,a),deep=smoothstep(.70,1.,a);for(int i=0;i<3;i++){float z=(float(i)+j)/3.;vec3 P=vec3(q/M*4.2/k[1]*(1.-.18*z)-d*(T*.42+p*1.3),z*1.5+T*.24);float n=den(P),r=k[0]*max(n-thr,0.)*9.;if(r<.002)continue;
  float s=max(den(P+vec3(-.17,-.26,-.20))-thr,0.),sun=exp(-s*4.4),dip=mix(.34,1.,smoothstep(thr-.12,thr+.40,n)),t=exp(-r);C+=Tr*(1.-t)*dip*(L(c[0])*(sun*.98+.05)*mix(vec3(.80,.86,1.),vec3(1.,.985,.96),sun)+amb*(.36+.24*sun));Tr*=t;}
 return mix(mix(A(v),B(v),step(.5,p)),amb*.62+L(c[0])*.16,deep)*Tr+C;}`,
  /* A wave runs out from a point; it bends the picture, and behind it is the next scene. For a touch, a drop, a beat, from the place where it happens; not without such a cause. k: x, y, width 120, strength 1 */
  wave:
    AT
    + `vec3 tr(vec2 v){float U=min(R.x,R.y)/1080.,W=k[2]*U;vec2 o=vec2(k[0],k[1]),J=aa(),q=px(v)+J-o;float far=.5*length(R)+length(o)+W*3.4,r=p*far-W*.3,d=length(q),x=(d-r)/W,b=max(-x,0.),fade=smoothstep(1.,.8,p)*smoothstep(0.,.08,p)*k[3]*smoothstep(0.,1.2,d/W);
 float f=(x>0.?-.62*x*exp(-x*x*1.4):.46*sin(b*2.6)*exp(-b*.75))*fade;vec2 n=q/max(d,1.);vec3 y;float m=step(x,0.);for(int j=0;j<3;j++){vec2 w=uv(px(v)+n*f*W*(1.+float(j-1)*.10));y[j]=m>.5?Bm(w)[j]:Am(w)[j];}
 float l=dot(n,normalize(vec2(-.5,-.85))),s=x>0.?exp(-x*x*2.2):cos(b*2.6)*exp(-b*.8);return y*(1.+.30*s*l*fade)*(1.-.42*exp(-max(x,0.)*2.2)*step(0.,x)*fade)+fade*(.85*exp(-pow((x+.035)/.03,2.))*(.35+.65*abs(l))+.10*exp(-pow((x+.16)/.12,2.))*max(l,0.));}`,
  /* The next scene pours down over the picture like wet paint. For food, colour and play; not for something exact. k: drops 13, thickness 40, shadow .5 */
  melt:
    AT
    + GEL
    + `float fld(vec2 q){float U=min(R.x,R.y)/1080.,n=max(k[0],1.),d=q.y+R.y*.5-R.y*1.32*pow(p,1.9)+(30.+(150.*noise(vec2(q.x/(230.*U),2.))+40.*noise(vec2(q.x/(70.*U),6.)))*p*(1.6-p))*U;for(int i=0;i<18;i++){float f=float(i);if(f>=n)break;vec2 h=h22(vec2(f*1.9,6.1));float x=((f+.5+(h.x-.5)*.8)/n-.5)*R.x,r=(20.+44.*h.y*h.y)*U*(R.x/1920./U*13./n*.35+.65)*(1.+1.5*smoothstep(.45,.95,p)),e=pow(clamp(p*(1.22+.45*h.x)-.10*h.y,0.,1.4),1.55),y=-R.y*.5-r*1.5+(R.y+r*4.)*e;float s=length(vec2(q.x-x,max(q.y-y,0.)))-r*(1.-.25*smoothstep(0.,R.y*.5,y-q.y));d=smin(d,s,54.*U);}return d;}
vec3 tr(vec2 v){float U=min(R.x,R.y)/1080.;vec2 q=px(v)+aa();float d=fld(q);vec2 n=vec2(fld(q+vec2(1.5,0.))-fld(q-vec2(1.5,0.)),fld(q+vec2(0.,1.5))-fld(q-vec2(0.,1.5)));n/=max(length(n),1e-4);if(d>0.){float s=fld(q-vec2(10.,22.)*U),w=smoothstep(0.,.10,p);return Am(v+vec2(n.x,-n.y)*(-6.*w*U*exp(-d/(20.*U)))/R)*(1.-k[2]*w*exp(-max(s,0.)/(26.*U)));}return gel(v,d,n,k[1]*U);}`,
  /* A page is turned over. For books and chapters; not for an interface. c: back of the page. k: turn .35, roll .13 */
  curl:
    AT
    + `vec3 tr(vec2 v){vec2 n=vec2(cos(k[0]),sin(k[0])),J=aa();float asp=R.x/R.y;vec2 P=(v+J*vec2(1.,-1.)/R-.5)*vec2(asp,1.);float e=.5*(asp*abs(n.x)+abs(n.y)),r=k[1]*(1.+.5*sin(p*3.14159)),a=mix(e+r*.02,-e-r*3.3,p),s=dot(P,n),d=s-a,w=smoothstep(0.,.05,p)*smoothstep(1.,.80,p);
#define PG(t) (P+n*((t)-s))
#define IN(q) (abs((q).x)<=.5*asp&&abs((q).y)<=.5)
#define AT0(q) A(clamp((q)/vec2(asp,1.)+.5-J*vec2(1.,-1.)/R,0.,1.))
 vec3 x=B(v)*(1.-.62*exp(-max(d-r*.55,0.)*5.)*w);if(d<=0.){x=A(v);vec2 q=PG(a+3.14159*r-d);if(IN(q)){float g=exp(-pow((d+r*.55)/(r*.55),2.));x=mix(L(c[0]),AT0(q),.10)*(.80+.16*smoothstep(-.6,0.,d)+.22*g);}else{float o=length(max(abs(q)-vec2(.5*asp,.5),0.));x*=1.-.42*exp(-o*7.)*w;}}
 else if(d<r){float t=asin(clamp(d/r,0.,1.));vec2 q1=PG(a+r*t),q2=PG(a+r*(3.14159-t));if(IN(q2)){x=mix(L(c[0]),AT0(q2),.10)*(.38+.62*cos(t*.95)+.20*exp(-pow((t-.35)*4.,2.)));}else if(IN(q1))x=AT0(q1)*(.42+.58*cos(t))+.10*exp(-pow((t-.55)*5.,2.))*w;}return x;}`,
  /* The picture turns to sand from one side and the wind takes it. For loss and time that passes; not for a quick beat. k: x 1, y -.25 (wind), grain 3, spread .62, gusts 1 */
  sand:
    AT
    + `vec3 tr(vec2 v){float U=min(R.x,R.y)/1080.,z=max(k[2]*U,1.),S=k[3]*1.12;vec2 J=aa(),q=px(v)+J,D=normalize(vec2(k[0],k[1])+1e-4);float E=.5*(R.x*abs(D.x)+R.y*abs(D.y));
 for(int i=0;i<8;i++){float f=float(i),sp=.35+1.3*h11(f+.3),t=0.;vec2 s=q,o=vec2(0.),g=vec2(0.);for(int n=0;n<3;n++){s=q-o;float u=dot(s,D)/(2.*E)+.5+.13*(noise(s/(190.*U))-.5)+.045*(noise(s/(44.*U)+7.)-.5);t=clamp((p-S*max(u,0.)-.013*f)/(1.-S-.11),0.,1.);if(t<=0.&&n==0)g=vec2(0.);
   else{vec2 a=s/(200.*U)+vec2(f*.31,T*.9),b=s/(62.*U)+vec2(T*1.5,f*.6);g=vec2(noise(a),noise(a+31.))-.5+.45*(vec2(noise(b),noise(b+17.))-.5);}o=D*E*1.5*sp*t*(.18+t)+k[4]*g*U*330.*t+vec2(0.,-60.*U*(f/8.-.2))*t;}
  if(abs(s.x)>R.x*.5||abs(s.y)>R.y*.5)continue;if(t<=0.)return A(uv(s-J));vec2 c0=floor(s/z);float h=h21(c0+.5);if(floor(h*8.)!=f)continue;float r=(.72-.62*t*(.5+.9*h21(c0+9.)))*smoothstep(1.,.75,t);vec2 e=abs(fract(s/z)-.5);if(max(e.x,e.y)<r)return A(clamp(uv((c0+.5)*z),0.,1.))*(1.+.22*(h21(c0+4.)-.4));}
 return B(v);}`,
};
const flat = p => p,
  hermite = p => p * p * (3 - 2 * p),
  rush = bezier(0.7, 0, 0.16, 1);
/* Leaves until the cut, then settles. */
const cutAt = c => p => (p < c ? leave(p / c) / 2 : 0.5 + settle((p - c) / (1 - c)) / 2);
export const PACE = {
  whip: [rush, 0.6],
  dash: [cutAt(0.41), 0.75],
  cover: [rush, 0.75],
  punch: [rush, 0.6],
  dive: [hermite, 0.36],
  roll: [rush, 0.65],
  stretch: [inOutS, 0.75],
  prism: [flat, 0.7],
  implode: [inOutS, 0.8],
  reel: [flat, 1],
  cube: [inOutS, 0.85],
  scan: [hermite, 0.8],
  burn: [flat, 1.4],
  ink: [flat, 1.3],
  liquid: [flat, 1.1],
  tear: [flat, 1],
  flood: [flat, 0.9],
  lens: [hermite, 1],
  slats: [flat, 0.9],
  tiles: [flat, 1],
  blocks: [flat, 1.2],
  shatter: [flat, 1.3],
  plates: [flat, 1],
  doors: [hermite, 1],
  fold: [hermite, 0.9],
  slices: [flat, 0.25],
  slash: [flat, 0.85],
  mosaic: [flat, 0.6],
  glitch: [flat, 0.6],
  pixels: [flat, 0.8],
  dots: [flat, 0.9],
  iris: [flat, 1],
  card: [bezier(0.32, 0, 0.12, 1), 0.6],
  line: [flat, 0.9],
  flare: [flat, 0.8],
  focus: [flat, 0.9],
  smoke: [flat, 1.4],
  wave: [flat, 1],
  melt: [flat, 1.3],
  curl: [hermite, 0.9],
  sand: [flat, 1.5],
};
/* The share of its time after which most of the picture has changed: where sound and beat belong. */
export const CHANGE = {
  whip: 0.46,
  dash: 0.41,
  cover: 0.46,
  punch: 0.43,
  dive: 0.5,
  roll: 0.46,
  stretch: 0.5,
  prism: 0.5,
  implode: 0.5,
  reel: 0.46,
  cube: 0.5,
  scan: 0.5,
  burn: 0.55,
  ink: 0.44,
  liquid: 0.62,
  tear: 0.54,
  flood: 0.5,
  lens: 0.41,
  slats: 0.5,
  tiles: 0.46,
  blocks: 0.51,
  shatter: 0.48,
  plates: 0.51,
  doors: 0.57,
  fold: 0.5,
  slices: 0.51,
  slash: 0.65,
  mosaic: 0.5,
  glitch: 0.5,
  pixels: 0.52,
  dots: 0.44,
  iris: 0.75,
  card: 0.33,
  line: 0.5,
  flare: 0.49,
  focus: 0.49,
  smoke: 0.48,
  wave: 0.42,
  melt: 0.53,
  curl: 0.43,
  sand: 0.45,
};
/* Progress of a transition whose change falls on the moment `at`. */
export const land = (t, at, name, seconds = PACE[name][1]) => (t - at) / seconds + CHANGE[name];
/* Numbers a caller may leave out. */
export const USUAL = {
  whip: [1, 0, 0.35, 0.4],
  dash: [-520, 0, 0.3],
  cover: [1, 0, 0.3, 0.5],
  punch: [0, 0, 0.5, 1, 0.5],
  dive: [0, 0, 1.36, 0.8, 0.12, 1.5],
  roll: [1.6, 0.4, 0.3],
  stretch: [1, 0, 0.5, 1],
  prism: [1, 0, 0.3],
  implode: [0, 0, 2.2, 1],
  reel: [3, 0.2],
  cube: [1, 0, 0.7],
  scan: [0, 1, 7, 170],
  burn: [1, 1, 1, -0.6, 1],
  ink: [1, 95, 0, 0],
  liquid: [7, 46, 110, 0.5],
  tear: [0.16, 1, 0.6],
  flood: [1, 0, 0.16, 1, 3],
  lens: [1, 0, 0.6, 0.5],
  slats: [12, 1, 0, 0.55],
  tiles: [10, 1, 0.6, 1.3, 0.7],
  blocks: [14, 0, 0, 0.7, 1],
  shatter: [0, 0, 1, 1],
  plates: [9, 0.35, 0.16, 1],
  doors: [1, 0, 1, 34],
  fold: [-1, 0, 0.6],
  slices: [4, 3, 0.14],
  slash: [0, 0, -0.42, 1, 0.42],
  mosaic: [120, 4],
  glitch: [1, 1],
  pixels: [1, 0.5, 46, 0.22, 1],
  dots: [1, 1, 60, 0.65],
  iris: [0, 0, 0, 330, 26, 1],
  card: [0, 0, 640, 400, 36, 1],
  line: [0, 1, 5],
  flare: [1, 1, 0.3],
  focus: [110, 1],
  smoke: [1, 1, 0.25, -1],
  wave: [0, 0, 120, 1],
  melt: [13, 40, 0.5],
  curl: [0.35, 0.13],
  sand: [1, -0.25, 3, 0.62, 1],
};
/* Colours a caller may leave out; every other entry starts from white. */
export const COLOURS = { ink: ["#0b0913"], flood: ["#ff5630", "#ffc93c", "#4636ff"] };
const STEPS = ["slices", "mosaic", "glitch", "pixels"],
  CUTS = ["dash", "punch", "roll", "implode"];
/* The progress a shader gets. p0 is the progress when the shutter opened: steps keep it for the whole frame, and a frame next to a cut stays on one side of it. */
export const pace = (name, p, ease, p0 = p) => {
  const f = ease ?? PACE[name]?.[0] ?? flat,
    q = f(clamp(STEPS.includes(name) ? p0 : p));
  return (
    !CUTS.includes(name) ? q
    : f(p0) < 0.5 ? Math.min(q, 0.4999)
    : Math.max(q, 0.5)
  );
};

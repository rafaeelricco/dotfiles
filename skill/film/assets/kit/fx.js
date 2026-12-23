/* Whole-frame effects for g.fx(name, { k, c }). Each entry is GLSL: fx(v) returns the new picture, S(v) reads the old one.
   v runs 0 to 1 with y up, R is the size in pixels, k and c are the caller's numbers and colours; USUAL has the numbers a caller leaves out. Points in k are pixels from the middle, y down.
   seed is the number of this instant. J() turns it into a shift that is the same for the whole picture, so a few taps in each
   instant add up to hundreds in the finished frame, without noise. */
import { NET, SUNLIT } from "./glsl.js";
const AT = `vec2 px(vec2 v){return vec2(v.x-.5,.5-v.y)*R;}vec2 uv(vec2 p){return vec2(p.x,-p.y)/R+.5;}float J(){return fract(seed*.61803399+.5);}vec2 K(){return fract(seed*vec2(.7548777,.5698403)+.5);}
float lum(vec3 c){return luma(lin>.5?toGam(clamp(c,0.,1.)):c);}float hot(vec3 c,float a){float m=max(c.r,max(c.g,c.b));return max(m-a,0.)/max(m,1e-4);}
vec4 disc(vec2 v,float r){vec4 s=vec4(0.);float a=K().x*6.2831853,j=K().y;for(int i=0;i<28;i++){float t=float(i)*2.39996+a;s+=S(v+vec2(cos(t),sin(t))*sqrt((float(i)+j)/28.)*r/R);}return s/28.;}
vec4 lit(vec4 x,vec3 s){return vec4(x.rgb+s,max(x.a,min(max(s.r,max(s.g,s.b)),1.)));}
`;
export const FX = {
  /* Out of focus; smooth up to a radius of about 100. k: radius */
  blur: AT + `vec4 fx(vec2 v){return k[0]<.3?S(v):disc(v,k[0]);}`,
  /* Smeared along a line. k: dx, dy */
  smear:
    AT
    + `vec4 fx(vec2 v){vec4 s=vec4(0.);float j=J();for(int i=0;i<24;i++)s+=S(v+vec2(k[0],-k[1])*((float(i)+j)/24.-.5)/R);return s/24.;}`,
  /* A rush toward a point. k: x, y, amount */
  zoom:
    AT
    + `vec4 fx(vec2 v){vec2 o=uv(vec2(k[0],k[1]));vec4 s=vec4(0.);float j=J(),w=0.;for(int i=0;i<28;i++){float f=(float(i)+j)/28.,g=1.-.6*f;s+=S(o+(v-o)*(1.-f*k[2]))*g;w+=g;}return s/w;}`,
  /* Smeared round a point. k: x, y, angle */
  spin:
    AT
    + `vec4 fx(vec2 v){vec2 o=vec2(k[0],k[1]),p=px(v)-o;vec4 s=vec4(0.);float j=J();for(int i=0;i<24;i++)s+=S(uv(o+rot(((float(i)+j)/24.-.5)*k[2])*p));return s/24.;}`,
  /* Sharp only in a band, as in a photo of a model. k: y, half height, softness, radius, turn */
  tilt:
    AT
    + `vec4 fx(vec2 v){vec2 p=rot(k[4])*px(v);float r=k[3]*smoothstep(k[1],k[1]+k[2],abs(p.y-k[0]));return r<.4?S(v):disc(v,r);}`,
  /* The colours pulled apart. k: dx, dy */
  rgb:
    AT
    + `vec4 fx(vec2 v){vec4 s=vec4(0.);vec2 e=vec2(k[0],-k[1])/R;for(int i=0;i<12;i++){float f=(float(i)+J())/12.;vec4 x=S(v+e*(f*2.-1.));vec3 m=max(vec3(1.-2.*f,1.-abs(2.*f-1.),2.*f-1.),0.);s+=vec4(x.rgb*m,x.a/12.);}return vec4(s.rgb/vec3(3.,6.,3.),s.a);}`,
  /* A broken signal. k: strength 0 to 1, moment (a new whole number is a new pattern), slices, split */
  glitch:
    AT
    + `vec4 fx(vec2 v){float q=k[0],m=floor(k[1]);vec2 w=v;for(int i=0;i<3;i++){float n=k[2]*(1.+float(i)*1.7),b=floor(w.y*n+h11(m+float(i))*n),h=h21(vec2(b,m+float(i)*7.));if(h<q*.55)w.x+=(h21(vec2(b,m+3.))-.5)*.32*q;}
 vec2 g=floor(w*vec2(26.,15.)),b=vec2(h21(g+m),h21(g+m+9.));if(b.x<q*.09)w=(floor(w*vec2(26.,15.))+b)/vec2(26.,15.);float e=k[3]*q/R.x*(h11(m+5.)>.5?1.:-1.);vec4 a=S(w+vec2(e,0.)),c0=S(w),d=S(w-vec2(e,0.));vec4 x=vec4(a.r,c0.g,d.b,max(a.a,max(c0.a,d.a)));if(b.y<q*.03)x.rgb=vec3(x.a)-min(x.rgb,x.a);return x;}`,
  /* Big square pixels. k: size */
  mosaic:
    AT
    + `vec4 fx(vec2 v){float z=max(k[0],1.);vec2 p=px(v),c0=(floor(p/z)+.5)*z;vec4 s=vec4(0.);for(int i=0;i<3;i++)for(int j=0;j<3;j++)s+=S(uv(c0+(vec2(i,j)-1.)*z*.31));return s/9.;}`,
  /* A wall of lamps. k: cell, gap, roundness, boost, unlit, glow */
  leds:
    AT
    + `vec4 fx(vec2 v){float z=max(k[0],2.);vec2 p=px(v),f=(fract(p/z)-.5),c0=(floor(p/z)+.5)*z;vec4 s=vec4(0.);for(int i=0;i<2;i++)for(int j=0;j<2;j++)s+=S(uv(c0+(vec2(i,j)-.5)*z*.5));s/=4.;float d=sbox(f,vec2(.5-k[1]*.5),k[2]*(.5-k[1]*.5)),w=fwidth(p.x/z),m=1.-smoothstep(-w,w,d);return vec4((s.rgb*k[3]+k[4])*m*(1.+.35*(.5-length(f)))+s.rgb*k[5]*exp(-max(d,0.)*9.),max(s.a,m));}`,
  /* A lit screen seen from very near: every pixel is three bars. k: cell, amount 0 to 1, boost */
  subpixels:
    AT
    + `vec4 fx(vec2 v){float z=max(k[0],1.);vec2 p=px(v),u=p/z,f=fract(u),c0=(floor(u)+.5)*z;vec4 s=S(uv(c0));vec2 w=fwidth(u);float b=fract(f.x*3.)-.5,row=1.-smoothstep(.5-.09-w.y,.5-.05+w.y,abs(f.y-.5)),bar=1.-smoothstep(.5-.17-w.x*3.,.5-.08+w.x*3.,abs(b));int i=int(floor(f.x*3.));vec3 m=vec3(i==0,i==1,i==2)*bar*row;float fade=1.-smoothstep(.25,.6,max(w.x*3.,w.y));return mix(S(v),vec4(s.rgb*mix(vec3(.62),m*k[2],fade),s.a),k[1]);}`,
  /* Print dots at the picture's own brightness; they join in the dark parts. c: paper, ink. k: cell, turn, amount */
  print:
    AT
    + `vec4 fx(vec2 v){float z=max(k[0],2.);mat2 m=rot(k[1]);vec2 p=px(v),u=m*p/z,n=floor(u)+.5;vec4 s=vec4(0.);for(int i=0;i<2;i++)for(int j=0;j<2;j++)s+=S(uv(((n+(vec2(i,j)-.5)*.5)*z)*m))*.25;float l=clamp(1.-lum(s.rgb/max(s.a,1e-3)),.02,.98);vec2 a=cos(6.2831853*u);float d=.5-.25*(a.x+a.y),th=l<.5?1.-.5*pow(l*2.,1.05):.5*pow((1.-l)*2.,1.05),w=2.4/z*(.25+.75*sqrt(clamp(4.*d*(1.-d),0.,1.)));vec4 o=S(v);return mix(o,vec4(mix(L(c[0]),L(c[1]),smoothstep(th-w,th+w,d)),1.)*o.a,k[2]);}`,
  /* A ring that bends what it passes. k: x, y, radius, width, strength */
  ripple:
    AT
    + `vec4 fx(vec2 v){vec2 p=px(v)-vec2(k[0],k[1]);float w=max(k[3],1.),d=length(p),x=(d-k[2])/w,f=x*exp(-x*x)*k[4]*smoothstep(0.,w,d);vec2 n=p/max(d,1.);vec4 a=S(uv(px(v)+n*f*92.)),b=S(uv(px(v)+n*f*76.)),e=S(uv(px(v)+n*f*62.));float l=1.+.35*k[4]*exp(-x*x*3.)*dot(n,vec2(-.6,-.8));return vec4(vec3(a.r,b.g,e.b)*max(l,0.),b.a);}`,
  /* Hot air. k: strength, scale, speed, from y (above it nothing moves) */
  heat:
    AT
    + `vec4 fx(vec2 v){vec2 p=px(v),u=p/max(k[1],1.)*vec2(1.,.55)+vec2(0.,T*k[2]*1.3);float m=smoothstep(k[3],k[3]+260.,p.y);vec3 n=stir(u,T*k[2]*.9);n+=.5*stir(u*2.3+4.,-T*k[2]*1.4);vec2 e=n.yz*vec2(1.,.6)*k[0]*m*.7;return vec4(S(uv(p+e*1.05)).r,S(uv(p+e)).ga,S(uv(p+e*.95)).b).xywz;}`,
  /* A block of thick glass over the picture. k: x, y, w, h, radius, thickness, colour split, frost */
  glass:
    AT
    + `vec4 fx(vec2 v){vec2 p=px(v),o=vec2(k[0],k[1]),h=vec2(k[2],k[3])*.5;float d=sbox(p-o,h,min(k[4],min(h.x,h.y))),w=.75;if(d>w+40.)return S(v);vec2 e=vec2(1.,0.);vec2 n=normalize(vec2(sbox(p-o+e.xy,h,k[4])-sbox(p-o-e.xy,h,k[4]),sbox(p-o+e.yx,h,k[4])-sbox(p-o-e.yx,h,k[4]))+1e-5);
 float t=clamp(1.+d/max(k[5],1.),0.,1.),b=pow(t,2.6),f=b*k[5]*.95;vec3 x=vec3(0.);for(int i=0;i<6;i++){float a=(float(i)+J())*2.39996;vec2 j=vec2(cos(a),sin(a))*sqrt((float(i)+J())/6.)*k[7];x+=vec3(S(uv(p-n*f*(1.+k[6]*.5)+j)).r,S(uv(p-n*f+j)).g,S(uv(p-n*f*(1.-k[6]*.5)+j)).b)/6.;}
 float l=dot(n,normalize(vec2(-.5,-.86)));x+=vec3(1.)*(pow(max(l,0.),3.)*b*.55+pow(max(-l,0.),4.)*b*.28)+.03;x+=vec3(.75)*bell(d+1.6,1.5)*(.35+.65*abs(l));
 float m=1.-smoothstep(-w,w,d),s=.34*exp(-max(d,0.)/16.)*smoothstep(40.,20.,d)*(1.-m);vec4 q=S(v);return vec4(mix(q.rgb*(1.-s),x,m),max(q.a,m));}`,
  /* The picture seen through reeded glass. k: reed, strength, turn, colour split */
  reeds:
    AT
    + `vec4 fx(vec2 v){mat2 m=rot(k[2]);vec2 p=m*px(v);float z=max(k[0],2.),f=fract(p.x/z)-.5,e=f*2.,b=e*z*(.5+.9*e*e)*k[1];vec4 s=vec4(0.);for(int i=0;i<8;i++){float j=((float(i)+J())/8.-.5)*z*.16*k[1];vec2 a=vec2(j,0.);s.r+=S(uv((p+vec2(b*(1.+k[3]),0.)+a)*m)).r;s.ga+=S(uv((p+vec2(b,0.)+a)*m)).ga;s.b+=S(uv((p+vec2(b*(1.-k[3]),0.)+a)*m)).b;}s/=8.;float w=1.2/z,g=smoothstep(.5,.5-w*2.5,abs(f));s.rgb*=mix(1.,(.62+.38*g)*(1.06-.55*pow(abs(e),4.)),min(k[1],1.));s.rgb+=s.rgb*exp(-pow((e+.45)*5.,2.))*.35*k[1]+vec3(.010)*exp(-pow((e+.55)*9.,2.))*k[1];return s;}`,
  /* The picture folded round a point. k: slices, turn, zoom, x, y */
  kaleido:
    AT
    + `vec4 fx(vec2 v){vec2 p=px(v);float a=atan(p.y,p.x)+k[1],s=6.2831853/max(k[0],1.),r=length(p)/max(k[2],.05);a=abs(mod(a,s)-s*.5);vec2 q=vec2(cos(a),sin(a))*r+vec2(k[3],k[4]);vec2 w=uv(q);return S(1.-abs(1.-mod(w,2.)));}`,
  /* Two colours by brightness. c: dark, light. k: amount, contrast */
  duotone:
    AT
    + `vec4 fx(vec2 v){vec4 s=S(v);float y=clamp((lum(s.rgb)-.5)*k[1]+.5,0.,1.);vec3 x=vivid(c[0],c[1],y);return vec4(mix(s.rgb,(lin>.5?x:toGam(x))*s.a,k[0]),s.a);}`,
  /* Brightness turned into five colours, from dark to light; soften it for the look of a heat camera. c: five colours. k: amount, soften, contrast */
  tones:
    AT
    + `vec4 fx(vec2 v){vec4 s=S(v),b=k[1]>.3?disc(v,k[1]):s;float y=clamp((lum(b.rgb)-.5)*k[2]+.5,0.,.9999)*4.;int i=int(y);vec3 x=vivid(c[i],c[i+1],fract(y));return vec4(mix(s.rgb,(lin>.5?x:toGam(x))*s.a,k[0]),s.a);}`,
  /* An x-ray plate: every edge glows and what was dark becomes the bone. c: plate, bone. k: amount, glow, light parts become the bone instead */
  xray:
    AT
    + `vec4 fx(vec2 v){vec4 s=S(v);vec4 b=disc(v,max(k[1],1.));float y=lum(s.rgb),e=abs(y-lum(b.rgb)),n=mix(1.-y,y,k[2]);n=clamp(mix(n*n*.72,n,.35)+e*1.1,0.,1.2);vec3 x=vivid(c[0],c[1],clamp(n*.82,0.,1.))+toLin(c[1])*(pow(max(n-.55,0.),2.)*.9+e*e*1.2);return vec4(mix(s.rgb,(lin>.5?x:toGam(x))*s.a,k[0]),s.a);}`,
  /* The picture as glowing outlines. c: line. k: amount, thickness, brightness, keep */
  edges:
    AT
    + `float y(vec2 v){return lum(S(v).rgb);}vec4 fx(vec2 v){vec2 e=vec2(k[1],-k[1])/R;float gx=y(v+e.xx)+2.*y(v+vec2(e.x,0.))+y(v+e.xy)-y(v-e.xy)-2.*y(v-vec2(e.x,0.))-y(v-e.xx),gy=y(v+e.xx)+2.*y(v+vec2(0.,e.x))+y(v-e.xy)-y(v+e.xy)-2.*y(v-vec2(0.,e.x))-y(v-e.xx);vec4 s=S(v);return mix(s,lit(s*k[3],L(c[0])*smoothstep(.12,.9,length(vec2(gx,gy)))*k[2]),k[0]);}`,
  /* A lamp in a dark room: only what it reaches stays lit. c: lamp, dark. k: x, y, radius, softness, ambient, strength, squash, turn */
  lamp:
    AT
    + `vec4 fx(vec2 v){vec2 p=rot(k[7])*(px(v)-vec2(k[0],k[1]));p.y*=k[6];float d=length(p)/max(k[2],1.),l=1.-smoothstep(1.-k[3],1.+k[3]*.35,d);l*=1./(1.+.5*d*d);vec4 s=S(v);vec3 a=s.rgb;return vec4(a*(L(c[1])*k[4]*(1.-l)*(1.+3.*luma(a)/(luma(a)+.4))+L(c[0])*l*k[5]*1.15),s.a);}`,
  /* A light near the picture that shows it in relief, as if it were pressed into metal or clay. c: light. k: x, y, height, relief, reach, ambient, gloss, strength */
  relief:
    AT
    + `float y(vec2 v){return lum(S(v).rgb);}vec4 fx(vec2 v){vec2 p=px(v),g=vec2(0.);for(int i=0;i<3;i++){float r=i==0?1.2:i==1?3.6:9.;vec2 e=vec2(r,0.)/R,f=vec2(0.,r)/R;g+=vec2(y(v+e)-y(v-e),y(v-f)-y(v+f))/(2.*r)*(i==0?2.:i==1?4.:6.);}
 vec3 n=normalize(vec3(-g*k[3]*1.7,1.)),d=vec3(vec2(k[0],k[1])-p,max(k[2],1.));float D=length(d);d/=D;float a=1./(1.+pow(max(D-k[2],0.)/max(k[4],1.),2.)*3.),f=max(dot(n,d),0.),s=pow(max(dot(n,normalize(d+vec3(0,0,1))),0.),70.);vec4 x=S(v);return vec4(x.rgb*(k[5]+L(c[0])*f*a*k[7])+L(c[0])*s*a*k[6]*(.12+.6*luma(x.rgb)),x.a);}`,
  /* The net of light that water throws, over the picture. c: light, shade. k: size, strength, speed, wobble, amount of shade, from y */
  caustic:
    AT
    + NET
    + `vec4 fx(vec2 v){vec2 p=px(v),u=p/(230.*max(k[0],.05));float t=T*k[2],m=smoothstep(k[5],k[5]+200.,p.y);vec3 a=stir(u*.9,t*.6);vec4 s=S(uv(p+a.yz*k[3]*m));vec3 r=net(u,t,.12);r*=.7+.5*stir(u*.23,t*.2).x;return vec4(s.rgb*mix(vec3(1.),mix(L(c[1]),vec3(1.),1.-k[4])+L(c[0])*r*k[1]*1.5,m)+L(c[0])*r*r*k[1]*.05*m*s.a,s.a);}`,
  /* Sun through a blind, falling across the picture. c: light, shade. k: turn, slats, softness, shift, reach, ambient, strength, x */
  blinds:
    AT
    + `vec4 fx(vec2 v){vec2 p=px(v)-vec2(k[7],0.),u=rot(k[0])*p;u.x+=u.y*.22;float h=max(k[4],1.),z=1.24*h/max(k[1],1.),s=max(k[2],.01),far=.6+.8*(u.y/h*.5+.5),d=sbox(u,vec2(h,h*.62),6.),f=abs(fract(u.y/z+k[3])-.5)*2.,m=smoothstep(.36-s*2.*far,.36+s*2.*far,f)*(1.-smoothstep(-s*90.*far,s*200.*far,d));m*=1.-.6*exp(-pow(abs(abs(u.x)-h*.5)/(3.+18.*s),2.));m*=.88+.12*stir(p*.004,T*.3).x;vec4 q=S(v);return vec4(q.rgb*(mix(L(c[1])*k[5],L(c[0])*k[6],m)+L(c[0])*.10*exp(-max(d,0.)/260.)),q.a);}`,
  /* Sun through a window with leaves in front of it, falling across the picture. c: light, shade. k: x, y, height, slant, panes across, panes down, leaves, ambient */
  window:
    AT
    + SUNLIT
    + `vec4 fx(vec2 v){vec2 a=sunlit(px(v)-vec2(k[0],k[1]),max(k[2],1.),k[3],max(vec2(k[4],k[5]),1.),k[6],T);vec4 s=S(v);return vec4(s.rgb*(mix(L(c[1])*k[7],L(c[0])*1.25,a.x)+L(c[0])*.10*exp(-max(a.y,0.)/300.)),s.a);}`,
  /* A band of light that crosses the picture. c: light. k: position -1 to 1, turn, width, strength */
  sweep:
    AT
    + `vec4 fx(vec2 v){vec2 p=rot(k[1])*px(v)/(R.x*.5);vec4 s=S(v);float x=(p.x-k[0]*1.4)/max(k[2],.005),b=exp(-x*x),e=exp(-pow((x+1.9)*2.6,2.))*.4;return vec4(s.rgb*(1.+k[3]*(b+e)*L(c[0]))+L(c[0])*(b*b+e*e)*k[3]*.12*s.a,s.a);}`,
  /* Stars on the brightest spots, as through a filter with crossed lines. On a light picture take a brightness of 1 or more, so that only lights with hdr above 1 answer; the same goes for trails and halation. k: length, points, turn, from brightness, strength */
  star:
    AT
    + `vec4 fx(vec2 v){vec4 x=S(v);vec3 s=vec3(0.);float j=J(),n=clamp(floor(k[1]*.5),1.,4.);for(int a=0;a<4;a++){if(float(a)>=n)break;float an=k[2]+3.1415927*float(a)/n;vec2 d=vec2(cos(an),sin(an))*k[0]/R;for(int i=0;i<16;i++){float f=(float(i)+j)/16.,g=f*f,w=exp(-3.6*f)*f*(1.-f);vec3 p=S(v+d*g).rgb,q=S(v-d*g).rgb;s+=(p*hot(p,k[3])+q*hot(q,k[3]))*w*mix(vec3(1.),vec3(.7,.95,1.35),f);}}return lit(x,s*k[4]*.62);}`,
  /* A long exposure: bright spots draw lines of light and the picture stays sharp. k: dx, dy, bend, from brightness, strength, shake */
  trails:
    AT
    + `vec4 fx(vec2 v){vec4 x=S(v);vec2 d=vec2(k[0],k[1]),n=vec2(-d.y,d.x);vec3 s=vec3(0.);float j=J();for(int i=0;i<44;i++){float f=(float(i)+j)/44.;vec2 q=d*f+n*k[2]*f*(1.-f)+k[5]*vec2(sin(f*21.+1.)+.6*sin(f*47.),cos(f*26.)+.6*sin(f*39.+2.));vec3 p=S(v+vec2(q.x,-q.y)/R).rgb;s+=p*hot(p,k[3])*(1.-f)*(1.-f*.5);}s*=k[4]*.16;return lit(x,s/(1.+.5*luma(s)));}`,
  /* The red glow that film gives to bright edges. c: glow. k: strength, radius, from brightness */
  halation:
    AT
    + `vec4 fx(vec2 v){vec4 x=S(v);vec3 s=vec3(0.);float a=K().x*6.2831853,j=K().y;for(int i=0;i<30;i++){float f=(float(i)+j)/30.,t=float(i)*2.39996+a;vec3 p=S(v+vec2(cos(t),sin(t))*k[1]*-log(1.-f*.96)*.62/R).rgb;s+=p*hot(p,k[2]);}s/=30.;return lit(x,L(c[0])*luma(s)*k[0]*1.6*(1.-.75*min(luma(x.rgb),1.)));}`,
  /* What a strong light does inside a lens: a star, a streak, a rainbow ring, and ghosts that slide the other way. c: light, then the colours of the ghosts. k: x, y, strength, size, ghosts, streak, hidden by dark things in front of it */
  flare:
    AT
    + `float hex(vec2 p,float r){p=abs(p);return max(p.x*.866+p.y*.5,p.y)-r;}
 vec4 fx(vec2 v){vec4 x=S(v);vec2 o=vec2(k[0],k[1]),p=px(v),d=p-o;float z=max(k[3],.05),r=length(d)/z,see=0.;for(int i=0;i<8;i++){float a=float(i)*2.39996;see+=lum(S(uv(o+vec2(cos(a),sin(a))*sqrt(float(i)+.5)*7.*z)).rgb)/8.;}see=mix(1.,smoothstep(.25,.75,see),k[6])*(1.-smoothstep(.95,1.35,max(abs(o.x)/(R.x*.5),abs(o.y)/(R.y*.5))));
 vec3 l=L(c[0]),s=l*(1.5*exp(-r/26.)+.30*exp(-r/130.)+.07*exp(-r/520.));vec2 e=d/(length(d)+1.);float fine=pow(max(.5+.5*stir(e*11.+o*.002,o.x*.01).x,0.),3.)*1.5+.3;
 for(int i=0;i<3;i++){float a=.28+1.0471976*float(i);s+=l*exp(-abs(dot(d,vec2(-sin(a),cos(a))))/(z*(1.+r*.006)))*exp(-r/120.)*.8;}s+=l*fine*exp(-r/90.)*.35*smoothstep(4.,40.,r);
 s+=l*vec3(.55,.8,1.25)*k[5]*(exp(-abs(d.y)/(1.6*z))*.9+exp(-abs(d.y)/(9.*z))*.12)*exp(-abs(d.x)/(420.*z));
 vec3 q=(r-vec3(338.,322.,306.))/15.;s+=exp(-q*q)*.10*k[4]*(.35+.65*smoothstep(-.6,1.,dot(e,normalize(-o+1e-3))));
 for(int i=0;i<7;i++){float f=float(i),m=i==0?-.28:i==1?-.52:i==2?-.78:i==3?-1.12:i==4?-1.55:i==5?.42:.66,w=(i==0?26.:i==1?62.:i==2?40.:i==3?118.:i==4?210.:i==5?20.:44.)*z,b=i==4?.5:i==3?.7:1.;vec3 g,t=L(c[1+i%3]);for(int j=0;j<3;j++){float h=hex(rot(.28)*(p-o*m*(1.+.045*(float(j)-1.))),w*(1.+.02*(float(j)-1.)));g[j]=(1.-smoothstep(-2.-w*.06,2.+w*.06,h))*(.30+.70*exp(min(h,0.)/(w*.16)));}s+=g*t*b*.17*k[4];}
 return lit(x,s*k[2]*see);}`,
  /* Below a line the ground is wet and mirrors what stands above it. c: ground. k: line y, strength, ripple, blur, puddles, rain */
  wet:
    AT
    + `vec4 fx(vec2 v){vec2 p=px(v);float y=p.y-k[0];vec4 x=S(v);if(y<=0.)return x;float z=y/max(R.y*.5-k[0],1.),far=1./(z+.12);vec2 g=vec2(p.x*far/420.,far*1.7),n=vec2(0.);float pud=stir(g*.9+3.,1.).x+.5*stir(g*2.1,2.).x;pud=mix(1.,smoothstep(-.12,.10,pud),k[4]);
 n+=k[2]*vec2(stir(vec2(p.x/210.,y/(16.+60.*z))+vec2(T*.12,-T*.35),T*1.3).x*(3.+15.*z),0.);
 if(k[5]>0.)for(int i=0;i<2;i++){vec2 u=g*(i==0?3.1:4.3)+float(i)*7.3,c0=floor(u);float t=T*1.15+h21(c0+3.),ph=fract(t);vec2 h=h22(c0+floor(t)*7.7),e=(fract(u)-.3-.4*h)*vec2(1.,1.);float d=length(e),w=(d-ph*.42)*34.;n+=k[5]*step(h.x,.75)*sin(w)*exp(-w*w*.12)*(1.-ph)*e/max(d,.02)*vec2(14.,26.)*(.3+z);}
 float b=k[3]*mix(26.+150.*z,2.+22.*z,pud);vec3 s=vec3(0.);float w=0.,j=J();for(int i=0;i<18;i++){float f=(float(i)+j)/18.*2.-1.,q=1.-abs(f);s+=S(uv(vec2(p.x+n.x+f*b*.12*sin(float(i)*5.),min(k[0]-y+n.y+f*b,k[0]-1.)))).rgb*q;w+=q;}s/=w;
 float m=k[1]*mix(.42,1.,pud)*mix(1.,.55,z)*smoothstep(0.,14.,y);return vec4(x.rgb*(1.-.45*k[1])*mix(vec3(1.),L(c[0]),.8*k[1])+s*m*mix(vec3(1.),L(c[0]),.25),max(x.a,m));}`,
  /* Threads of the picture sorted by brightness. k: amount 0 to 1, turn, from brightness, up to, longest run, thread */
  sort:
    AT
    + `vec4 fx(vec2 v){vec4 o=S(v);if(k[0]<=0.)return o;vec2 d=vec2(cos(k[1]),sin(k[1])),n=vec2(-d.y,d.x),p=px(v);float z=max(k[5],1.),b=(floor(dot(p,n)/z)+.5)*z,h=h11(b*.371+7.),l=max(k[4],8.)*(.3+.7*h11(b*.173+1.)),a=dot(p,d)/l+h*9.,c0=floor(a),f=a-c0,lo=mix(1.12,k[2],clamp(k[0],0.,1.))+.2*(h21(vec2(c0,b))-.5)*(1.-clamp(k[0],0.,1.)),j=J();int m=int(f*24.);vec3 C[24];float Y[24];
 for(int i=0;i<24;i++){vec4 s=S(uv(d*((c0-h*9.)+(float(i)+j)/24.)*l+n*b));C[i]=s.rgb;Y[i]=lum(s.rgb);}
 if(Y[m]<lo||Y[m]>k[3])return o;int i0=m,i1=m;for(int i=0;i<24;i++){if(i0<1||Y[i0-1]<lo||Y[i0-1]>k[3])break;i0--;}for(int i=0;i<24;i++){if(i1>22||Y[i1+1]<lo||Y[i1+1]>k[3])break;i1++;}
 float q=float(i1-i0+1),r=clamp((f*24.-float(i0))/q,0.,1.),g0=lo,g1=k[3];for(int e=0;e<6;e++){float g=(g0+g1)*.5,s=0.;for(int i=0;i<24;i++)if(i>=i0&&i<=i1)s+=smoothstep(-.03,.03,g-Y[i]);if(s/q<r)g0=g;else g1=g;}
 vec3 x=vec3(0.);float w=1e-4;for(int i=0;i<24;i++)if(i>=i0&&i<=i1){float e=(Y[i]-g0)*16.;e=exp(-e*e)+1e-4;x+=C[i]*e;w+=e;}return vec4(mix(o.rgb,x/w,smoothstep(lo,lo+.10,Y[m])),o.a);}`,
  /* One instant of a slit scan: it keeps only the rows that belong to it, so that the rows of a finished frame come from different moments. First draw the scene at t - .4 * late(g.sub.i), with late from light.js; use it last, on the whole picture. k: turn, softness */
  slit:
    AT
    + `vec4 fx(vec2 v){float h=max(k[1],.03125),u=0.,f=.5,s=seed;for(int i=0;i<8;i++){u+=f*mod(s,2.);s=floor(s*.5);f*=.5;}vec2 d=vec2(sin(k[0]),cos(k[0]));float y=dot(px(v),d)/dot(abs(d),R)+.5,w=max(1.-abs(mix(h,1.-h,y)-u)/h,0.)/h;return vec4(S(v).rgb*w,1.);}`,
  /* The picture breaks like a pane of glass and flies apart. Between the pieces there is nothing: use it inside g.layer and lay that layer over the next scene. k: x, y of the hit, seconds since the hit, force, gravity */
  shatter:
    AT
    + `vec2 node(float j,float s){float n=mod(s,10.);vec2 h=h22(vec2(j*3.1+1.,n+.5));float a=(n+.5+(h.y-.5)*.62)*.62831853;return j<.5?vec2(0.):vec2(cos(a),sin(a))*38.*pow(2.15,j)*(.78+.44*h.x);}
 float side(vec2 a,vec2 b,vec2 q){vec2 e=b-a;return (e.x*(q.y-a.y)-e.y*(q.x-a.x))/length(e);}
 vec4 fx(vec2 v){vec2 o=vec2(k[0],k[1]),P=px(v);float t=k[2],best=-1e9;vec4 x=vec4(0.);if(t*7000.<length(P-o))return S(v);
 for(int i=0;i<60;i++){float s=mod(float(i),10.),j=floor(float(i)*.1+.01),rb=38.*pow(2.15,j+1.),rm=rb*(j<.5?.62:.786),am=(s+1.)*.62831853,u=max(t-.05-.00022*rm,0.);vec2 n=vec2(cos(am),sin(am)),h=h22(vec2(float(i)+.7,4.3)),c=n*rm;
  vec3 C=vec3(c+o+n*k[3]*(300.+620.*h.x)*(1.+exp(-rm/300.))*(1.-exp(-1.6*u))/1.6+vec2((h.y-.5)*160.*u,k[4]*800.*u*u),min(k[3]*(200.+900.*h.y)*exp(-rm/1300.)*(1.-exp(-1.8*u))/1.8,1800.));float g=2400./(2400.-C.z);if(length(P-C.xy*g)>rb*.70*g)continue;
  float w=u*(.7+3.4*h.x*exp(-rm/900.))*(h.y<.5?-1.:1.),q=cos(w),z=sin(w);vec3 a=normalize(vec3(-n.y+h.x-.5,n.x+h.y-.5,(h.x-.5)*.9)),e=vec3(q)+a*a*(1.-q),A=vec3(e.x,a.x*a.y*(1.-q)+a.z*z,a.x*a.z*(1.-q)-a.y*z),B=vec3(a.x*a.y*(1.-q)-a.z*z,e.y,a.y*a.z*(1.-q)+a.x*z),N=cross(A,B),D=vec3(P,-2400.);
  float dn=dot(D,N);if(abs(dn)<8.)continue;vec3 X=vec3(0.,0.,2400.)+D*dot(C-vec3(0.,0.,2400.),N)/dn;vec2 l=c+vec2(dot(X-C,A),dot(X-C,B)),n0=node(j,s),n1=node(j,s+1.),n2=node(j+1.,s+1.),n3=node(j+1.,s);
  float d=min(min(side(n0,n3,l),side(n3,n2,l)),side(n2,n1,l));if(j>.5)d=min(d,side(n1,n0,l));vec2 f=abs(l+o)-R*.5;d=min(d,-max(f.x,f.y));float m=smoothstep(-.7,.7,d);if(m<=0.)continue;
  if(N.z<0.)N=-N;float gl=pow(max(dot(N,vec3(.35,-.52,.78)),0.),36.);vec3 y=S(uv(l+o)).rgb*(.45+.55*N.z)+gl*.9*smoothstep(0.,.1,u)+(.10+.5*gl)*smoothstep(2.6,.6,d);
  if(X.z>best){x=vec4(y,1.)*m+x*(1.-m);best=X.z;}else x+=vec4(y,1.)*m*(1.-x.a);}return x;}`,
  /* A hologram that a scan line builds from the top down. c: light. k: built 0 to 1, lines, shift, what shows before the line comes */
  hologram:
    AT
    + `float y(vec2 p){return lum(S(uv(p)).rgb);}
 vec4 fx(vec2 v){vec2 p=px(v);float z=max(k[1],2.),b=p.y-mix(-R.y*.5-60.,R.y*.5+60.,k[0]),n=floor(T*10.),sl=floor(p.y/38.+h11(n)*9.),j=k[2]*((h21(vec2(sl,n))-.5)*step(.9,h21(vec2(sl,n+4.)))*5.+stir(vec2(p.y/120.,T*1.4),T).x*.7+5.*exp(-abs(b)/26.)*stir(vec2(p.y/9.,T*5.),1.).x);vec2 q=p+vec2(j,0.),e=vec2(1.8,0.);
 vec4 s=S(uv(q));vec3 c0=toLin(c[0]),u=vec3(y(q-vec2(k[2]*.7,0.)),lum(s.rgb),y(q+vec2(k[2]*.7,0.)));float g=length(vec2(y(q+e.xy)-y(q-e.xy),y(q+e.yx)-y(q-e.yx)));vec3 l=pow(u,vec3(1.35))*.95+g*1.1;
 float on_=mix(k[3],1.,smoothstep(2.,-2.,b))*(1.+1.5*exp(min(b,0.)/60.)*step(b,0.)),r=.60+.40*cos(6.2831853*(p.y/z+T*.7));r*=.94+.06*stir(vec2(T*3.,1.),T).x;
 vec3 x=(c0*l+.10*l*l)*r*on_+(c0+.25)*(exp(-abs(b)/2.)*1.6+exp(-abs(b)/40.)*.16)*(.25+.75*smoothstep(.02,.5,s.a));return vec4(lin>.5?x:toGam(x),s.a*.3*on_);}`,
  /* Day turns to night on a picture that has a sky above the horizon: low sun, then blue dark where only warm lights stay on. c: low sun, night. k: how far 0 to 1, lamps, stars, horizon y */
  dusk:
    AT
    + `vec4 fx(vec2 v){vec2 p=px(v);vec4 s=S(v);float A=clamp(k[0],0.,1.),y=lum(s.rgb),g=smoothstep(0.,.4,A)*smoothstep(.95,.45,A),n=smoothstep(.3,1.,A),up=clamp((k[3]-p.y)/(R.y*.6),0.,1.),sky=smoothstep(.35,.75,y)*smoothstep(R.y*.15,-R.y*.05,p.y-k[3]);vec3 x=s.rgb,a=L(c[0]),b=L(c[1]);a/=max(a.r,max(a.g,a.b))+1e-3;
 x*=mix(vec3(1.),a*1.1+.12,g*(.45+.25*up*sky));x+=a*g*.42*exp(-abs(p.y-k[3])/(R.y*.17))*sky*s.a;float l=luma(x);vec3 d=mix(x,vec3(l),.8)*b/max(luma(b),.02)*.10*(1.-.55*up);d*=.35+l/(l+.25);
 vec3 w=s.rgb;float hot_=smoothstep(.55,.80,(w.r-w.b)/(w.r+.02))*smoothstep(.55,.72,y);x=mix(x,d,n)+w*w.r*hot_*n*k[1]*1.1;
 if(k[2]>0.){vec2 u=p/34.,j=floor(u),h=h22(j+3.);float e=length((fract(u)-.15-.7*h)*34.),m=h21(j+9.);x+=vec3(.85,.92,1.1)*step(.55,m)*(exp(-e*e/(.5+1.2*m*m))*(.25+1.2*pow(m,6.)))*(.75+.25*sin(T*(2.+4.*h.x)+h.y*40.))*sky*smoothstep(.55,1.,A)*k[2]*(.3+.7*up);}return vec4(x,s.a);}`,
  /* Rain that runs down a window in front of the picture, which is soft behind the wet glass. k: amount, blur, drop size, speed */
  rain:
    AT
    + `vec3 bead(vec2 p,float z,float t,float q){vec2 j=floor(p/z),h=h22(j+z),c0=(j+.3+.4*h22(j+z+9.))*z;float e=fract(t*(.04+.07*h.x)+h.y*7.),r=z*(.08+.17*h.y)*smoothstep(0.,.05,e)*smoothstep(1.,.93,e);vec2 d=(p-c0)*vec2(1.,.88);return vec3(d/max(r,.5),step(h21(j+z+5.),q)*smoothstep(.8,-.8,length(d)-r)*step(1.,r));}
 vec4 fx(vec2 v){vec2 p=px(v);float A=clamp(k[0],0.,1.),Z=max(k[2],.1),clear=0.;vec3 b=vec3(0.),q;
 q=bead(p,22.*Z,T,.55*A);b=mix(b,q,q.z);q=bead(p+7.,41.*Z,T,.5*A);b=mix(b,q,q.z);q=bead(p-13.,70.*Z,T,.35*A);b=mix(b,q,q.z);
 for(int i=0;i<2;i++){float z=(i==0?118.:187.)*Z,n=floor(p.x/z),h=h11(n*1.7+z),H=z*(5.+3.*h),f=T*k[3]*(110.+130.*h11(n+3.+z))/H+h*5.,g=f+.075*sin(12.566371*f),y=p.y/H-g,m=floor(y);vec2 r2=h22(vec2(n+z,m));if(r2.x>A*.8)continue;
  float r=z*(.075+.055*r2.y),cx=(n+.5+(r2.y-.5)*.3)*z+z*.13*sin(p.y/(z*.9)+h*20.)+z*.05*sin(p.y/(z*.33)+h*9.);vec2 d=vec2(p.x-cx,(y-m-.62)*H);float up=max(-d.y,0.)/(H*.55),wd=r*.62*(1.-up);
  clear=max(clear,(1.-smoothstep(wd-2.,wd+1.5,abs(d.x)))*step(d.y,0.)*step(up,1.)*(1.-up*.6));
  float by=r*1.7,bn=floor(p.y/by),br=r*(.16+.26*h21(vec2(n+z,bn)))*(1.-up);vec2 e=vec2(p.x-cx-(h21(vec2(bn,n))-.5)*r*.5,p.y-(bn+.5)*by);if(d.y<-r*1.2&&up<1.){float m2=smoothstep(.8,-.8,length(e)-br)*step(1.,br);b=mix(b,vec3(e/max(br,.5),m2),m2);}
  vec2 a=vec2(d.x*(1.+.35*smoothstep(0.,-r*2.,d.y)),d.y<0.?d.y*.62:d.y);float m3=smoothstep(.8,-.8,length(a)-r);b=mix(b,vec3(a/r,m3),m3);}
 float e=length(b.xy);vec4 s=disc(v,max(k[1]*A*(1.-.85*clear),.6));vec2 l=b.xy*(46.+70.*e*e);vec4 w=S(uv(p-l));w.rgb*=1.-.55*smoothstep(.55,1.05,e);w.rgb+=.30*exp(-dot(b.xy+vec2(.34,.46),b.xy+vec2(.34,.46))*16.)*(.3+luma(s.rgb));return mix(s,w,b.z);}`,
  /* Old film in a projector: the picture weaves a little and has dust, hairs and scratches. k: amount, dust, scratches, weave, black gate, flicker */
  film:
    AT
    + `vec4 fx(vec2 v){float A=k[0],n=floor(T*24.);vec2 p=px(v),w=k[3]*A*vec2(stir(vec2(T*1.7,1.),0.).x*2.2+(h11(n+1.)-.5)*.8,stir(vec2(T*2.3,7.),0.).x*2.6+(h11(n+5.)-.5)*1.3);vec4 s=S(uv(p+w));vec3 x=s.rgb;
 x*=1.+A*k[5]*(.09*(h11(n+9.)-.5)+.08*stir(vec2(T*1.9,3.),0.).x)+A*.05*stir(p/170.+h22(vec2(n,2.))*40.,0.).x;
 for(int i=0;i<4;i++){float f=float(i),e=floor(T*(.7+.2*f)+f*.37),h=h21(vec2(e,f+3.)),y=smoothstep(-.25,.25,stir(vec2(p.y/420.+n*.13*f,e+f*9.),0.).x),d=(p.x-(h-.5)*R.x*.96-9.*stir(vec2(T*1.1,f*5.),0.).x)/(.7+.9*h11(e+f));x=mix(x,i<2?vec3(luma(x)*.3+.75):x*.35,exp(-d*d)*y*step(h21(vec2(e,f+8.)),.55)*.55*A*k[2]*(.6+.4*h11(n+f)));}
 for(int i=0;i<8;i++){vec2 h=h22(vec2(n,float(i)*3.7)),d=p-(h-.5)*R;float q=h21(vec2(n+.3,float(i)));if(abs(d.x)+abs(d.y)>160.)continue;d=rot(q*40.)*d;float r=1.4+5.5*pow(q,4.),m;if(i<6){float a=atan(d.y,d.x);m=1.-smoothstep(r-.8,r+.8,length(d)*(1.+.28*sin(a*3.+q*30.)+.2*sin(a*5.+q*70.)));}else m=(1.-smoothstep(.5,1.5,abs(d.y-(q-.5)*.020*d.x*d.x-7.*sin(d.x*.05))))*step(abs(d.x),24.+60.*q)*step(.6,q);x=mix(x,i==2||i==5?vec3(luma(x)*.3+.8):x*.10,m*A*k[1]*step(h11(n+float(i)*11.),.55)*.85);}
 vec2 q=v-.5;x*=1.-.55*A*dot(q,q);float g=sbox(p+w*.35,R*.5-vec2(.021,.020)*R.y,30.)+1.1*stir(p/23.,0.).x+1.4*stir(p/97.,2.).x,m=smoothstep(-4.,4.,g);x=mix(x,x*.03+vec3(.020,.009,.003)*exp(-max(g,0.)/9.),m*k[4]*A);return vec4(max(x,0.),max(s.a,m*k[4]));}`,
  /* An old tube television; it fills its layer. k: amount, curve, line height, roll, switched off 0 to 1 */
  tube:
    AT
    + `vec4 fx(vec2 v){float A=k[0],o=k[4],z=max(k[2],2.),sy=mix(1.,.004,smoothstep(0.,.45,o)),sx=mix(1.,.003,smoothstep(.45,.85,o));vec2 q=v-.5,w=q*(1.+k[1]*dot(q,q)*A*2.),u=w/vec2(sx,sy)+.5;vec2 b=abs(w*R)-R*.5;float edge=sbox(w*R,R*.5-1.,46.*A+.01);
 float roll=fract(u.y+k[3]),seam=k[3]==0.||fract(k[3])==0.?1.:smoothstep(.010,.022,abs(roll-.5)>.48?.5-abs(roll-.5):1.);vec3 x=vec3(0.),t=vec3(0.);float ln=roll*R.y/z,n=floor(ln-.5),e=1.4*A;
 for(int i=0;i<2;i++){float m=n+float(i)+.5,yy=m*z/R.y;vec3 s=vec3(S(vec2(u.x+e/R.x,yy)).r,S(vec2(u.x,yy)).g,S(vec2(u.x-e/R.x,yy)).b);float g=.24+.20*min(luma(s),1.),d=ln-m;x+=s*exp(-d*d/(2.*g*g))*(.40/g);}
 x=mix(S(vec2(u.x,roll)).rgb,x*1.12,A);vec4 h=disc(vec2(u.x,roll),15.);x+=h.rgb*.14*A;x*=1.+A*.10*cos(6.2831853*(gl_FragCoord.x/3.-vec3(0.,1.,2.)/3.));x*=1.+A*.05*stir(vec2(roll*2.6-T*.8,1.),0.).x;
 float in_=step(abs(u.x-.5),.5)*step(abs(u.y-.5),.5)*seam;x*=in_*min(pow(1./sy,.55),9.)*min(pow(1./sx,.35),4.)*(1.-smoothstep(.86,1.,o));if(o>0.){float a=exp(-max(abs(w.y)-.5*sy,0.)*R.y/(6.+26.*smoothstep(.45,.3,o)))*exp(-pow(max(abs(w.x)-.5*sx,0.)*R.x/16.,2.))*smoothstep(.35,.46,o)*(1.-smoothstep(.86,1.,o));x+=vec3(.75,.9,1.)*a*a*1.8;}
 x*=1.-A*.9*dot(q,q);float f=smoothstep(1.,-1.,edge);return vec4(mix(S(v).rgb,x*f+vec3(.0025)*(1.-f),A>0.?1.:0.),1.);}`,
};
/* Numbers a caller may leave out. Something that happens once shows its last state, except that glass is whole and a television is on. */
export const USUAL = {
  blur: [20],
  smear: [60, 0],
  zoom: [0, 0, 0.2],
  spin: [0, 0, 0.2],
  tilt: [0, 160, 260, 22, 0],
  rgb: [8, 0],
  glitch: [0.6, 0, 18, 14],
  mosaic: [24],
  leds: [14, 0.16, 0.3, 1.4, 0.012, 0.15],
  subpixels: [24, 1, 2.6],
  print: [9, 0.5, 1],
  ripple: [0, 0, 300, 90, 1],
  heat: [8, 90, 1, 0],
  glass: [0, 0, 600, 400, 90, 60, 0.35, 0],
  reeds: [60, 1, 0, 0.15],
  kaleido: [6, 0, 1, 0, 0],
  duotone: [1, 1],
  tones: [1, 0, 1],
  xray: [1, 14, 0],
  edges: [1, 1.5, 3, 0],
  lamp: [0, 0, 420, 0.8, 0.06, 1.3, 1, 0],
  relief: [0, 0, 260, 1, 700, 0.2, 0.5, 1.4],
  caustic: [1, 1, 1, 5, 0.35, -2000],
  blinds: [0.5, 9, 0.1, 0, 520, 0.35, 1.2, 0],
  window: [0, 0, 900, 0.45, 2, 3, 1, 0.3],
  sweep: [0, 0.35, 0.1, 1.2],
  star: [180, 4, 0.3, 0.8, 1],
  trails: [260, 0, 0.3, 0.75, 1, 0],
  halation: [1, 30, 0.6],
  flare: [0, 0, 1, 1, 1, 1, 0],
  wet: [240, 0.7, 1, 1, 0.6, 0],
  sort: [1, 1.57, 0.1, 1, 500, 3],
  slit: [0, 0.0625],
  shatter: [0, 0, 0, 1, 1],
  hologram: [1, 5, 4, 0.06],
  dusk: [1, 1, 0, 0],
  rain: [1, 16, 1, 1],
  film: [1, 1, 1, 1, 1, 0.5],
  tube: [1, 0.12, 4, 0, 0],
};

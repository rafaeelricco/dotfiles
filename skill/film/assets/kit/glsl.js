/* GLSL shared by every shader in the kit. */
export const NOISE = `
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
float fbm(vec3 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*noise(p);p=p*2.02+vec3(5.1,7.3,2.7);a*=.5;}return s;}
vec3 h33(vec3 p){vec3 q=fract(p*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yxx)*q.zyx);}
/* gradient noise, about -1 to 1: smoother than noise(), for anything large */
float gn(vec3 p){vec3 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);float r[8];for(int k=0;k<8;k++){vec3 o=vec3(k&1,(k>>1)&1,(k>>2)&1);r[k]=dot(normalize(h33(i+o)*2.-1.+1e-4),f-o);}
 return 1.5*mix(mix(mix(r[0],r[1],u.x),mix(r[2],r[3],u.x),u.y),mix(mix(r[4],r[5],u.x),mix(r[6],r[7],u.x),u.y),u.z);}
float gn(vec2 p){return gn(vec3(p,.5));}
vec2 curl(vec2 p){float e=.01;return vec2(noise(p+vec2(0,e))-noise(p-vec2(0,e)),noise(p-vec2(e,0))-noise(p+vec2(e,0)))/(2.*e);}
/* Noise that stirs: x is its value, about -1 to 1, yz its slope along p. Growing a turns it over like a liquid; moving p carries it along. */
vec3 stir(vec2 p,float a){vec2 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.),d=30.*f*f*(f*(f-2.)+1.),g0,g1,g2,g3;float h;
 h=h21(i)*6.2831853+a;g0=vec2(cos(h),sin(h));h=h21(i+vec2(1,0))*6.2831853+a;g1=vec2(cos(h),sin(h));h=h21(i+vec2(0,1))*6.2831853+a;g2=vec2(cos(h),sin(h));h=h21(i+vec2(1,1))*6.2831853+a;g3=vec2(cos(h),sin(h));
 float A=dot(g0,f),B=dot(g1,f-vec2(1,0)),C=dot(g2,f-vec2(0,1)),D=dot(g3,f-vec2(1,1)),k=A-B-C+D;
 return 1.45*vec3(A+u.x*(B-A)+u.y*(C-A)+u.x*u.y*k,mix(mix(g0,g1,u.x),mix(g2,g3,u.x),u.y)+d*(vec2(B-A,C-A)+u.yx*k));}
/* Where the bit of liquid now at p was a while ago: walks back through eddies of two sizes. b: how far, in units of p */
vec2 back(vec2 p,float t,float b){for(int i=0;i<6;i++){vec3 n=stir(p,t),m=stir(p*2.3+3.7,-t*1.6);p-=b*(vec2(n.z,-n.y)+.42*vec2(m.z,-m.y))/6.;}return p;}
/* x: distance to the nearest cell, y: distance to the nearest edge, zw: the cell's id */
vec4 voronoi(vec2 x){vec2 n=floor(x),f=fract(x),mg,mr;float md=8.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(i,j),r=g+h22(n+g)-f;float d=dot(r,r);if(d<md){md=d;mr=r;mg=g;}}
 float e=8.;for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){vec2 g=mg+vec2(i,j),r=g+h22(n+g)-f;if(dot(mr-r,mr-r)>1e-5)e=min(e,dot(.5*(mr+r),normalize(r-mr)));}return vec4(sqrt(md),e,n+mg);}`;
export const SHAPE = `
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float sbox(vec2 q,vec2 b,float r){vec2 d=abs(q)-b+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
float seg(vec2 p,vec2 a,vec2 b){vec2 d=p-a,e=b-a;return length(d-e*clamp(dot(d,e)/dot(e,e),0.,1.));}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*h*k/6.;}
float bell(float x,float w){return exp(-x*x/(w*w));}`;
/* `lin` is 1 when the film mixes light (the default) and 0 when it mixes display values. */
export const COLOR = `
uniform float lin;
vec3 toLin(vec3 c){return mix(c/12.92,pow((max(c,0.)+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 toGam(vec3 c){return mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));}
vec3 L(vec3 c){return lin>.5?toLin(c):c;}
float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
/* From a display colour to OKLab, and from OKLab to light. */
vec3 lab(vec3 c){c=toLin(c);vec3 l=pow(max(vec3(dot(c,vec3(.4122215,.5363325,.051446)),dot(c,vec3(.2119035,.6806995,.107397)),dot(c,vec3(.0883025,.2817188,.6299787))),1e-7),vec3(1./3.));return vec3(dot(l,vec3(.2104543,.7936178,-.0040720)),dot(l,vec3(1.9779985,-2.4285922,.4505937)),dot(l,vec3(.025904,.7827718,-.8086758)));}
vec3 unlab(vec3 q){vec3 l=vec3(q.x+.3963378*q.y+.2158038*q.z,q.x-.1055613*q.y-.0638542*q.z,q.x-.0894842*q.y-1.2914855*q.z);l*=l*l;return max(vec3(dot(l,vec3(4.0767417,-3.3077116,.2309699)),dot(l,vec3(-1.268438,2.6097574,-.3413194)),dot(l,vec3(-.0041961,-.7034186,1.7076147))),0.);}
/* Mixes two display colours into light. The hue goes straight from one to the other and stays as strong half way as it is at the ends. */
vec3 vivid(vec3 a,vec3 b,float t){vec3 p=lab(a),q=lab(b);float r=length(p.yz),s=length(q.yz),n=mix(r,s,t);vec2 h=mix(p.yz/(r+.02),q.yz/(s+.02),t);return unlab(vec3(mix(p.x,q.x,t),h*n/(length(h)+.12)));}`;
export const LIB = COLOR + NOISE + SHAPE;
/* The net of light that moving water throws on a floor, for red, green and blue. y: place in cells, t: time, e: how far the colours part. */
export const NET = `
vec3 net(vec2 y,float t,float e){vec3 n=stir(y*.42,t*.45),A=vec3(9.),B=A,C=A,D=A,k=1.+e*vec3(-1,0,1);y+=.34*vec2(n.z,-n.y)+.12*stir(y*1.3+5.,-t*.7).yz;vec2 o=floor(y-.5);
 for(int j=-1;j<3;j++)for(int i=-1;i<3;i++){vec2 g=o+vec2(i,j),h=h22(g);float d=length(y-g-.5-.34*vec2(sin(t*(.6+h.x)+h.y*40.),cos(t*(.5+h.y)+h.x*40.)));
  vec3 a=d+.10*sin(t*(.5+h.x)+h.y*23.)*k,b=d+.2*sin(t*(.4+h.y)+h.x*31.+2.)*k,l=step(a,A);B=mix(min(B,a),A,l);A=min(A,a);l=step(b,C);D=mix(min(D,b),C,l);C=min(C,b);}
 return (exp(-(B-A)*17.)*1.1+exp(-(B-A)*4.5)*.35)*smoothstep(.2,.95,A)+(exp(-(D-C)*24.)*.8+exp(-(D-C)*5.)*.2)*smoothstep(.2,.95,C);}`;
/* How much sun comes through a window with twigs in front of it, 0 to 1. o: pixels from the middle of the patch, H: its height, slant: lean of the patch, n: panes across and down, lv: leaves 0 to 1, t: time. Gives the light, and the distance to the patch. */
export const SUNLIT = `
float leaf(vec2 p,vec2 o,float a,float l,float s){vec2 e=rot(a)*(p-o);float x=e.x/l;return 1.-(1.-smoothstep(-s,s,abs(e.y)-l*.30*max(1.-x*x*(1.15-.35*x),-.4)))*smoothstep(1.15,.85,abs(x));}
vec2 sunlit(vec2 o,float H,float slant,vec2 n,float lv,float t){float W=H*.837*n.x/max(n.y,1.);o.x+=o.y*slant;o.y-=o.x*slant*.18;vec2 b=vec2(W,H*.5),z=b*2./n,f=(fract((o/b*.5+.5)*n)-.5)*z;float s=max(5.+9.*(o.y/H+.5),2.),out_=sbox(o,b,3.),m=1.-smoothstep(-s,s,max(sbox(f,z*.5-9.,3.),out_)),wd=.6+.4*sin(t*.37)+.3*sin(t*.83+1.);
 for(int i=0;i<4;i++){float k=float(i),y=(k-1.3)*H*.27,sf=6.+7.*mod(k*1.7,3.),base=-.21+.13*k+.05*wd*sin(t*.9+k*1.9),L=W*(1.5+.35*h11(k+2.));vec2 r=vec2(-W*1.25,y-H*.06);
  for(int j=0;j<9;j++){float g=float(j),v=(g+.6)/9.,bend=base+(.35*v*v+.05*wd*sin(t*1.7+k*2.+v*3.)),an=bend+(mod(g,2.)<.5?1.:-1.)*(.75+.25*h21(vec2(k,g)))+.16*wd*sin(t*(2.1+h21(vec2(g,k)))+g*1.3+k),l=H*.075*(1.1-.45*v)*(.8+.5*h21(vec2(g,k+4.)));m*=mix(1.,leaf(o,r+L*v*vec2(cos(bend),sin(bend))+l*.95*vec2(cos(an),sin(an)),-an,l,sf),lv*.92);}
  float v=clamp((o.x-r.x)/L,0.,1.);m*=1.-lv*.7*(1.-smoothstep(1.5,1.5+sf,abs(o.y-r.y-L*v*sin(base+.35*v*v))))*step(r.x,o.x)*step(o.x,r.x+L*.95);}
 return vec2(m,out_);}`;

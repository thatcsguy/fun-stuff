// The camera, the stock and the projector: the park is printed in two dyes, with grain, weave and wear. Where the picture's alpha is 0 (the lollipop) the
// print is left out and the real colour comes through. From Theo's film, with the noise in a texture so that a phone can keep up.
import { GLSL3, Mesh, OrthographicCamera, PlaneGeometry, RawShaderMaterial, Scene, UnsignedByteType, Vector2, Vector3, WebGLRenderTarget, LinearFilter, NoColorSpace } from '../lib/three.module.js';

const VS = `in vec3 position; in vec2 uv; out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const FS = `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o;
uniform sampler2D show, noise, halo; uniform vec2 res, slip, face; uniform vec3 inkA, inkB; uniform float frame, aspect, calm, dim, iris, wear;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  float S=res.y/1600., two=floor(frame/2.); vec2 px=1./res;
  vec2 wv=vec2(sin(frame*.21)*.5+(h(vec2(frame,1.))-.5)*.8, sin(frame*.13+1.)*.6+(h(vec2(frame,2.))-.5)*1.1)*px*S*1.2*calm, uv=vUv+wv+slip*.35;
  vec2 mis=(vec2(1.05,.45)+vec2(sin(frame*.05),cos(frame*.07))*.4)*px*S*1.2+(vUv-.5)*.0011;
  mis-=slip*smoothstep(.10,.30,length((vUv-face)*vec2(aspect,1.)));                       // a knock parts the two colours, but never his face
  vec4 a=texture(show,uv), b=texture(show,uv+mis); vec3 ca=a.rgb;
  float R=dot(a.rgb,vec3(.86,.14,0.)), B=dot(b.rgb,vec3(0.,.58,.42)); vec3 hl=texture(halo,uv).rgb; R+=hl.r*.16; B+=hl.g*.05;
  vec2 v=(vUv-.5)*vec2(.95,.9); float vig=1.-dot(v,v)*.62, fl=1.+((h(vec2(frame,9.))-.5)*.04)*calm, un=1.+(texture(noise,vUv*.012+frame*.0001).r-.5)*.08;
  R*=fl*un*vig*dim; B*=fl*un*vig*dim;
  vec2 gp=vUv*res/(256.*1.5*max(S,.6)); vec4 g=texture(noise,gp+vec2(h(vec2(frame,3.)),h(vec2(frame,5.)))), g2=texture(noise,gp*.53+vec2(h(vec2(frame,7.)),h(vec2(frame,6.))));
  R+=((g.r+g2.r)*.5-.5)*.15*(.35+R*(1.35-R)); B+=((g.g+g2.g)*.5-.5)*.12*(.35+B*(1.35-B)); R=clamp(R,0.,1.); B=clamp(B,0.,1.);
  vec3 c=mix(inkA,vec3(1.),R)*mix(inkB,vec3(1.),B); c=c*vec3(1.,.985,.93)+vec3(.022,.026,.024);
  // what the film cannot print
  c=mix(ca*vig*dim*(1.+(g.b-.5)*.10),c,a.a);
  if(wear>0.){
    for(int i=0;i<2;i++){ float k=floor(frame/(9.+float(i)*7.))+float(i)*31.; if(h(vec2(k,4.))<.4){ float x=h(vec2(k,6.))+sin(frame*.5+k)*.0006, d=abs(vUv.x-x)*res.x/S, on=smoothstep(.35,.6,texture(noise,vec2(k*.13,vUv.y*.03+frame*.01)).r); c+=vec3(.5,.51,.42)*smoothstep(1.4,.2,d)*on*.28*wear; } }
    for(int i=0;i<4;i++){ vec2 k=vec2(frame*3.1+float(i)*17.,float(i)); if(h(k)<.34){ vec2 d=(vUv-vec2(h(k+1.),h(k+2.)))*vec2(aspect,1.); float r=.0009+.0032*pow(h(k+4.),5.); c=mix(c,h(k+5.)<.5?vec3(.06,.08,.07):vec3(.97,.95,.86),smoothstep(r,r*.5,length(d*vec2(1.,.6+h(k+7.))))*.85*wear); } }
  }
  // the iris closes on him at the end, as it must
  if(iris<1.){ float d=length((vUv-face)*vec2(aspect,1.))+(texture(noise,vUv*.02).r-.5)*.006, r=iris*1.25; c=mix(vec3(.03,.045,.045),c,smoothstep(r,r-.004,d)); }
  vec2 q=(vUv-.5)*vec2(aspect,1.), hb=vec2(aspect,1.)*.5-vec2(.006), dq=abs(q)-hb+.034; float sd=length(max(dq,0.))+min(max(dq.x,dq.y),0.)-.034+(texture(noise,q*.17).r-.5)*.0026;
  o=vec4(mix(vec3(.012,.013,.012),c*(1.-.3*smoothstep(-.012,0.,sd)),smoothstep(.0015,-.0015,sd)),1.);
}`;
const BLUR = `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o; uniform sampler2D src; uniform vec2 dir; uniform float pick;
void main(){ vec4 s=vec4(0.); float w=0.; for(int i=-4;i<=4;i++){ float k=exp(-float(i*i)/8.); vec3 c=texture(src,vUv+dir*float(i)*1.4).rgb; if(pick>.5) c*=smoothstep(.78,1.,max(c.r,max(c.g,c.b))); s.rgb+=c*k; w+=k; } o=vec4(s.rgb/w,1.); }`;

export class Film {
  constructor(renderer, noise) {
    this.r = renderer; const T = (samples, depth) => { const t = new WebGLRenderTarget(4, 4, { type: UnsignedByteType, samples, depthBuffer: depth, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false }); t.texture.colorSpace = NoColorSpace; return t; };
    this.show = T(4, true); this.h1 = T(0, false); this.h2 = T(0, false); this.bloom = true;
    this.u = { show: { value: this.show.texture }, noise: { value: noise }, halo: { value: this.h1.texture }, res: { value: new Vector2() }, slip: { value: new Vector2() }, face: { value: new Vector2(0.5, 0.35) }, inkA: { value: new Vector3(0.05, 0.615, 0.73) }, inkB: { value: new Vector3(0.93, 0.18, 0.07) }, frame: { value: 0 }, aspect: { value: 0.56 }, calm: { value: 1 }, dim: { value: 1 }, iris: { value: 1 }, wear: { value: 1 } };
    this.b = { src: { value: null }, dir: { value: new Vector2() }, pick: { value: 0 } };
    const M = (f, u) => new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: VS, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false });
    this.print = M(FS, this.u); this.blur = M(BLUR, this.b); this.quad = new Mesh(new PlaneGeometry(2, 2), this.print); this.quad.frustumCulled = false; this.scene = new Scene(); this.scene.add(this.quad); this.cam = new OrthographicCamera();
  }
  fit(w, h) { this.show.setSize(w, h); this.h1.setSize(Math.ceil(w / 6), Math.ceil(h / 6)); this.h2.setSize(Math.ceil(w / 6), Math.ceil(h / 6)); this.u.res.value.set(w, h); this.u.aspect.value = w / h; }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  render(scene, camera, clear) {
    const r = this.r; r.setRenderTarget(this.show); r.setClearColor(clear, 1); r.clear(); r.render(scene, camera);
    if (this.bloom) { this.b.src.value = this.show.texture; this.b.dir.value.set(1 / this.h1.width, 0); this.b.pick.value = 1; this.pass(this.blur, this.h2); this.b.src.value = this.h2.texture; this.b.dir.value.set(0, 1 / this.h1.height); this.b.pick.value = 0; this.pass(this.blur, this.h1); }
    this.pass(this.print, null);
  }
}

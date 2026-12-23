import numpy as np, cv2, math, os
R=np.random.default_rng(4); N=1024; O=os.path.expanduser('~/game/site/assets/tex/'); os.makedirs(O,exist_ok=True)
fy=np.fft.fftfreq(N)[:,None]*N; fx=np.fft.fftfreq(N)[None,:]*N
def noise(beta=1.8,lo=1,hi=512,ax=1,ay=1,seed=None):
    r=np.random.default_rng(seed) if seed is not None else R
    f=np.sqrt((fx/ax)**2+(fy/ay)**2); a=np.where((f>=lo)&(f<=hi),1/np.maximum(f,.5)**(beta/2+.5),0)
    n=np.fft.ifft2(np.fft.fft2(r.standard_normal((N,N)))*a).real; n-=n.mean(); return (n/n.std()).astype(np.float32)
def sm(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def warp(img,dx,dy):
    y,x=np.mgrid[0:N,0:N].astype(np.float32); return cv2.remap(img.astype(np.float32),((x+dx)%N).astype(np.float32),((y+dy)%N).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
def normal(h,s):
    gx=(np.roll(h,-1,1)-np.roll(h,1,1))*s; gy=(np.roll(h,-1,0)-np.roll(h,1,0))*s; n=np.stack([-gx,gy,np.ones_like(h)],-1); return n/np.linalg.norm(n,axis=-1,keepdims=True)
def save(name,alb,rough,h,ns,metal=None,q=88):
    if alb is not None: cv2.imwrite(O+name+'_a.webp',(np.clip(alb,0,1)[...,::-1]*255+.5).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,q])
    n=normal(h,ns); z=np.stack([n[...,0]*.5+.5,n[...,1]*.5+.5,np.clip(rough,0,1)],-1)
    cv2.imwrite(O+name+'_n.webp',(np.clip(z,0,1)[...,::-1]*255+.5).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,91])
def mix(a,b,t): t=t[...,None]; return np.array(a)*(1-t)+np.array(b)*t
def lines(n,L,seed,thick=1,ang=None):
    im=np.zeros((N*1,N),np.float32); r=np.random.default_rng(seed)
    for i in range(n):
        x,y=r.uniform(0,N,2); a=r.uniform(0,TAU) if ang is None else r.normal(ang,.25); l=r.exponential(L); c=r.normal(0,.25)
        P=[]; 
        for t in np.linspace(0,1,8): P.append((x,y)); x+=math.cos(a)*l/7; y+=math.sin(a)*l/7; a+=c/7
        P=np.array(P); v=float(r.uniform(.25,1))
        for ox in(-N,0,N):
            for oy in(-N,0,N): 
                Q=((P+[ox,oy])*16).astype(np.int32)
                if Q.max()>0 and Q.min()<N*16: 
                    t=np.zeros((1,)); cv2.polylines(im,[Q],False,v,thick,cv2.LINE_AA,4)
    return im
TAU=2*math.pi
# metal: neutral albedo, tinted in engine
s1=lines(900,90,1); s2=lines(260,200,2); smudge=noise(2.6,1,60,seed=5); fine=noise(.4,60,512,seed=6); pit=sm(1.9,3.0,noise(1.0,20,300,seed=7)); tar=sm(.0,3.2,noise(2.4,2,120,seed=8))
alb=.93+.05*noise(2,1,100,seed=9)*.5-.16*tar*.6-.25*pit; alb=np.repeat(np.clip(alb,0,1)[...,None],3,2); alb*=mix((1,1,1),(1.0,.90,.74),np.clip(tar,0,1)*.8)
save('metal',alb,.42+.085*smudge+.02*fine+.16*s1+.22*s2*.5+.22*tar+.3*pit,.35*fine*.12-.5*s1-.8*s2-1.2*pit+.4*noise(2,3,30,seed=10)*.4,.22)
# patinated copper
b=noise(2.0,2,300,seed=11); drip=noise(1.6,2,300,ax=3,ay=.5,seed=12); m=sm(-2.0,.3,b*.6+drip*.8); m2=sm(.4,1.6,noise(1.8,4,400,seed=13))
c=mix((.30,.20,.13),(.15,.39,.33),m); c=c*(1-m2[...,None]*.55)+np.array((.42,.66,.55))*m2[...,None]*.55; c*=(1+.10*noise(1,10,400,seed=14))[...,None]
save('patina',c,.38+.38*m+.08*b*.5,.6*b*.5+1.3*m*.8+.35*fine*.4,.35)
# wood, grain along u
g=noise(1.5,1,500,ax=.045,ay=1,seed=20); lg=noise(2.4,1,14,ax=.25,ay=1,seed=21); por=sm(1.0,2.6,noise(.5,60,512,ax=.05,ay=1,seed=22)); fig=noise(2,2,24,ax=.5,ay=.5,seed=23)
y=np.mgrid[0:N,0:N][0]/N; w=warp(np.repeat((.5+.5*np.sin(TAU*y*9+0))[:,:],1,1).astype(np.float32),0*lg,lg*46+g*3)
t=np.clip(.45+.22*g*.6+.30*(w-.5)+.07*fig,0,1); c=mix((.105,.028,.014),(.42,.150,.062),t); c*=(1-.55*por)[...,None]
save('wood',c**.92,.30+.10*por+.05*g*.5+.05*smudge*.6,-1.3*por+.18*g,.25)
# green marble
def veins(seed,wd,k=60,lo=1,hi=40):
    n=noise(4.2,lo,hi,seed=seed); n=warp(n,noise(3,2,60,seed=seed+50)*k*.35,noise(3,2,60,seed=seed+70)*k*.35); return np.exp(-(np.abs(n)/wd)**1.0)
v1=veins(30,.045); v2=veins(31,.028,40,3,60); v3=veins(32,.10,90,1,12); cl=noise(2.2,1,60,seed=33)
c=mix((.012,.055,.044),(.045,.17,.135),np.clip(.4+.25*cl,0,1)); c=c*(1-(.55*v3)[...,None])+np.array((.10,.28,.23))*(.55*v3)[...,None]; vv=np.clip(.75*v1*sm(-.8,1,noise(2,1,8,seed=35))+.5*v2*sm(0,1.2,noise(2,1,10,seed=34)),0,1)
c=c*(1-vv[...,None])+np.array((.62,.72,.62))*vv[...,None]
save('marble',c**.8,.10+.05*np.clip(smudge,0,3)*.5+.07*vv,.0*cl+.1*fine*.0,.05)
# cream marble
c=mix((.80,.76,.68),(.66,.61,.53),np.clip(.4+.3*cl,0,1)); vv=np.clip(.6*v1+.35*v2,0,1); c=c*(1-vv[...,None])+np.array((.33,.27,.21))*vv[...,None]
save('marblew',c,.14+.05*smudge*.4,cl*0,.05)
# plaster
save('plaster',np.repeat((.62+.05*noise(2,1,200,seed=40))[...,None],3,2)*np.array((1,.93,.8)),.85+0*cl,noise(1.6,4,400,seed=41),.25)
# leather
import scipy.ndimage as nd
P=R.uniform(0,N,(5200,2)); I=np.zeros((N,N),np.uint8); 
pp=np.concatenate([P+[a*N,b*N] for a in(-1,0,1) for b in(-1,0,1)]); pp=pp[(pp>-60).all(1)&(pp<N+60).all(1)]
from scipy.spatial import cKDTree
yy,xx=np.mgrid[0:N,0:N]; d,_=cKDTree(pp).query(np.stack([xx.ravel(),yy.ravel()],1),k=2); cell=(d[:,1]-d[:,0]).reshape(N,N); cr=1-sm(0,4.5,cell); cr=cv2.GaussianBlur(cr.astype(np.float32),(0,0),1)
wn=noise(2.2,2,60,seed=43); c=mix((.24,.045,.035),(.13,.020,.018),np.clip(.4+.3*wn+.3*cr,0,1)); save('leather',c**.9,.40+.18*cr+.06*wn,-1.5*cr+.5*wn*.3,.5)
# wool twill (neutral, tinted)
u=np.arange(N); X,Y=np.meshgrid(u,u); tw=.5+.5*np.sin(TAU*(X+Y)/8); th=.5+.5*np.sin(TAU*(X-Y)/ (8/3)*.5); fz=noise(.6,30,512,seed=44); wv=.72+.13*tw+.06*fz*.8+.05*wn
save('wool',np.repeat(np.clip(wv,0,1)[...,None],3,2),.9+0*wv,1.2*tw+.35*fz,.35)
# damask wallpaper: drawn once, tiled 2x2 half-drop
S=N; im=np.zeros((S,S),np.uint8)
import cairocffi as cairo
def damask():
    sf=cairo.ImageSurface(cairo.FORMAT_A8,S,S); x=cairo.Context(sf); x.set_line_cap(1); x.set_line_join(1)
    def motif():
        # stylised coffee branch + gear rosette, mirrored
        for sx in(-1,1):
            x.save(); x.scale(sx,1)
            x.set_line_width(9)
            x.move_to(0,250); x.curve_to(60,190,150,150,120,40); x.curve_to(100,-40,20,-40,30,20); x.stroke()
            x.move_to(0,200); x.curve_to(30,150,60,120,46,70); x.stroke()
            for (a,b,r) in((118,60,.4),(95,-15,-.6),(135,110,1.0),(70,175,1.7),(150,20,-.2)):
                x.save(); x.translate(a,b); x.rotate(r); x.move_to(0,0); x.curve_to(20,-30,60,-28,78,0); x.curve_to(60,22,20,22,0,0); x.fill(); x.restore()
            for(a,b) in((62,40),(80,62),(52,72)):
                x.save(); x.translate(a,b); x.scale(1,1.35); x.arc(0,0,9,0,7); x.fill(); x.restore()
            x.move_to(0,-90); x.curve_to(70,-110,95,-190,0,-260); x.curve_to(40,-190,40,-130,0,-90); x.fill()
            x.move_to(8,-250); x.curve_to(60,-262,110,-240,120,-190); x.set_line_width(7); x.stroke()
            x.restore()
        for i in range(12):
            a=i*TAU/12; x.save(); x.translate(0,-30); x.rotate(a); x.rectangle(-6,-54,12,18); x.fill(); x.restore()
        x.set_line_width(10); x.arc(0,-30,36,0,7); x.stroke(); x.arc(0,-30,13,0,7); x.fill()
    for cx in(0,S):
        for cy in(0,S): x.save(); x.translate(cx,cy); x.scale(.96,.96); motif(); x.restore()
    x.save(); x.translate(S/2,S/2); x.scale(.96,.96); motif(); x.restore()
    return np.frombuffer(sf.get_data(),np.uint8).reshape(S,-1)[:S,:S].astype(np.float32)/255
D=damask(); D2=cv2.GaussianBlur(D,(0,0),1.2); wr=sm(-1.4,.2,noise(1.6,3,300,seed=46)); D3=D2*(.55+.45*wr)
c=mix((.030,.105,.092),(.105,.215,.165),D3); c*=(1+.05*noise(2,1,60,seed=47))[...,None]; save('damask',c**.95,.80-.42*D3,1.4*D2+.2*fz*.5,.35)
# encaustic tile, one 0.5m block of 4x4 -> octagon + dots
sf=cairo.ImageSurface(cairo.FORMAT_RGB24,N,N); x=cairo.Context(sf); q=N/2
CR=(.70,.64,.53);GR=(.075,.17,.145);OX=(.27,.065,.05);BK=(.055,.055,.055)
x.set_source_rgb(*CR); x.paint(); GH=cairo.ImageSurface(cairo.FORMAT_A8,N,N); g2=cairo.Context(GH); g2.set_line_width(7)
def poly(cx,P,fill=None):
    cx.move_to(*P[0]); [cx.line_to(*p) for p in P[1:]]; cx.close_path()
def T(cx0,cy0,PTS,col):
    for ox in(-N,0,N):
        for oy in(-N,0,N):
            Q=[(cx0+a+ox,cy0+b+oy) for a,b in PTS]
            if max(p[0] for p in Q)<-8 or min(p[0] for p in Q)>N+8 or max(p[1] for p in Q)<-8 or min(p[1] for p in Q)>N+8: continue
            poly(x,Q); x.set_source_rgb(*col); x.fill(); poly(g2,Q); g2.stroke()
h=q/2; e=h*.42
for i in(0,1):
    for j in(0,1):
        cx0,cy0=i*q+h,j*q+h; oc=[(-h,-h+e),(-h+e,-h),(h-e,-h),(h,-h+e),(h,h-e),(h-e,h),(-h+e,h),(-h,h-e)]
        T(cx0,cy0,oc,CR if (i+j)%2 else (.62,.565,.46)); k=.56; T(cx0,cy0,[(a*k,b*k) for a,b in oc],GR if (i+j)%2==0 else OX); 
        st=[]; 
        for t in range(16): a=t*TAU/16; r=h*(.44 if t%2==0 else .19); st.append((r*math.cos(a),r*math.sin(a)))
        T(cx0,cy0,st,CR); T(i*q,j*q,[(-e,0),(0,-e),(e,0),(0,e)],BK)
A=np.frombuffer(sf.get_data(),np.uint8).reshape(N,N,4)[...,2::-1]/255.; G=np.frombuffer(GH.get_data(),np.uint8).reshape(N,-1)[:N,:N]/255.
G=cv2.GaussianBlur(G.astype(np.float32),(0,0),1.4); wear=noise(1.7,2,300,seed=50); sp=sm(1.7,2.6,noise(.8,30,400,seed=51))
c=A*(1+.07*wear)[...,None]*(1-.35*sp)[...,None]; c=c*(1-G[...,None])+np.array((.10,.085,.07))*G[...,None]; c*=(.93+.07*sm(-1,1,smudge))[...,None]
save('tile',c**1.0,.20+.55*G+.09*np.clip(wear,-1,2)+.1*sp,-2.2*G-.4*sp+.05*fine,.5)
# rug
sf=cairo.ImageSurface(cairo.FORMAT_RGB24,N,N); x=cairo.Context(sf); x.set_source_rgb(.21,.028,.03); x.paint()
def ros(cx0,cy0,s):
    for (r,n,c_) in((1,16,(.55,.36,.13)),(.82,16,(.045,.10,.085)),(.6,8,(.55,.36,.13)),(.46,8,(.24,.03,.03)),(.25,12,(.62,.5,.32))):
        for t in range(n*2):
            a=t*math.pi/n; rr=s*r*(1 if t%2 else .84); (x.line_to if t else x.move_to)(cx0+rr*math.cos(a),cy0+rr*math.sin(a))
        x.close_path(); x.set_source_rgb(*c_); x.fill()
for cx0 in(0,N):
    for cy0 in(0,N): ros(cx0,cy0,210)
ros(N/2,N/2,210)
for cx0,cy0 in((N/2,0),(N/2,N),(0,N/2),(N,N/2)): ros(cx0,cy0,95)
A=np.frombuffer(sf.get_data(),np.uint8).reshape(N,N,4)[...,2::-1]/255.; kn=(.5+.5*np.sin(TAU*X/8))*(.5+.5*np.sin(TAU*Y/8))
save('rug',np.clip(A*(.72+.4*kn+.10*fz+.08*wn)[...,None],0,1),.95+0*kn,1.3*kn+.6*fz,.4)
# generic tileable noise for steam/dust/cloud shaders
n1=noise(2.0,2,300,seed=60);n2=noise(2.0,2,300,seed=61);n3=noise(1.0,8,500,seed=62); k=np.stack([n1,n2,n3],-1)*.17+.5
cv2.imwrite(O+'noise.webp',(np.clip(cv2.resize(k,(512,512),interpolation=cv2.INTER_AREA),0,1)*255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,90])

# brocade: neutral, tinted per patron
b2=cv2.resize(np.tile(D,(2,2)),(N,N),interpolation=cv2.INTER_AREA); b2=cv2.GaussianBlur(b2,(0,0),.7); st=.5+.5*np.sin(TAU*X/4); ss_=.5+.5*np.sin(TAU*Y/4)
v=.50+.10*st*(1-b2)+.42*b2*(.85+.15*ss_)+.03*fz; save('brocade',np.repeat(np.clip(v,0,1)[...,None],3,2),.82-.42*b2,1.1*b2+.35*st*(1-b2)+.3*ss_*b2,.45)

"""extra surfaces for the memory places: cobbles, brick, dressed stone, snow/frost"""
exec(open('textures.py').read().split("# metal: neutral albedo")[0])
from scipy.spatial import cKDTree
def cobble():
    r=np.random.default_rng(3); rows=11; P=[]
    for j in range(rows):
        n=9; 
        for i in range(n): P.append(((i+.5*(j%2)+r.uniform(-.13,.13))*N/n,(j+.5+r.uniform(-.10,.10))*N/rows))
    P=np.array(P); k=len(P); Q=np.concatenate([P+[a*N,b*N] for a in(-1,0,1) for b in(-1,0,1)]); w=noise(1.6,4,60,seed=90)*5; w2=noise(1.6,4,60,seed=91)*5
    yy,xx=np.mgrid[0:N,0:N]; d,ix=cKDTree(Q).query(np.stack([(xx+w).ravel(),(yy+w2).ravel()],1),k=2); e=(d[:,1]-d[:,0]).reshape(N,N); c=(ix[:,0]%k).reshape(N,N)
    h=np.clip(e/34,0,1); dome=1-(1-h)**2.4; tone=r.uniform(.55,1.15,k)[c]; hue=r.uniform(-1,1,k)[c]; tl=r.normal(0,.35,(k,2)); 
    f=noise(1.2,20,500,seed=92); g=noise(2,2,80,seed=93); gap=1-sm(.0,.22,h); a=np.stack([.30+.02*hue,.31+0*hue,.33-.02*hue],-1)*tone[...,None]*(1+.10*f+.10*g)[...,None]*.9
    a=a*(1-gap[...,None])+np.array((.05,.048,.045))*gap[...,None]; save('cobble',a,.30+.25*gap+.06*f+.10*sm(-.5,1.5,g),dome*9+tone*2+.25*f+(tl[c]*np.stack([(xx-P[c][...,0]+N/2)%N-N/2,(yy-P[c][...,1]+N/2)%N-N/2],-1)/60).sum(-1),.30)
def brick():
    r=np.random.default_rng(4); R_=16; C=6; yy,xx=np.mgrid[0:N,0:N].astype(float); w=noise(1.5,6,200,seed=95)*1.3; y=(yy+w)/N*R_; j=np.floor(y).astype(int)%R_; x=(xx+w)/N*C+.5*(j%2); i=np.floor(x).astype(int)%C
    fx_=x-np.floor(x); fy_=y-np.floor(y); ex=np.minimum(fx_,1-fx_)*N/C; ey=np.minimum(fy_,1-fy_)*N/R_; e=np.minimum(ex,ey); m=sm(2.6,6.5,e); t=r.uniform(.55,1.2,(R_,C))[j,i]; hu=r.uniform(0,1,(R_,C))[j,i]
    f=noise(1.1,20,500,seed=96); g=noise(2.1,2,60,seed=97); soot=sm(-.6,1.8,g); b=mix((.33,.135,.085),(.22,.12,.10),hu)*t[...,None]*(1+.13*f)[...,None]; b*=(1-.45*soot)[...,None]
    a=b*m[...,None]+np.array((.23,.21,.18))*(1-.4*soot)[...,None]*(1-m[...,None]); save('brick',a,.78-.05*f+.05*(1-m),m*4+.6*f+r.uniform(-1,1,(R_,C))[j,i]*1.0,.28)
def stone():
    r=np.random.default_rng(5); R_=4; C=2; yy,xx=np.mgrid[0:N,0:N].astype(float); w=noise(1.6,4,120,seed=98)*1.6; y=(yy+w)/N*R_; j=np.floor(y).astype(int)%R_; x=(xx+w)/N*C+.5*(j%2); i=np.floor(x).astype(int)%C
    fx_=x-np.floor(x); fy_=y-np.floor(y); e=np.minimum(np.minimum(fx_,1-fx_)*N/C,np.minimum(fy_,1-fy_)*N/R_); m=sm(2,9,e); t=r.uniform(.82,1.1,(R_,C))[j,i]; f=noise(1.0,20,500,seed=99); g=noise(2.1,2,60,seed=100); pit=sm(1.4,2.4,noise(1.2,20,300,seed=101)); st=sm(.2,1.8,noise(2,2,60,ax=2.4,ay=.5,seed=102))
    a=mix((.42,.41,.38),(.30,.32,.31),np.clip(.5+.3*g,0,1))*t[...,None]*(1+.07*f-.25*pit-.3*st)[...,None]; a=a*(.45+.55*m)[...,None]; save('stone',a,.72+.06*f-.12*st,m*5+.7*f-2.5*pit+.8*g,.26)
cobble(); brick(); stone()
for n in('cobble','brick','stone'): print(n,os.path.getsize(O+n+'_a.webp'),os.path.getsize(O+n+'_n.webp'))
a=cv2.hconcat([cv2.resize(cv2.imread(O+n+'_'+k+'.webp'),(400,400),interpolation=cv2.INTER_AREA) for n in('cobble','brick','stone') for k in 'an']); cv2.imwrite('/tmp/sheet.jpg',a)

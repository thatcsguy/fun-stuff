import numpy as np, os, subprocess, urllib.request, concurrent.futures as cf, scipy.signal as ss
SR=44100; C=os.path.expanduser('~/game/audio/cache'); os.makedirs(C,exist_ok=True); NM=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B']
def name(m): return NM[m%12]+str(m//12-1)
def midi(s):
    k=s[:-1].replace('C#','Db').replace('D#','Eb').replace('F#','Gb').replace('G#','Ab').replace('A#','Bb'); return NM.index(k)+12*(int(s[-1])+1)
_c={}
def note(inst,m):
    m=int(np.clip(m,21,108)); k=(inst,m)
    if k in _c: return _c[k]
    p=f'{C}/{inst}_{m}.mp3'
    if not os.path.exists(p):
        for t in range(4):
            r=subprocess.run(['curl','-sfL','--max-time','40','-o',p,f'https://raw.githubusercontent.com/gleitz/midi-js-soundfonts/gh-pages/FluidR3_GM/{inst}-mp3/{name(m)}.mp3']); 
            if r.returncode==0: break
    a=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',p,'-f','f32le','-ac','1','-ar',str(SR),'-'],capture_output=True).stdout,np.float32).copy()
    i=np.argmax(np.abs(a)>.01*np.abs(a).max()); a=a[max(0,i-20):]; a/=np.abs(a).max()+1e-9; _c[k]=a; return a
def prefetch(L):
    with cf.ThreadPoolExecutor(12) as e: list(e.map(lambda k:note(*k),L))
rng=np.random.default_rng(2)
def ir(T=2.4,br=3200,seed=1):
    r=np.random.default_rng(seed); n=int(T*SR); t=np.arange(n)/SR; x=r.standard_normal((n,2))*np.exp(-6.2*t/T)[:,None]; b,a=ss.butter(1,br/(SR/2)); x=ss.lfilter(b,a,x,axis=0); b,a=ss.butter(1,180/(SR/2),'high'); x=ss.lfilter(b,a,x,axis=0); x[:int(.012*SR)]*=.15; return x/np.sqrt((x**2).sum(0))
class Mix:
    def __init__(s,beats,bpm,swing=0): s.spb=60/bpm; s.L=int(round(beats*s.spb*SR)); s.dry=np.zeros((s.L+SR*8,2),np.float32); s.wet=np.zeros_like(s.dry); s.sw=swing; s.ev=[]
    def t(s,b): 
        f=b%1; i=b-f
        if s.sw and abs(f-.5)<.02: f=.5+s.sw
        return (i+f)*s.spb
    def n(s,inst,m,b,d,v=.6,pan=0,rev=.25,rel=.18,det=0,hum=.006): s.ev.append((inst,midi(m) if isinstance(m,str) else m,b,d,v,pan,rev,rel,det,hum))
    def raw(s,x,sec,v,pan=0,rev=.1):
        i=int(sec*SR); 
        if i<0 or i>=len(s.dry): return
        x=x[:len(s.dry)-i]; g=np.array([np.cos((pan+1)*np.pi/4),np.sin((pan+1)*np.pi/4)])*v; y=x[:,None]*g; s.dry[i:i+len(x)]+=y; s.wet[i:i+len(x)]+=y*rev
    def render(s,T=2.4,wet=.9,gain=1.0,br=3200):
        prefetch({(e[0],int(np.clip(e[1],21,108))) for e in s.ev})
        for inst,m,b,d,v,pan,rev,rel,det,hum in s.ev:
            a=note(inst,m); L=int((d*s.spb+rel)*SR); x=a[:L].copy()
            if len(x)<L and inst in SUS: # loop sustain
                k=len(a); q=a[int(k*.35):int(k*.75)]; f=int(.05*SR); w=np.linspace(0,1,f); 
                while len(x)<L: x[-f:]=x[-f:]*(1-w)+q[:f]*w; x=np.concatenate([x,q[f:]])
                x=x[:L]
            r=min(len(x),int(rel*SR)); x[-r:]*=np.linspace(1,0,r)**1.5; at={**dict.fromkeys(BOW,.07)}.get(inst,0)
            if at: q=min(len(x),int(at*SR)); x[:q]*=np.linspace(0,1,q)
            s.raw(x,s.t(b)+rng.normal(0,hum)+.02,v*(1+rng.normal(0,.05)),pan,rev)
        R=ir(T,br); w=np.stack([ss.fftconvolve(s.wet[:,c],R[:,c]) for c in(0,1)],1)[:len(s.dry)]; y=s.dry+w*wet; tail=y[s.L:].copy(); y=y[:s.L]; 
        while len(tail): k=min(len(tail),s.L); y[:k]+=tail[:k]; tail=tail[k:]
        y=ss.sosfilt(ss.butter(2,28/(SR/2),'high',output='sos'),np.concatenate([y[-SR:],y]),axis=0)[SR:]; y/=np.percentile(np.abs(y),99.6)/.62*1/gain; return np.tanh(y*1.05)/1.02
SUS={'cello','violin','viola','clarinet','accordion','string_ensemble_1','string_ensemble_2','choir_aahs','french_horn','bassoon','oboe','flute','contrabass','voice_oohs','pad_2_warm','trombone','tuba','muted_trumpet','tremolo_strings','tango_accordion','brass_section'}
BOW=('cello','violin','viola','string_ensemble_1','string_ensemble_2','choir_aahs','voice_oohs','pad_2_warm','french_horn')
def save(y,p,br='112k',loop=True):
    if loop: g=int(.15*SR); y=np.concatenate([y[-g:],y,y[:g]])
    subprocess.run(['ffmpeg','-y','-v','error','-f','f32le','-ac',str(y.shape[1] if y.ndim>1 else 1),'-ar',str(SR),'-i','-','-codec:a','libmp3lame','-b:a',br,p],input=y.astype(np.float32).tobytes(),check=True)
# percussion synths
def nz(n,lo,hi): 
    x=rng.standard_normal(n); return ss.sosfilt(ss.butter(2,[lo/(SR/2),min(.98,hi/(SR/2))],'band',output='sos'),x)
def brush(d=.16,lo=2500,hi=9000): n=int(d*SR); t=np.arange(n)/SR; x=nz(n,lo,hi)*np.exp(-t/(d*.3))*np.minimum(1,t/.006); return x/np.abs(x).max()
def tick(f=2600,d=.05): n=int(d*SR); t=np.arange(n)/SR; x=(np.sin(6.283*f*t)+.6*np.sin(6.283*f*1.53*t))*np.exp(-t/.007)+.3*nz(n,3000,9000)*np.exp(-t/.002); return x/np.abs(x).max()
def kick(f=52,d=.3): n=int(d*SR); t=np.arange(n)/SR; return np.sin(6.283*(f*t+38*.03*(1-np.exp(-t/.03))))*np.exp(-t/.09)
def modal(fs,ds,amps,d=1.0,click=.2): n=int(d*SR); t=np.arange(n)/SR; x=sum(a*np.sin(6.283*f*t+i)*np.exp(-t/q) for i,(f,q,a) in enumerate(zip(fs,ds,amps))); x+=click*rng.standard_normal(n)*np.exp(-t/.0015); return x/np.abs(x).max()

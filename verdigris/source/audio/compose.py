from synth import *
O=os.path.expanduser('~/game/site/assets/audio/'); os.makedirs(O,exist_ok=True)
def ch(root,q): r=midi(root); return [r+i for i in {'m':(0,3,7),'M':(0,4,7),'7':(0,4,7,10),'m7':(0,3,7,10),'M7':(0,4,7,11),'m6':(0,3,7,9),'dim':(0,3,6,9),'m9':(0,3,7,10,14),'sus':(0,5,7),'9':(0,4,7,10,14),'h':(0,3,6,10),'69':(0,4,7,9,14)}[q]]
# ---- the song: 32 bars of waltz in D minor. (note,start beat,len)
A1=[('A4',0,1),('D5',1,1),('F5',2,1),('E5',3,2),('D5',5,1),('C5',6,1),('D5',7,1),('E5',8,1),('A4',9,3)]
A2=[('A4',12,1),('D5',13,1),('F5',14,1),('A5',15,2),('G5',17,1),('F5',18,1),('E5',19,1),('C#5',20,1),('D5',21,3)]
B1=[('F5',24,2),('E5',26,1),('F5',27,2),('G5',29,1),('A5',30,2),('F5',32,1),('D5',33,3),('E5',36,2),('D5',38,1),('E5',39,2),('F5',41,1),('G5',42,1.5),('F5',43.5,.5),('E5',44,1),('A4',45,3)]
TH=A1+A2+[(n,s+24,l) for n,s,l in A1]+[(n,s+24,l) for n,s,l in A2]+[(n,s+24,l) for n,s,l in B1]+[(n,s+72,l) for n,s,l in A1]+[(n,s+72,l) for n,s,l in A2]
CH=[('D3','m'),('A2','7'),('F3','M'),('A2','7'),('D3','m'),('D3','7'),('G2','m6'),('D3','m')]; CA=[('D3','m'),('A2','7'),('C3','7'),('A2','7'),('Bb2','M7'),('G2','m7'),('A2','7'),('D3','m')]
CB=[('Bb2','M7'),('C3','7'),('F2','M7'),('D3','m7'),('G2','m7'),('C3','7'),('E3','h'),('A2','7')]
FULL=CA+CA+CB+CA
def theme():
    m=Mix(96,96)
    for n,s,l in TH:
        q=s<48; m.n('music_box' if s<24 else 'celesta',midi(n)+(12 if s<24 else 0),s,l,.42 if s<24 else .32,.15,.5,rel=.8)
        if s>=24: m.n('cello',midi(n)-12,s,l*.98,.5,-.2,.45,rel=.25)
        if s>=48: m.n('string_ensemble_1',midi(n),s,l*.98,.22,.1,.6,rel=.3)
    for i,(r,q) in enumerate(FULL):
        b=i*3; c=ch(r,q); m.n('contrabass' if i>7 else 'orchestral_harp',c[0]-(12 if i>7 else 0),b,2.6,.45,-.1,.3,rel=.5); u=[x+12 for x in c]
        for k in(1,2): 
            for j,x in enumerate(u[1:4]): m.n('orchestral_harp',x,b+k+j*.03,1.2,.24,.25,.45,rel=.6)
        if i>=16: 
            for x in u[:3]: m.n('string_ensemble_2',x,b,3,.13,-.3,.6,rel=.4)
        for k in range(3): m.raw(tick(2100 if k else 1500),m.t(b+k),.045,.5,.3)
    save(m.render(3.0,1.1),O+'theme.mp3')
def service_a():
    m=Mix(128,126,swing=.16); prog=[('D3','m9'),('G2','9'),('C3','M7'),('A2','7'),('D3','m9'),('G2','9'),('C3','69'),('A2','7'),('F2','M7'),('Bb2','9'),('E3','h'),('A2','7'),('D3','m7'),('E3','h'),('A2','7'),('D3','m6')]*2
    r=np.random.default_rng(5)
    for i,(a,q) in enumerate(prog):
        b=i*4; c=ch(a,q); nx=ch(*prog[(i+1)%len(prog)])[0]; w=[c[0],c[1],c[2],nx+(1 if r.random()<.5 else -1)]
        for k in range(4): m.n('acoustic_bass',w[k]-(12 if w[k]>47 else 0),b+k,.92,.62,-.05,.10,rel=.08)
        v=[x+12 for x in c[1:]]; 
        for t in ([0,1.5] if i%2 else [.5,2,3.5]): 
            for x in v: m.n('vibraphone',x if x<76 else x-12,b+t,.9,.17,.3,.35,rel=.5)
        for k in range(4): m.raw(brush(.10),m.t(b+k),.045 if k%2==0 else .10,.2,.1); m.raw(brush(.05,5000),m.t(b+k+.5),.035,.2,.1); m.raw(tick(1900 if k%2 else 2500),m.t(b+k),.06,-.45,.15)
        if i%4==3: m.raw(kick(),m.t(b+3.5),.2)
        for t in(1,3): 
            for x in v[:3]: m.n('pizzicato_strings',x+(0 if x<70 else -12),b+t,.4,.20,-.35,.3,rel=.15)
    mel=[('A4',0,.5),('D5',.5,1),('F5',1.5,1),('E5',2.5,1.5),('D5',4,.5),('E5',4.5,.5),('F5',5,.5),('D5',5.5,1.5),('B4',7,1),('C5',8,.5),('E5',8.5,1),('G5',9.5,1),('E5',10.5,1.5),('C#5',12,1),('E5',13,.5),('G5',13.5,1.5),('A5',16,.5),('F5',16.5,1),('D5',17.5,1),('A4',18.5,1.3),('B4',20,.5),('D5',20.5,.5),('F5',21,.5),('E5',21.5,2),('D5',24,.5),('E5',24.5,.5),('G5',25,1),('A5',26,2),('G5',28,.5),('E5',28.5,.5),('C#5',29,2)]
    br=[('C5',32,1.5),('A4',33.5,.5),('C5',34,.5),('F5',34.5,1.5),('D5',36,1.5),('F5',37.5,.5),('Ab5',38,2),('G5',40,1),('E5',41,.5),('Bb4',41.5,2),('C#5',44,.5),('E5',44.5,.5),('G5',45,.5),('Bb5',45.5,1.5),('A5',48,1),('F5',49,1),('D5',50,1.5),('E5',52,.5),('G5',52.5,1),('Bb4',53.5,1.5),('A4',56,.5),('C#5',56.5,.5),('E5',57,.5),('G5',57.5,1.5),('F5',60,.5),('E5',60.5,.5),('D5',61,2)]
    for n,s,l in mel+br: m.n('clarinet',n,s,l*.92,.40,.05,.3,rel=.10)
    for n,s,l in mel: m.n('muted_trumpet',n,s+64,l*.85,.26,.25,.35,rel=.08); m.n('celesta',midi(n)+12,s+64,l,.13,-.3,.4)
    for n,s,l in br: m.n('clarinet',n,s+64,l*.92,.34,.05,.3,rel=.10); m.n('flute',midi(n)+12,s+64,l*.9,.13,.3,.4,rel=.1)
    save(m.render(1.3,.8),O+'service1.mp3')
def service_b():
    m=Mix(128,152); prog=[('D3','m6'),('D3','m6'),('G2','m6'),('G2','m6'),('A2','7'),('A2','7'),('D3','m6'),('A2','7'),('D3','m6'),('D3','7'),('G2','m6'),('G2','m6'),('E3','7'),('Bb2','7'),('A2','7'),('D3','m6')]*2
    for i,(a,q) in enumerate(prog):
        b=i*4; c=ch(a,q); f=c[2]
        for k,x in((0,c[0]),(2,f)): m.n('acoustic_bass',x-(12 if x>47 else 0),b+k,1.4,.62,0,.1,rel=.08)
        g=[x+12 for x in c]; 
        for k in range(4): 
            for j,x in enumerate(g): m.n('acoustic_guitar_nylon',x,b+k+j*.012,.45 if k%2==0 else .16,.17 if k%2==0 else .27,-.35,.15,rel=.05,hum=.003); m.n('acoustic_guitar_steel',x,b+k+j*.01,.12,.05,.4,.1,rel=.04,hum=.003) if k%2 else None
            m.raw(brush(.07),m.t(b+k),.10 if k%2 else .03,.25,.1); m.raw(tick(2300),m.t(b+k+.5),.04,.5,.2)
        if i>=16:
            for x in g[1:4]: m.n('accordion',x,b,3.6,.09,.35,.35,rel=.15)
    mel=[('A4',0,.5),('D5',.5,.5),('F5',1,.5),('A5',1.5,1.5),('G#5',3,.5),('A5',3.5,1.5),('F5',5,1),('D5',6,2),('Bb5',8,.5),('A5',8.5,.5),('G5',9,.5),('E5',9.5,1.5),('Bb4',11,.5),('D5',11.5,.5),('G5',12,2.5),('F5',14.5,.5),('E5',15,1),('C#5',16,.5),('E5',16.5,.5),('G5',17,.5),('Bb5',17.5,1.5),('A5',19,1),('G5',20,.5),('F5',20.5,.5),('E5',21,.5),('C#5',21.5,1.5),('A4',23,1),('D5',24,1),('E5',25,1),('F5',26,2),('E5',28,.5),('C#5',28.5,.5),('A4',29,2.5)]
    m2=[('A4',32,.5),('D5',32.5,.5),('F5',33,.5),('D6',33.5,2.5),('C6',36,.5),('A5',36.5,.5),('F#5',37,.5),('D5',37.5,2),('G5',40,.5),('Bb5',40.5,.5),('D6',41,1),('Bb5',42,1.5),('G5',44,.5),('F5',44.5,.5),('E5',45,.5),('D5',45.5,2),('E5',48,.5),('G#5',48.5,.5),('B5',49,.5),('D6',49.5,1.5),('Bb5',52,1),('Ab5',53,1),('F5',54,1.5),('E5',56,.5),('F5',56.5,.5),('E5',57,.5),('C#5',57.5,.5),('A4',58,1.5),('D5',60,3)]
    for n,s,l in mel+m2: m.n('violin',n,s,l*.95,.40,.1,.3,rel=.08)
    for n,s,l in mel+m2: m.n('accordion',n,s+64,l*.92,.25,.2,.3,rel=.07); m.n('violin',midi(n)+(12 if midi(n)<76 else 0),s+64,l*.9,.17,-.15,.35,rel=.08)
    save(m.render(1.1,.7),O+'service2.mp3')
def storm():
    m=Mix(96,132); prog=[('D3','m'),('D3','m'),('Bb2','M'),('A2','7'),('D3','m'),('G2','m'),('E3','dim'),('A2','7')]*2   # 6 eighths = 3 beats => treat as 6 beats/bar of eighths
    for i,(a,q) in enumerate(prog):
        b=i*6; c=ch(a,q)
        for k in range(6):
            m.n('pizzicato_strings',[c[0],c[1],c[2],c[1]+12,c[2],c[1]][k]+12,b+k,.5,.30,-.3,.25,rel=.1); m.n('cello',c[0]-(0 if c[0]<50 else 12),b+k,.45,.34 if k%3==0 else .2,-.1,.2,rel=.06)
            m.raw(tick(2500 if k%3 else 1700),m.t(b+k),.10,.5,.2); 
            if k%3==0: m.raw(kick(48),m.t(b+k),.42,0,.1)
            else: m.raw(brush(.06),m.t(b+k),.06,.3,.1)
        m.n('timpani',c[0]-12 if c[0]>47 else c[0],b,1.5,.5,.1,.4); m.n('timpani',c[0]-12 if c[0]>47 else c[0],b+4.5,.8,.3,.1,.4)
        for x in c[:3]: m.n('tremolo_strings',x+12,b,5.8,.16,.3,.5,rel=.2)
        if i>=8: 
            for x in c[:3]: m.n('french_horn',x,b,5.7,.15,-.3,.5,rel=.2)
    T=[('A4',0,1),('D5',1,1),('F5',2,1),('E5',3,2),('D5',5,1),('C5',6,1),('D5',7,1),('E5',8,1),('A4',9,3),('Bb4',12,1),('D5',13,1),('F5',14,1),('A5',15,3),('G5',18,2),('E5',20,1),('C#5',21,3),('D5',24,1),('E5',25,1),('F5',26,1),('A5',27,3),('Bb5',30,2),('G5',32,1),('D5',33,3),('E5',36,2),('G5',38,1),('Bb5',39,3),('A5',42,2),('G5',44,1),('C#5',45,3)]
    for n,s,l in T: m.n('violin',n,s,l*.95,.3,.1,.35,rel=.1); m.n('string_ensemble_1',n,s,l*.95,.2,.1,.4,rel=.1); m.n('string_ensemble_1',midi(n)+12,s+48,l*.95,.22,.15,.4,rel=.1); m.n('brass_section',n,s+48,l*.9,.24,-.1,.4,rel=.1)
    save(m.render(2.0,.9),O+'storm.mp3')
def memory():
    m=Mix(48,56); prog=[('D3','m9'),('Bb2','M7'),('G2','m9'),('A2','sus')]
    for i,(a,q) in enumerate(prog):
        b=i*12; c=ch(a,q)
        for x in c: m.n('pad_2_warm',x+(12 if x<50 else 0),b,12,.15,.0,.8,rel=1.6); m.n('voice_oohs',x+12,b,11.5,.07,.3,.9,rel=1.6)
        m.n('contrabass',c[0]-(12 if c[0]>45 else 0),b,11,.22,0,.4,rel=1.0)
        for k in range(12): m.n('orchestral_harp',(c+[x+12 for x in c])[(k*3)%(2*len(c))]+12,b+k,2,.10,(-.4,.4)[k%2],.8,rel=1.2,hum=.03)
    for n,s,l in A1+[(n,s+24,l) for n,s,l in A2]: m.n('music_box',midi(n)+12,s,l*1.5,.30,.1,.9,rel=1.5,hum=.02)
    save(m.render(4.5,1.5,.8,2600),O+'memory.mp3')
def ending():
    m=Mix(144,104); CMAJ=[('D3','M'),('A2','7'),('B2','m7'),('G2','M7'),('E3','m7'),('A2','7'),('D3','M'),('A2','7')]; CB2=[('G2','M7'),('A2','7'),('F#2','m7'),('B2','m7'),('E3','m7'),('A2','7'),('D3','M7'),('A2','7')]; seq=CMAJ+CMAJ+CB2+CMAJ+CB2+CMAJ
    mj=lambda L:[(n.replace('F5','F#5').replace('C5','C#5') if '#' not in n else n,s,l) for n,s,l in L]
    P=mj(A1)+mj(A2); Bm=[('B4',0,1),('D5',1,1),('G5',2,1),('F#5',3,2),('E5',5,1),('A5',6,2),('F#5',8,1),('D5',9,3),('G5',12,2),('F#5',14,1),('E5',15,2),('C#5',17,1),('D5',18,2),('F#5',20,1),('A5',21,3)]
    def play(L,o,ins): 
        for n,s,l in L:
            for (i,tr,v,p) in ins: m.n(i,midi(n)+tr,s+o,l*.97,v,p,.5,rel=.25)
    play(P,0,[('music_box',12,.4,.1),('clarinet',0,.28,-.1)]); play(P,24,[('violin',0,.34,.1),('celesta',12,.2,.3)]); play(Bm,48,[('cello',-12,.46,-.2),('flute',12,.2,.2)]); play(P,72,[('string_ensemble_1',12,.27,.1),('french_horn',0,.27,-.2),('celesta',12,.14,.3)]); play(Bm,96,[('string_ensemble_1',12,.27,.1),('brass_section',0,.18,-.2),('violin',12,.18,.2)]); play(P,120,[('string_ensemble_1',12,.25,.1),('cello',-12,.4,-.2),('music_box',24,.2,.2)])
    for i,(r,q) in enumerate(seq):
        b=i*3; c=ch(r,q); m.n('acoustic_bass',c[0]-(12 if c[0]>47 else 0),b,1.6,.55,0,.15); 
        for k in(1,2):
            for j,x in enumerate(c[1:4]): m.n('acoustic_grand_piano' if i>=8 else 'orchestral_harp',x+12,b+k+j*.01,.8,.20,.2,.35,rel=.3)
        if i>=8:
            for x in c[:3]: m.n('string_ensemble_2',x+12,b,3,.13,-.3,.5,rel=.3)
            m.raw(brush(.1),m.t(b+1),.07,.2,.1); m.raw(brush(.1),m.t(b+2),.07,.2,.1)
        if i>=24 and i%4==0: m.n('timpani',c[0]-12 if c[0]>47 else c[0],b,2,.4,0,.4)
        for k in range(3): m.raw(tick(2100 if k else 1500),m.t(b+k),.04,.5,.3)
    save(m.render(2.6,1.0),O+'ending.mp3')
def sfx():
    S={}; P=lambda d:int(d*SR); T=lambda d:np.arange(P(d))/SR; e=lambda t,a:np.exp(-t/a)
    S['cup']=modal([2350,3820,5630,7400],[.10,.06,.04,.02],[1,.6,.4,.2],.35,.25); S['set']=modal([1750,2900,4300,310],[.05,.035,.02,.03],[1,.6,.3,.9],.25,.4)
    S['ding']=modal([1568,3136,4704,6640],[.55,.35,.2,.1],[1,.45,.22,.1],1.3,.05); S['ding2']=np.concatenate([S['ding'][:P(.09)],np.zeros(1)]); 
    S['bell']=modal([2093,4310,5980,8100,1046],[1.0,.6,.4,.2,.8],[1,.6,.35,.2,.3],2.2,.15); S['no']=modal([196,247,392],[.09,.07,.04],[1,.7,.3],.3,.1); S['meh']=np.concatenate([modal([330,660],[.10,.05],[1,.3],.14,.05),modal([247,494],[.16,.08],[1,.3],.4,.05)])
    t=T(.35); S['lever']=.6*modal([420,980,2100],[.05,.03,.02],[1,.7,.4],.35,.8)+.4*nz(len(t),800,5000)*e(t,.06)*np.minimum(1,t/.02); S['leverup']=.6*modal([560,1300,2600],[.04,.03,.02],[1,.7,.4],.35,.6)+.25*nz(len(t),2000,9000)*e(t,.10)
    S['lock']=np.concatenate([modal([700,1500,3100],[.02,.015,.01],[1,.6,.4],.09,.9),modal([480,1100,2400],[.05,.03,.02],[1,.7,.4],.3,.7)]); t=T(.7); g=np.sin(6.283*(300+260*np.cumsum(np.sin(6.283*13*t)*.5+.5)/SR*2)*t); S['pour']=(nz(len(t),500,3800)*(.6+.4*np.sin(6.283*17*t))+.25*np.sin(6.283*np.cumsum(420+420*t+120*np.sin(6.283*11*t))/SR))*np.minimum(1,t/.05)*np.minimum(1,(.7-t)/.15)
    S['ice']=modal([3100,4870,6900,1900],[.05,.03,.02,.03],[1,.8,.5,.4],.2,.5); t=T(.22); S['pump']=np.sin(6.283*np.cumsum(260+500*t)/SR)*e(t,.05)*np.minimum(1,t/.01)+.3*nz(len(t),900,4000)*e(t,.03); t=T(.8); S['dump']=nz(len(t),300,2600)*np.minimum(1,t/.05)*e(t,.22)*(.7+.3*np.sin(6.283*9*t))
    S['stamp']=modal([150,410,1100],[.07,.04,.02],[1,.6,.3],.35,.8); S['coin']=np.zeros(P(.8)); 
    for i,f in enumerate((1319,1760,2637)): x=modal([f*1.5,f*3.2,f*4.7],[.14,.08,.05],[1,.5,.3],.5,.15); k=P(i*.065); S['coin'][k:k+len(x)]+=x*.6
    S['tock']=modal([620,1380],[.03,.015],[1,.5],.12,.5); S['tick']=modal([1900,3300],[.012,.008],[1,.6],.06,.4); S['page']=(lambda t:nz(len(t),1500,8000)*(np.sin(np.pi*np.clip(t/.28,0,1))**2)*(.5+.5*np.sin(6.283*(14*t+20*t*t))))(T(.3)); S['ui']=modal([1200,2400],[.02,.012],[1,.4],.08,.2)
    t=T(3.2); S['chime']=sum(a*np.sin(6.283*f*t+i)*e(t,q) for i,(f,q,a) in enumerate([(147,1.6,1),(294,1.2,.7),(353,.9,.6),(441,.8,.45),(588,.6,.5),(882,.4,.25),(1180,.25,.2)]))+.1*nz(len(t),500,3000)*e(t,.02); t=T(2.2); S['quake']=nz(len(t),30,160)*np.minimum(1,t/.2)*e(t,.7)*3+.2*modal([95,143,211],[.8,.5,.4],[1,.8,.6],2.2,.1); t=T(1.0); S['burst']=nz(len(t),900,9000)*np.minimum(1,t/.008)*e(t,.28); t=T(1.6); S['whoosh']=nz(len(t),200,2400)*np.sin(np.pi*np.clip(t/1.6,0,1))**2; S['reverse']=(S['bell']*1.0)[::-1][P(.6):]
    t=T(.12); S['skitter']=np.zeros(P(.12))
    for i in range(4): x=tick(3200+300*i,.03); k=P(i*.022); S['skitter'][k:k+len(x)]+=x
    S['squash']=modal([900,1700,2900],[.03,.02,.02],[1,.7,.5],.2,1.0); S['valve']=(lambda t:nz(len(t),1200,4200)*(np.sin(6.283*(8*t+10*t*t))>.2)*e(t,.25)*.6)(T(.35)); S['clank']=modal([310,740,1530,2650],[.12,.08,.05,.03],[1,.8,.5,.3],.5,.6); S['boom']=kick(38,1.2)[:P(1.0)]+.3*S['burst'][:P(1.0)]
    S['tower']=np.zeros(P(5)); 
    for f,q,a in((73.4,3.2,1),(146.8,2.6,.9),(174.6,2,.6),(220,1.7,.5),(293.7,1.3,.55),(440,.9,.3),(587,.6,.25)): t=T(5); S['tower']+=a*np.sin(6.283*f*t)*e(t,q)
    # voices: short notes
    V={'clarinet':['D4','G4','C5'],'muted_trumpet':['D4','G4','C5'],'marimba':['A3','D4','G4'],'celesta':['A5','D6','G5'],'music_box':['D6','A5','G6'],'bassoon':['D3','G2','A3'],'cello':['D3','G3','A3'],'vibraphone':['A4','D5','G4'],'tuba':['D2','G2','A1'],'timpani':['A2']}
    for k,L in V.items():
        if k=='timpani': continue
        for i,n in enumerate(L): 
            x=note(k,midi(n))[:P(.34 if k not in('celesta','music_box','vibraphone') else .5)].copy(); r=P(.12); x[-r:]*=np.linspace(1,0,r); S[f'v_{k}{i}']=x
    for i,n in enumerate(('A4','C5','D5','E5','F5')): 
        f=440*2**((midi(n)-69)/12)*2; x=modal([f,f*2.76,f*5.4,f*.5],[.9,.35,.12,.5],[1,.3,.12,.15],1.8,.08); S[f'glass{i}']=x
    out=[];tab={};pos=P(.05); out.append(np.zeros(pos))
    import json
    for k,x in S.items(): 
        x=np.asarray(x,float); x=x/np.abs(x).max()*.8; f=min(len(x),P(.01)); x[-f:]*=np.linspace(1,0,f); tab[k]=[round(pos/SR,4),round(len(x)/SR,4)]; out+= [x,np.zeros(P(.06))]; pos+=len(x)+P(.06)
    save(np.concatenate(out)[:,None],O+'sfx.mp3','96k',False); json.dump(tab,open(O+'sfx.json','w')); print(len(tab),'sfx',pos/SR,'s')
import sys
for f in (sys.argv[1:] or ['theme','service_a','service_b','storm','memory','ending','sfx']): globals()[f](); print(f,flush=True)

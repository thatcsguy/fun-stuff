from kit import *
import random
class Torso:
    """lofted body; sections (z,halfw,halfd,yoff,pow)"""
    def __init__(s,sec,n=6): 
        s.s=np.array(sec,float); s.d=catmull(s.s,n); s.z0,s.z1=s.d[0,0],s.d[-1,0]
    def pt(s,a,z,off=0):
        """a=0 is the front (-y), +a toward +x"""
        i=np.interp(z,s.d[:,0],np.arange(len(s.d))); q=[np.interp(i,np.arange(len(s.d)),s.d[:,k]) for k in range(1,5)]; w,d,yo,p=q
        c,sn=math.cos(a),math.sin(a); f=lambda t:math.copysign(abs(t)**(2/p),t)
        P=np.array([w*f(sn),yo-d*f(c),z]); 
        if off:
            n=np.array([sn/w,-c/d,0]); n/=np.linalg.norm(n); P=P+n*off
        return P
    def shell(s,mat,seg=48,flute=None,z0=None,z1=None,off=0):
        zs=[z for z in s.d[:,0] if (z0 is None or z>=z0-1e-6) and (z1 is None or z<=z1+1e-6)]; rows=[]
        for z in zs: rows.append([s.pt(TAU*j/seg,z,off+(flute(TAU*j/seg,z) if flute else 0)) for j in range(seg)])
        grid(np.array(rows),mat,ang=70)
    def patch(s,edge0,edge1,z0,z1,mat,off=.006,th=.006,nz=10,na=6):
        """cloth panel between angle curves edge0(t),edge1(t), t 0..1 from z0 to z1, with a rolled edge"""
        T=np.linspace(0,1,nz); rows=[]
        for t in T:
            z=z0+(z1-z0)*t; a0,a1=edge0(t),edge1(t); A=np.linspace(a0,a1,na); r=[s.pt(a0,z,off-th)]+[s.pt(a,z,off) for a in A]+[s.pt(a1,z,off-th)]; rows.append(r)
        rows=np.array(rows); lo=np.array([s.pt(a,z0,off-th) for a in np.linspace(edge0(0),edge1(0),na)]); lo=np.concatenate([lo[:1],lo,lo[-1:]]); hi=np.array([s.pt(a,z1,off-th) for a in np.linspace(edge0(1),edge1(1),na)]); hi=np.concatenate([hi[:1],hi,hi[-1:]])
        rows=np.concatenate([lo[None],rows,hi[None]]); grid(rows,mat,closeu=False,ang=40,flip=(z1<z0))
    def button(s,a,z,r=.009,off=.01,mat='brass'):
        p=s.pt(a,z,off); q=s.pt(a,z,off+.01)
        with along(p,q-p): lathe(rprof([(1e-5,-.004),(r,-.004),(r,.002),(r*.7,.004),(r*.5,.003),(1e-5,.003)],.001),mat,14,cap=False)
def digit(P,r,mat='glove',seg=12):
    """a gloved finger: knuckle swells and a rounded tip"""
    Q=catmull(P,5); d=np.linalg.norm(np.diff(Q,axis=0),axis=1); L=d.sum(); u=np.concatenate([[0],np.cumsum(d)])/L
    k=np.interp(u,[0,.10,.24,.44,.54,.72,.80,.93,1],[1.04,1.08,.98,.97,1.05,.94,.98,.93,.84])*r
    t=Q[-1]-Q[-2]; t/=np.linalg.norm(t); pts=list(Q); rad=list(k); e=k[-1]
    for a in(.35,.7,1.0,1.25,1.45): pts.append(Q[-1]+t*e*math.sin(a)); rad.append(e*math.cos(a))
    P=np.array(pts); r=np.array(rad); T,N,B=frames(P); a=TAU*np.arange(seg)/seg; pr=np.stack([np.cos(a),np.sin(a)],1)
    grid(P[:,None]+(N[:,None]*pr[None,:,:1]+B[:,None]*pr[None,:,1:])*r[:,None,None],mat,capa=True,capb=True,ang=80)
def hand(pre,n,s=1,mat='glove'):
    """gloved hand, origin at the wrist: fingers along -z, palm toward +y, thumb on -s*x. Fingers are straight; the game bends them."""
    with node(f'{pre}.hand{n}','D',f'{pre}.fore{n}'):
        lathe(rprof([(.030,.030),(.0385,.026),(.0375,.004),(.0355,-.004),(.0385,-.010),(.0375,-.016),(.028,-.020)],.0025),mat,28)
        R=[]
        for z,w,d,yo in((-.004,.029,.0235,0),(-.024,.034,.0235,0),(-.046,.0435,.0220,.001),(-.070,.0475,.0195,.001),(-.090,.0455,.0170,0),(-.102,.0400,.0125,-.001)):
            r=[]
            for a in np.linspace(0,TAU,14,endpoint=False):
                c,q=math.cos(a),math.sin(a); f=lambda t:math.copysign(abs(t)**.80,t); r.append((w*f(c),yo+d*f(q)*(1-.10*(q>0)*(abs(c)<.5)),z))
            R.append(r)
        subdiv_loft(R,mat,2,flip=True)
        for x,L,r in((-s*.0325,.080,.0125),(-s*.0112,.091,.0130),(s*.0105,.085,.0124),(s*.0305,.065,.0108)):
            digit([(x,-.001,-.084),(x*1.05,-.002,-.084-L*.33),(x*1.09,-.001,-.084-L*.66),(x*1.10,.001,-.084-L)],r,mat)
        for x in(-.0215,0,.0205): tube(catmull([(x*.62,-.0225,-.040),(x*.85,-.0220,-.058),(x,-.0175,-.084)],4),[.0012,.0022,.0014],'trim',6)
        with at(0,-.0375,.008): sphere(.0052,'trim',10,6)
        with at(-s*.022,.005,-.022):
            with node(f'{pre}.thumb{n}','D',f'{pre}.hand{n}'):
                digit([(0,0,0),(-s*.021,.005,-.022),(-s*.038,.008,-.048),(-s*.046,.009,-.076)],.0148,mat)
def arms(pre,sx,sz,up=.285,fo=.255,r0=.066,r1=.047,mat='cloth1',cuff='cloth2',puff=False,sy=0):
    for s,n in((-1,'L'),(1,'R')):
        with at(s*sx,sy,sz):
            with node(f'{pre}.arm{n}','D',f'{pre}.torso'):
                if puff:
                    rows=[]
                    for i in range(15):
                        t=i/14; r=.045+.075*math.sin(PI*t)**.75; rows.append([(r*(1+.07*math.cos(9*a)*math.sin(PI*t))*math.cos(a),r*(1+.07*math.cos(9*a)*math.sin(PI*t))*math.sin(a),.06-.24*t) for a in np.linspace(0,TAU,36,endpoint=False)])
                    grid(np.array(rows[::-1]),mat,capa=True,capb=True,ang=70)
                    with at(z=-.17): torus(.05,.009,'trim',28,8)
                else:
                    sphere(r0*1.12,mat,22,14)
                tube([(0,0,0),(0,.002,-up*.5),(0,0,-up)],[r0*1.02,r0*.9,r1*1.08],mat,20)
                sphere(1e-3,mat,4,3)
                with at(0,0,-up): sphere(r1*1.09,mat,18,12)
            with at(0,0,-up):
                with node(f'{pre}.fore{n}','D',f'{pre}.arm{n}'):
                    tube([(0,0,0),(0,0,-fo*.5),(0,0,-fo+.02)],[r1*1.06,r1*1.0,r1*.86],mat,20)
                    with at(z=-fo+.055): lathe(rprof([(r1*.93,-.045),(r1*1.2,-.045),(r1*1.24,.03),(r1*1.0,.035)],.006),cuff,26); 
                    with at(z=-fo+.012): torus(r1*1.19,.0035,'trim',26,6)
                    for k in range(2):
                        with along((s*r1*1.2,-.01,-fo+.03+k*.028),(s,-.1,0)): lathe([(.006,-.001),(.006,.002),(1e-5,.003)],'brass',10,cap=False)
                    with at(0,0,-fo): hand(pre,n,s)
def gent():
    T=Torso([(.03,.27,.23,.0,2.1),(.35,.25,.21,.0,2.1),(.7,.215,.18,.0,2.1),(.95,.178,.140,.0,2.2),(1.05,.168,.128,.0,2.3),(1.18,.190,.138,-.004,2.4),(1.30,.212,.145,-.006,2.5),(1.38,.215,.136,-.004,2.5),(1.44,.185,.115,.0,2.3),(1.475,.12,.09,.004,2.1),(1.50,.07,.068,.004,2)])
    with at(0,0,0):
        with node('gent.torso','D'):
            T.shell('cloth1',56)
            T.patch(lambda t:-.02-.30*(t)**.8,lambda t:.02+.30*(t)**.8,1.16,1.485,'shirt',.003,.004)
            T.patch(lambda t:-.05-.42*math.sin(PI*min(1,.15+t*.7)),lambda t:.05+.42*math.sin(PI*min(1,.15+t*.7)),.90,1.24,'cloth2',.005,.006)
            for i in range(5): T.button(0,.95+i*.058,.0075,.007)
            for s in(-1,1):  # lapels + coat edge
                e0=lambda t:s*(.03+.34*t**1.2); e1=lambda t:s*(.10+.62*t**.62*(1-.35*max(0,t-.75)*4*.6))
                T.patch(*((e0,e1) if s>0 else (e1,e0)),1.02,1.49,'cloth2',.013,.012,14,7)
                f0=lambda t:s*(.03+.10*(1-t)); f1=lambda t:s*(.07+.10*(1-t)); T.patch(*((f0,f1) if s>0 else (f1,f0)),.05,1.03,'trim',.006,.006,16,3)
                for z in(1.0,.92): T.button(s*.36,z,.010,.004)
                T.patch(lambda t:s*.85-.22,lambda t:s*.85+.22,.93,.965,'cloth2',.007,.007,3,6)
            # cravat
            with at(0,0,0):
                P=T.pt(0,1.40,.012); 
                rows=[]
                for v in np.linspace(0,1,16):
                    w=np.interp(v,[0,.10,.18,.45,.8,1],[.030,.030,.017,.040,.046,.030]); z=1.462-.150*v; bul=np.interp(v,[0,.1,.18,.4,.8,1],[.016,.018,.012,.026,.020,.006]); r=[]
                    for u in np.linspace(-1,1,25): r.append((w*u,P[1]+.010-bul*(1-abs(u)**2.4)-.0032*math.cos(u*13)*min(1,v*4),z-.010*(1-u*u)*v))
                    rows.append(r)
                grid(np.array(rows),'silk',closeu=False,ang=70,flip=True)
                with along((P[0],P[1]-.010,1.435),(0,-1,.1)): gear(.012,10,.004,'gilt',3,b=0)
            with at(0,.004,1.475): lathe(rprof([(.074,0),(.080,.02),(.076,.058),(.071,.058),(.069,.01)],.003),'shirt',36,a0=-PI/2+.32,a1=1.5*PI-.32)
            # watch chain
            A=T.pt(.05,1.09,.012);B=T.pt(.62,1.05,.012); C=(A+B)/2+np.array([0,-.012,-.045]); Q=catmull([A,(A*.6+C*.4)-[0,0,.018],C,(B*.6+C*.4)-[0,0,.018],B],7)
            for i in range(len(Q)-1): 
                with along((Q[i]+Q[i+1])/2,Q[i+1]-Q[i]):
                    with at(rx=PI/2,rz=0): 
                        with at(ry=PI/2*(i%2)): torus(.0042,.0013,'gilt',8,4)
            # pocket square + shoulder seam gears
            p=T.pt(-.72,1.30,.012)
            with at(*p,rz=.5): prism([(-.022,-.01),(.022,-.01),(.016,.022),(.003,.012),(-.008,.028)],.004,'silk',b=.001,seg=1) if False else None
    arms('gent',.215,1.392)
def gown():
    T=Torso([(.02,.40,.38,.05,2),(.25,.35,.34,.045,2),(.55,.275,.28,.035,2),(.82,.20,.20,.02,2),(.97,.145,.125,.0,2.1),(1.04,.132,.110,-.002,2.1),(1.14,.148,.120,-.008,2.2),(1.25,.170,.142,-.022,2.2),(1.33,.172,.132,-.012,2.3),(1.41,.158,.102,.002,2.3),(1.455,.10,.075,.006,2),(1.485,.058,.056,.006,2)])
    with node('gown.torso','D'):
        T.shell('cloth2',64,z0=.96,z1=1.345,off=.003)
        T.shell('cloth1',56,z0=1.30)
        for a in np.linspace(-1.35,1.35,9): 
            tube([T.pt(a*(.72+.28*abs(z-1.04)/.3),z,.006) for z in np.linspace(.97,1.335,14)],.0032,'trim',6)
        for i in range(6): T.button(0,1.00+i*.055,.007,.010)
        # bodice edge + waist sash
        tube([T.pt(a,1.342+.018*math.cos(a*2),.007) for a in np.linspace(0,TAU,64)],.0065,'trim',8,caps=False)
        T.patch(lambda t:-PI*.999,lambda t:PI*.999,.955,1.0,'silk',.010,.008,4,60)
        # lace collar, brooch
        with at(0,.006,1.445): lathe(rprof([(.064,0),(.063,.05),(.078,.085),(.074,.085),(.058,.05)],.003),'shirt',60,flute=(15,.02))
        q=T.pt(0,1.43,.012); 
        with along(q,(0,-1,.25)): lathe(rprof([(1e-5,0),(.018,0),(.019,.004),(.014,.006),(1e-5,.006)],.001),'gilt',24,cap=False); sphere(.011,'gem',16,10)
        # yoke scallops
        for k in range(13):
            a=(k-6)*.2; p=T.pt(a,1.37,.006)
            with along(p,p-np.array([0,.006,1.37-.05])): torus(.012,.0025,'trim',12,5)
    with node('gown.skirt','D','gown.torso'):
        T.shell('cloth1',120,flute=lambda a,z:.016*math.cos(20*a)*max(0,min(1,(.92-z)/.5)),z1=1.0)
        T.patch(lambda t:.38+.5*(1-t),lambda t:PI*1.0,.32,.965,'cloth2',.028,.016,14,30); T.patch(lambda t:-PI*1.0,lambda t:-.38-.5*(1-t),.32,.965,'cloth2',.028,.016,14,30)
        for s in(-1,1): tube([T.pt(s*(.38+.5*(1-t)),.32+.645*t,.030) for t in np.linspace(0,1,24)],.007,'trim',8)
    with node('gown.seat','D','gown.torso'):   # skirt of a seated figure, waist still at z=.97, seat .45 above the floor -> body is lowered .40 in game
        d=.40; path=catmull([(0,.02,1.0),(0,.03,.93),(0,-.03,.865),(0,-.20,.85),(0,-.36,.83),(0,-.45,.70),(0,-.49,.52),(0,-.53,.42)],7); Wd=np.interp(np.linspace(0,1,len(path)),[0,.14,.28,.42,.57,.71,.86,1],[.135,.20,.235,.235,.225,.235,.28,.33]); Hd=np.interp(np.linspace(0,1,len(path)),[0,.14,.28,.42,.57,.71,.86,1],[.115,.15,.135,.11,.115,.13,.17,.22])
        T_,N_,B_=frames(path,up=(0,-1,0)); rows=[]
        for i,q in enumerate(path):
            t=i/(len(path)-1); rows.append([q+B_[i]*(Wd[i]*(1+.05*t*math.cos(16*a)))*math.cos(a)+N_[i]*(Hd[i]*(1+.07*t*math.cos(16*a)))*math.sin(a) for a in np.linspace(0,TAU,96,endpoint=False)])
        grid(np.array(rows),'cloth1',ang=70)
        rows=[[T.pt(a,z,.028+.01*math.cos(12*a)) for a in np.linspace(.9,TAU-.9,60)] for z in np.linspace(.80,.965,6)]; grid(np.array(rows),'cloth2',closeu=False,ang=70)
    arms('gown',.178,1.375,r0=.052,r1=.038,cuff='shirt',puff=True)
def heavy():
    T=Torso([(.03,.31,.27,.0,2.2),(.4,.30,.26,.0,2.2),(.8,.285,.245,-.01,2.2),(1.0,.278,.235,-.02,2.3),(1.15,.282,.225,-.02,2.4),(1.28,.278,.200,-.01,2.5),(1.37,.250,.165,.0,2.5),(1.43,.19,.13,.004,2.2),(1.465,.13,.11,.004,2),(1.485,.11,.10,.004,2)])
    with node('heavy.torso','D'):
        T.shell('cloth1',60)
        T.patch(lambda t:-.50-.1*t,lambda t:.50+.1*t,.86,1.37,'cloth1',.012,.012,12,14)
        for s in(-1,1):
            for i in range(5): T.button(s*(.36+.025*i),.93+i*.092,.0135,.014)
            tube([T.pt(s*(.50+.1*t),.86+.51*t,.014) for t in np.linspace(0,1,18)],.005,'trim',8)
            e0=lambda t:s*(.10+.28*t); e1=lambda t:s*(.62+.35*t); T.patch(*((e0,e1) if s>0 else (e1,e0)),1.24,1.44,'cloth2',.024,.016,9,8)
            # epaulettes
            with at(s*.268,0,1.452,ry=s*.30): 
                box(.12,.085,.012,'trim',.005); 
                with at(s*.045,0,0): torus(.040,.008,'gilt',26,8)
                for k in range(15):
                    a=-PI/2+PI*k/14; tube([(s*(.045+.043*math.cos(a)),.043*math.sin(a),-.004),(s*(.045+.046*math.cos(a)),.046*math.sin(a),-.042)],.0036,'gilt',5)
        with at(0,0,0): 
            tube([T.pt(a,.985,.010) for a in np.linspace(0,TAU,70)],.022,'leatherk',prof=[(-1,-.12),(1,-.12),(1,.25),(-1,.25)],caps=False,ang=30,up=(0,0,1))
            q=T.pt(0,.985,.018)
            with along(q,(0,-1,0)): 
                box(.075,.058,.008,'brass',.004); gear(.022,12,.012,'gilt',4,b=.0008)
        # corselet
        with at(0,.004,1.43): lathe(rprof([(.20,-.035),(.205,-.02),(.17,.018),(.125,.04),(.118,.062),(.128,.066),(.128,.082),(.11,.085)],.005),'brass',56); [None for _ in ()]
        for i in range(10):
            a=TAU*i/10+.3
            with along((.175*math.cos(a),.004+.175*math.sin(a),1.442),(math.cos(a)*.6,math.sin(a)*.6,1)): lathe([(.010,-.004),(.010,.007),(1e-5,.010)],'steel',6,cap=False)
    arms('heavy',.282,1.36,r0=.080,r1=.058,cuff='cloth2')
def cape():
    with node('cape','D','gent.torso'):
        T=Torso([(.05,.36,.30,.06,2),(.6,.31,.25,.05,2),(1.1,.285,.20,.035,2.2),(1.35,.268,.165,.02,2.4),(1.44,.215,.14,.012,2.3),(1.485,.10,.092,.008,2)])
        g=lambda a,z:.014*math.cos(17*a+z*2)*max(0,min(1,(1.35-z)/.7)); rows=[];
        A=np.linspace(.95,TAU-.95,72)
        for z in T.d[:,0]: rows.append([T.pt(a,z,g(a,z)) for a in A])
        grid(np.array(rows),'cloth1',closeu=False,ang=70); grid(np.array(rows)*[.985,.985,1],'silk',closeu=False,ang=70,flip=True)
        for q in(A[0],A[-1]): tube([T.pt(q,z,0) for z in np.linspace(.05,1.47,40)],.006,'trim',7)
        with at(0,.008,1.46):   # high collar, open at the front
            rows=[[((.105+.055*t+.0*t)*math.sin(a),-(.10+.05*t)*math.cos(a),.0+.15*t-.03*t*(1+math.cos(a))) for a in np.linspace(.62,TAU-.62,48)] for t in np.linspace(0,1,8)]
            grid(np.array(rows),'cloth1',closeu=False,ang=70); grid(np.array(rows)*[.965,.965,1],'silk',closeu=False,ang=70,flip=True); tube(np.array(rows[-1])*[.985,.985,1],.005,'trim',8)
def ruff():
    with node('shawl','D','gown.torso'):
        for lay,(r1,dz,am) in enumerate(((.150,-.012,.016),(.128,.012,.014))):
            A=np.linspace(0,TAU,240,endpoint=False); rows=[]
            for t in np.linspace(0,1,8): rows.append([((.058+(r1-.058)*t)*math.sin(a),.006-(.058+(r1-.058)*t)*.94*math.cos(a),1.478+dz-.020*t*t+am*t**.8*math.sin(20*a+lay)) for a in A])
            grid(np.array(rows),'shirt',ang=80); grid(np.array(rows)-[0,0,.0012],'shirt',ang=80,flip=True); tube(np.array(rows[-1]+[rows[-1][0]]),.0016,'trim',5,caps=False)
# ---------------------------------------------------------------- heads. origin = top of the neck
def neck(r=.05,h=.05,mat='brass'):
    lathe(rprof([(r*1.1,-.05),(r*1.1,-.01),(r*.8,.0),(r*.8,h-.015),(r*1.05,h-.005),(r*1.05,h)],.003),mat,28)
    for z in(.005,.017,.029): 
        with at(z=z): torus(r*.82,.0045,'steel',28,6)
def h_lamp():
    with node('h.lamp','D'):
        neck(.05,.05); n=6
        with at(z=.05): lathe(rprof([(1e-5,0),(.075,0),(.098,.02),(.098,.034),(1e-5,.034)],.003),'brass',6,cap=False,ang=25,a0=PI/6,a1=TAU+PI/6)
        for i in range(n):
            a=TAU*i/n+PI/6; b=TAU*(i+1)/n+PI/6; r0,r1=.090,.122
            tube([(r0*math.cos(a),r0*math.sin(a),.08),(r1*math.cos(a),r1*math.sin(a),.265)],.0075,'brass',8)
            v=[(r0*.97*math.cos(a),r0*.97*math.sin(a),.084),(r0*.97*math.cos(b),r0*.97*math.sin(b),.084),(r1*.97*math.cos(b),r1*.97*math.sin(b),.262),(r1*.97*math.cos(a),r1*.97*math.sin(a),.262)]
            add(v,[[0,1,2,3]],'headglass')
            m=(np.array(v[0])+v[1])/2; M=(np.array(v[2])+v[3])/2; q=m*.0+M; tube([np.array(v[3])*[1,1,1]+[0,0,-.03],q+[0,0,-.012],np.array(v[2])+[0,0,-.03]],.0035,'brass',6)
        with at(z=.265): lathe(rprof([(.118,-.004),(.142,0),(.146,.010),(.128,.018),(.075,.066),(.072,.078),(.082,.084),(.082,.094),(.05,.104),(.03,.125),(1e-5,.128)],.003),'copper',6,cap=False,ang=25,a0=PI/6,a1=TAU+PI/6)
        for i in range(6):
            a=TAU*i/6+PI/6
            with at(.143*math.cos(a),.143*math.sin(a),.275): finial(.009,.03)
        with at(z=.39): finial(.02,.035); 
        with at(z=.445,rx=PI/2): torus(.024,.0045,'brass',24,7)
        with at(z=.084): lathe(rprof([(.028,0),(.028,.012),(.014,.02),(.012,.045),(1e-5,.045)],.002),'brass',20)
    with at(z=.13):
        with node('h.lamp.flame','D','h.lamp'): lathe([(1e-5,0),(.022,.012),(.030,.032),(.026,.06),(.014,.09),(1e-5,.12)],'flame',18,cap=False,ang=80)
def finial(r,h,mat='brass'):
    lathe(rprof([(1e-5,0),(r*.9,0),(r,h*.1),(r*.5,h*.22),(r*.4,h*.34),(r*.8,h*.5),(r*.7,h*.72),(r*.2,h*.92),(1e-5,h)],h*.03,2),mat,16,cap=False,ang=50)
def h_gram():
    with node('h.gram','D'):
        neck(.05,.04)
        with at(z=.04): 
            box(.20,.20,.05,'wood',.008,c=(0,.01,.025)); 
            with at(0,.01,.05): lathe(rprof([(1e-5,0),(.085,0),(.088,.006),(1e-5,.006)],.002),'brass',40,cap=False)
            for s in(-1,1):
                for q in(-1,1): 
                    with at(s*.095,.01+q*.095,0): finial(.010,-.02 if False else .02)
            with along((.10,.01,.026),(1,0,0)): cyl(.007,.025,'brass',12); tube([(0,0,.025),(0,.035,.03)],.005,'brass',8); 
        P=catmull([(.0,.095,.085),(0,.128,.15),(0,.118,.235),(0,.07,.275),(0,.02,.285)],8); tube(P,[.017,.02,.026,.032,.040],'brass',20,caps=False)
        with at(0,.02,.285): 
            with along((0,0,0),(0,-1,.10)):
                n=10; seg=80
                def horn(mat,off,z=0):
                    pr=[(.040,0),(.046,.03),(.060,.065),(.088,.10),(.128,.127),(.168,.142),(.182,.143)]; pr=catmull(np.array(pr),4); rows=[]
                    for r,h in pr:
                        k=max(0,(r-.05)/.13)
                        rows.append([((r-off)*(1+.055*k*abs(math.cos(n*a/2))-.03*k)*math.cos(a),(r-off)*(1+.055*k*abs(math.cos(n*a/2))-.03*k)*math.sin(a),h+z-.012*k*(1-abs(math.cos(n*a/2)))) for a in np.linspace(0,TAU,seg,endpoint=False)])
                    return np.array(rows)
                R=horn('x',0); grid(R,'hornout',ang=60); R2=horn('x',.004,.002); grid(R2,'hornin',ang=60,flip=True); tube(np.concatenate([R[-1],R[-1][:1]]),.0045,'gilt',8,caps=False)
                for i in range(n):
                    a=TAU*(i+.5)/n+0; j=int(seg*(i+.5)/n)%seg; tube(R[3:,j]*[1.006,1.006,1],.0028,'gilt',6)
                with at(z=.03): torus(.0485,.005,'gilt',36,8)
                with at(z=.006): lathe([(1e-5,0),(.039,0)][::-1],'ebony',28,cap=False)
        with at(.062,.06,.10): 
            tube(catmull([(0,.03,0),(0,.0,.022),(-.02,-.03,.02),(-.045,-.055,.012)],6),.005,'brass',8); 
            with at(-.045,-.055,.010): cyl(.014,.014,'steel',18,z=-.006)
    with at(0,.01,.098):
        with node('h.gram.disc','D','h.gram'):
            lathe(rprof([(1e-5,0),(.080,0),(.081,.002),(.080,.004),(.03,.004)],.001),'vinyl',44,cap=False); lathe([(.03,.0042),(1e-5,.0044)],'label',30,cap=False)
def h_helm():
    with node('h.helm','D'):
        with at(z=.0): lathe(rprof([(.112,-.02),(.128,-.02),(.128,0),(.118,.008),(.118,.02),(.13,.026),(.13,.036),(.115,.04)],.003),'brass',48,cap=False)
        # sphere with a front hole is approximated by a cut shell
        n=64;m=32; c=np.array([0,0,.165]); R=.168; rows=[]
        th=np.linspace(math.radians(40.5),PI*.965,26)
        # polar axis = -y (front port)
        rows=[[c+R*np.array([math.sin(t)*math.cos(a),-math.cos(t),math.sin(t)*math.sin(a)]) for a in np.linspace(0,TAU,n,endpoint=False)] for t in th]
        grid(np.array(rows),'copper',capb=True,ang=70,flip=True); grid((np.array(rows)-c)*.965+c,'helmin',ang=70)
        with at(*(c+[0,-R*.735,0])):
            with along((0,0,0),(0,-1,0)): 
                lathe(rprof([(.104,-.012),(.125,-.012),(.127,.012),(.120,.028),(.108,.032),(.102,.028),(.100,.0)],.004),'brass',56,cap=False)
                for p in ring_pts(.1165,12,.026): 
                    with at(*p): lathe([(.0062,0),(.0062,.006),(1e-5,.008)],'steel',6,cap=False)
                lathe([(.103,.014),(.08,.030),(.045,.041),(1e-5,.045)],'headglass',44,cap=False,ang=80)
        for s in(-1,1):
            with at(*(c+[s*R*.93,.02,0])):
                with along((0,0,0),(s,0,0)): 
                    lathe(rprof([(.05,-.02),(.066,-.012),(.068,.012),(.055,.018),(.052,.008)],.003),'brass',36); lathe([(.053,.006),(1e-5,.012)],'portdark',28,cap=False)
                    for a in(-.025,0,.025): tube([(a,-.045,.014),(a,.045,.014)],.004,'brass',7); tube([(-.045,a,.016),(.045,a,.016)],.004,'brass',7)
        with at(0,.01,.165+R*.985): lathe(rprof([(.05,-.01),(.052,.006),(.035,.014),(.032,.03),(.04,.034),(.04,.046),(1e-5,.05)],.003),'brass',32,cap=False)
        tube(catmull([(0,.02,.375),(0,.10,.385),(.03,.165,.31),(.05,.185,.12),(.04,.17,-.06)],8),.018,'hose',14)
        # inside: gravel, weed, castle
        with at(0,0,.055): lathe([(.118,.0),(.09,.012),(1e-5,.018)],'gravel',36,cap=False)
        r=random.Random(5)
        for x in(-.075,-.055,.06,.08): 
            P=[(x,.02+r.uniform(-.02,.03),.06)]; 
            for k in range(5): P.append((P[-1][0]+r.uniform(-.012,.012),P[-1][1]+r.uniform(-.008,.008),P[-1][2]+.027))
            tube(catmull(P,4),[.004,.006,.005,.0015],'weed',6)
        lathe([(1e-5,0),(.12,0)][::-1],'water',40,cap=False) if False else None
    with at(0,-.03,.165):
        with node('h.helm.fish','D','h.helm'):   # faces +x
            rows=[[(x,w*math.cos(a),h*math.sin(a)+dz) for a in np.linspace(0,TAU,16,endpoint=False)] for x,w,h,dz in((-.040,.003,.006,.0),(-.028,.007,.012,0),(-.008,.0125,.021,.001),(.010,.0135,.023,.001),(.024,.0105,.018,0),(.033,.005,.009,-.001),(.036,.002,.004,-.001))]
            subdiv_loft(np.array(rows),'fish',2,flip=True)
            for s in(-1,1):
                with along((.022,s*.0098,.005),(0.15,s,.1)): sphere(.0052,'fisheye',12,8); 
                with along((.0225,s*.0142,.005),(0.15,s,.1)): sphere(.0027,'ebony',10,6)
            def fin(P,m='fishfin'): add(P,[list(range(len(P)))],m); add(P,[list(range(len(P)))[::-1]],m)
            fin([(-.012,0,.019),(.010,0,.023),(.0,0,.040),(-.018,0,.034)])
            fin([(-.036,0,.004),(-.062,.004,.028),(-.072,.002,.018),(-.060,0,.0),(-.072,-.002,-.018),(-.060,-.004,-.026),(-.036,0,-.004)])
            for s in(-1,1): fin([(.008,s*.011,-.008),(-.006,s*.024,-.022),(-.014,s*.022,-.014)])
            with at(.012,0,.026,ry=.12): lathe(rprof([(1e-5,0),(.0135,0),(.0135,.0018),(.0085,.002),(.0088,.009),(1e-5,.0095)],.0008),'cloth1',18,cap=False); torus(.0088,.0012,'gilt',16,5)
def h_orrery():
    with node('h.orr','D'):
        neck(.048,.05)
        with at(z=.05): lathe(rprof([(.05,0),(.072,.008),(.072,.018),(.03,.03),(.016,.05),(.011,.09),(1e-5,.1)],.004),'brass',32)
        tube([(0,0,.1),(0,0,.33)],.0045,'brass',10); 
        with at(z=.33): finial(.014,.05)
        with at(z=.205): sphere(.05,'sun',30,20)
        # fixed meridian
        with at(z=.205,rx=PI/2): torus(.182,.0065,'brass',72,8); torus(.170,.002,'gilt',60,5)
        for i in range(24):
            a=TAU*i/24; 
            with at(z=.205): tube([(.176*math.cos(a),0,.176*math.sin(a)),(.188*math.cos(a),0,.188*math.sin(a))],.0018,'gilt',5)
    for k,(R,tx,ty,pl) in enumerate(((.085,.35,.1,[('copper',.013)]),(.122,-.25,.3,[('planetb',.017),('steel',.007)]),(.156,.15,-.35,[('planetg',.020)]))):
        with at(z=.205,rx=tx,ry=ty):
            with node(f'h.orr.r{k}','D','h.orr'):
                torus(R,.0035,'brass',56,7)
                for j,(m,r) in enumerate(pl):
                    a=1.3*k+j*2.4
                    with at(R*math.cos(a),R*math.sin(a),0): 
                        sphere(r,m,20,14); 
                        if k==2: 
                            with at(rx=.5): torus(r*1.65,.0022,'gilt',28,5,sq=.4)
def h_cage():
    with node('h.cage','D'):
        neck(.045,.045)
        with at(z=.045): lathe(rprof([(1e-5,0),(.105,0),(.118,.008),(.118,.024),(.108,.03),(1e-5,.03)],.003),'brass',48,cap=False); 
        n=18
        for i in range(n):
            a=TAU*i/n; r=.110; P=[(r*math.cos(a),r*math.sin(a),.07),(r*1.04*math.cos(a),r*1.04*math.sin(a),.13),(r*1.03*math.cos(a),r*1.03*math.sin(a),.21)]
            for t in np.linspace(.12,1,8): P.append((r*1.03*math.cos(t*PI/2)*math.cos(a)+.006*math.cos(a),r*1.03*math.cos(t*PI/2)*math.sin(a)+.006*math.sin(a),.21+.115*math.sin(t*PI/2)))
            tube(P,.0026,'brass',6)
        for z,r in((.13,.1145),(.21,.1135)):
            with at(z=z): torus(r,.0038,'gilt',56,7)
        with at(z=.322): lathe(rprof([(1e-5,0),(.022,0),(.026,.008),(.012,.016),(1e-5,.018)],.002),'brass',22,cap=False); 
        with at(z=.355,rx=PI/2): torus(.018,.0035,'brass',20,6)
        # little hat, tilted
        with at(.045,-.03,.300,rx=.42,ry=.42): 
            lathe(rprof([(1e-5,0),(.066,0),(.068,.004),(.040,.006),(.038,.040),(1e-5,.042)],.002),'cloth2',32,cap=False); 
            with at(z=.012): torus(.0405,.005,'silk',28,6)
            for q in(0,1,2): tube(catmull([(.036,0,.012),(.06+.01*q,.012*(q-1),.05),(.05-.006*q,.02*(q-1),.095+.008*q)],6),[.004,.008,.002],'silk',6)
    with at(z=.315):
        with node('h.cage.swing','D','h.cage'):
            for s in(-1,1): tube([(0,0,0),(s*.034,0,-.10),(s*.034,0,-.165)],.0018,'gilt',5)
            tube([(-.040,0,-.165),(.040,0,-.165)],.0042,'wood',8)
            with at(0,-.004,-.132):   # mechanical canary, faces -y
                rows=[[(w*math.cos(a),y+dy,h*math.sin(a)+z) for a in np.linspace(0,TAU,14,endpoint=False)] for y,w,h,z,dy in((.052,.004,.003,-.014,0),(.030,.013,.011,-.008,0),(.008,.021,.021,-.004,0),(-.010,.021,.023,.004,0),(-.022,.017,.018,.016,0),(-.030,.0155,.0155,.026,0),(-.040,.009,.010,.027,0),(-.044,.003,.004,.026,0))]
                subdiv_loft(np.array(rows),'canary',2,flip=False)
                with along((0,-.042,.026),(0,-1,-.1)): lathe([(.0052,0),(.003,.008),(1e-5,.015)],'copper',10,cap=False)
                for s in(-1,1):
                    with along((s*.0135,-.034,.031),(s,-.4,.1)): sphere(.0036,'birdeye',10,6)
                    subdiv_loft([[(s*(.0205+w*.18*math.cos(a)),y+w*math.sin(a)*.9,z+w*.75*math.cos(a+1.57)) for a in np.linspace(0,TAU,8,endpoint=False)] for y,z,w in((-.006,.002,.006),(.010,-.001,.014),(.030,-.008,.009),(.046,-.013,.002))],'brass',2)
                with at(0,.022,.018,rx=-.5): torus(.007,.0022,'steel',12,5); 
                box(.010,.045,.0025,'canary',.001,c=(0,.062,-.016))
def h_clock():
    with node('h.clock','D'):
        neck(.05,.05)
        with at(z=.05): lathe(rprof([(.055,0),(.075,.006),(.075,.016),(.04,.03)],.003),'brass',32)
        with at(0,0,.195):
            with along((0,.055,0),(0,-1,0)):
                lathe(rprof([(1e-5,0),(.10,0),(.140,.012),(.148,.03),(.148,.088),(.160,.094),(.163,.106),(.152,.118),(.139,.116),(.134,.102)],.004),'enamelk',72,cap=False)
                for z,r in((.034,.1495),(.084,.1495)): 
                    with at(z=z): torus(r,.003,'gilt',72,6)
                with at(z=.108): torus(.151,.0095,'brass',72,10)
            disc(.136,'clockdial',-.046,72); 
            with at(0,-.058,0): lathe_y([(.136,0),(.10,.007),(.05,.011),(1e-5,.012)],'lens')
            for i in range(20):
                a=TAU*i/20
                with along((.151*math.cos(a),-.062,.151*math.sin(a)),(0,-1,0)): lathe([(.0038,-.002),(.003,.002),(1e-5,.003)],'gilt',8,cap=False)
            for s in(-1,1):
                with along((s*.148,.0,0),(s,0,0)): lathe(rprof([(.02,-.004),(.022,.01),(.012,.018),(.015,.03),(1e-5,.036)],.002),'brass',20,cap=False)
        with at(0,0,.345): # crown pediment
            box(.11,.06,.02,'enamelk',.005); 
            with at(z=.01): lathe(rprof([(.028,0),(.024,.02),(.032,.026),(.02,.045),(1e-5,.05)],.003),'brass',24,cap=False)
            with at(z=.055): finial(.013,.04,'gilt')
    with at(0,-.0495,.195):
        with node('h.clock.hr','D','h.clock'): 
            with at(rx=PI/2): prism([(-.003,-.018),(.003,-.018),(.004,.045),(.010,.055),(.0,.078),(-.010,.055),(-.004,.045)],.002,'ebony',b=.0004,seg=1)
        with node('h.clock.min','D','h.clock'): 
            with at(0,-.003,0,rx=PI/2): prism([(-.0022,-.026),(.0022,-.026),(.0028,.085),(.0065,.093),(0,.118),(-.0065,.093),(-.0028,.085)],.002,'ebony',b=.0004,seg=1)
        with node('h.clock.sec','D','h.clock'): 
            with at(0,-.0055,0,rx=PI/2): prism([(-.001,-.035),(.001,-.035),(.0006,.122),(-.0006,.122)],.0012,'redhand',b=0); lathe(rprof([(1e-5,0),(.008,0),(.008,.003),(1e-5,.004)],.001),'brass',18,cap=False)
def lathe_y(p,mat): 
    with along((0,0,0),(0,-1,0)): lathe(p,mat,56,cap=False,ang=80)
def h_pot():
    """Ottoline: a copper coffee pot, with the beak for a nose"""
    with node('h.pot','D'):
        neck(.046,.04,'patcopper')
        with at(z=.04): 
            lathe(rprof([(.05,0),(.062,.004),(.062,.012),(.05,.02),(.085,.045),(.112,.085),(.116,.12),(.10,.165),(.070,.205),(.058,.232),(.060,.246),(.072,.256),(.072,.262)],.008),'patcopper',64,ang=50)
            for z,r in((.10,.1165),(.112,.1185),(.205,.0715),(.232,.0605)): 
                with at(z=z): torus(r,.003,'patbrass',56,6)
            with at(z=.262): 
                lathe(rprof([(.072,0),(.070,.012),(.058,.034),(.036,.052),(.018,.060),(.013,.068),(1e-5,.07)],.004),'patcopper',56,cap=False); torus(.072,.004,'patbrass',56,7)
                with at(z=.066): finial(.017,.07,'patbrass')
            tube(catmull([(0,-.095,.085),(0,-.135,.105),(0,-.152,.16),(0,-.165,.215),(0,-.195,.235)],8),[.030,.022,.0155,.012,.0095],'patcopper',20)
            with at(0,-.193,.2345): 
                with along((0,0,0),(0,-1,.6)): torus(.0095,.003,'patbrass',18,6)
            tube(catmull([(0,.062,.235),(0,.12,.255),(0,.168,.20),(0,.150,.12),(0,.105,.085)],8),[.010,.013,.013,.011,.009],'ebony',12)
            for k in range(14):
                a=TAU*k/14; P=[(r*math.cos(a+s),r*math.sin(a+s),z) for r,z,s in((.0935,.052,0),(.1135,.082,.08),(.1172,.094,.13))]; tube(catmull(P,4),[.0035,.0022],'patbrass',5)
            # jet earrings, eyes = two small rosettes
            for s in(-1,1):
                q=np.array([s*.048,-.094,.152]); 
                with along(q,(s*.45,-1,.35)): lathe(rprof([(.018,-.004),(.018,.003),(.013,.006),(1e-5,.006)],.0015),'patbrass',26,cap=False); 
                with along(q+np.array([s*.0028,-.0062,.0022]),(s*.45,-1,.35)): sphere(.0095,'poteye',18,10)
def h_bulb():
    with node('h.bulb','D'):
        neck(.05,.03)
        with at(z=.03):
            lathe(rprof([(.05,0),(.06,.006),(.054,.014),(.060,.022),(.054,.030),(.060,.038),(.054,.046),(.060,.054),(.052,.064)],.004),'brass',36)
            lathe([(.05,.062),(.058,.085),(.088,.13),(.118,.18),(.128,.225),(.118,.275),(.085,.318),(.045,.338),(1e-5,.344)],'headglass',44,cap=False,ang=80)
            lathe(rprof([(1e-5,.06),(.026,.06),(.018,.10),(.010,.125),(1e-5,.127)],.004),'glassrod',18,cap=False)
            for s in(-1,1): tube([(s*.007,0,.11),(s*.045,0,.20)],.0018,'steel',5)
    with at(z=.03):
        with node('h.bulb.fil','D','h.bulb'):
            P=[(-.045+.09*t,.012*math.cos(t*44),.20+.035*math.sin(t*PI)+.012*math.sin(t*44)) for t in np.linspace(0,1,110)]; tube(P,.0022,'filament',5)
def h_gauge():
    with node('h.gauge','D'):
        neck(.05,.05)
        with at(0,0,.05): 
            pipe([(0,0,0),(0,0,.05)],.028,'copper'); 
            with at(0,0,.155):
                with along((0,.045,0),(0,-1,0)): lathe(rprof([(1e-5,0),(.10,0),(.125,.012),(.128,.07),(.140,.074),(.140,.092),(.126,.096),(.120,.084)],.004),'copper',60,cap=False)
                disc(.121,'gauge',-.036,60)
                with at(0,-.046,0): lathe_y([(.121,0),(.08,.007),(1e-5,.010)],'lens')
                for i in range(8):
                    a=TAU*i/8
                    with along((.133*math.cos(a),-.046,.133*math.sin(a)),(0,-1,0)): lathe([(.007,0),(.007,.004),(1e-5,.006)],'steel',6,cap=False)
                for s in(-1,1): pipe([(s*.12,0,0),(s*.165,0,0),(s*.165,0,.06)],.013,'brass',rad=.02); 
                for s in(-1,1):
                    with at(s*.165,0,.075): torus(.022,.004,'redpaint',20,6); sphere(.007,'brass',10,6)
    with at(0,-.0415,.205):
        with node('h.gauge.needle','D','h.gauge'): 
            with at(rx=PI/2): prism([(-.004,-.03),(.004,-.03),(.002,.095),(-.002,.095)],.002,'ebony',b=.0003,seg=1); lathe(rprof([(1e-5,0),(.012,0),(.012,.004),(1e-5,.006)],.001),'brass',18,cap=False)
def h_camera():
    with node('h.cam','D'):
        neck(.048,.045)
        with at(0,.02,.15):
            box(.21,.07,.20,'wood',.008,c=(0,.03,0)); 
            for x in(-.1,.1):
                for z in(-.095,.095): 
                    for y in(0,.06): 
                        with at(x,y,z): box(.022,.022,.022,'brass',.003)
            for i in range(7): 
                s=.092-.006*i; box(2*s,.0085,2*s*.95,'leatherk',.003,1,c=(0,-.012-i*.0105,0))
            box(.13,.014,.13,'wood',.004,c=(0,-.092,0))
            with along((0,-.098,0),(0,-1,0)): 
                lathe(rprof([(.05,0),(.05,.012),(.044,.016),(.044,.045),(.050,.048),(.050,.058),(.042,.058),(.036,.03)],.002),'brass',44,cap=False); lathe([(.040,.034),(.02,.043),(1e-5,.046)],'camlens',32,cap=False,ang=80); lathe([(1e-5,.012),(.039,.012)][::-1],'ebony',24,cap=False)
                for z in(.022,.029,.036): 
                    with at(z=z): torus(.0445,.0016,'gilt',40,5)
            with at(.125,.02,.06): tube([(0,0,-.08),(0,0,.08)],.006,'brass',10); 
            with at(.125,.0,.165): 
                with along((0,.01,0),(0,-1,.15)): lathe([(.012,-.012),(.04,.0),(.062,.022),(.066,.024),(.040,.006),(1e-5,.0)],'steel',36,cap=False,ang=60)
            box(.24,.10,.012,'wood',.004,c=(0,.03,.108))
    with at(.125,-.012,.317):
        with node('h.cam.flash','D','h.cam'): sphere(.022,'flashbulb',18,12)
def h_teapot():
    with node('h.tea','D'):
        neck(.05,.04)
        with at(z=.04):
            lathe(rprof([(.055,0),(.06,.004),(.055,.012),(.095,.04),(.128,.085),(.132,.12),(.112,.165),(.07,.19),(.062,.196)],.008),'china2',60,ang=60)
            with at(z=.194): lathe(rprof([(.070,0),(.068,.010),(.045,.028),(.012,.038),(1e-5,.039)],.004),'china2',50,cap=False); torus(.070,.004,'gilt',50,6); 
            with at(z=.232): finial(.018,.035,'gilt')
            tube(catmull([(-.10,0,.07),(-.155,0,.085),(-.175,0,.14),(-.21,0,.18)],8),[.032,.022,.014,.011],'china2',18); tube(catmull([(.10,0,.155),(.165,0,.17),(.19,0,.11),(.15,0,.065),(.115,0,.06)],8),.010,'china2',12)
            for z,r in((.085,.1295),(.165,.1135)): 
                with at(z=z): torus(r,.0022,'gilt',56,5)
def hats():
    with node('tophat','D'):
        lathe(rprof([(1e-5,0),(.072,0),(.118,.008),(.125,.016),(.118,.014),(.074,.007),(.072,.02),(.070,.09),(.080,.150),(1e-5,.152)],.003),'hat',44,cap=False,ang=50); 
        with at(z=.022): lathe([(.0735,0),(.0728,.026)],'silk',44)
        with along((.052,-.052,.036),(1,-1,.0)): gear(.018,11,.004,'gilt',4,b=0)
    with node('bowler','D'):
        lathe(rprof([(1e-5,0),(.075,0),(.115,.004),(.122,.014),(.115,.012),(.078,.007),(.078,.03),(.070,.065),(.045,.088),(1e-5,.095)],.004),'hat',44,cap=False,ang=60)
        with at(z=.010): lathe([(.0795,0),(.0795,.02)],'silk',44)
    with node('bonnet','D'):
        lathe(rprof([(1e-5,0),(.06,0),(.135,-.012),(.14,-.006),(.066,.012),(.058,.05),(1e-5,.062)],.004),'cloth2',50,cap=False,ang=60,flute=(12,.01)); 
        with at(z=.016): torus(.064,.008,'silk',40,6)
        for k in range(5): 
            a=.5+k*.5
            with along((.068*math.cos(a),-.068*math.sin(a),.022),(math.cos(a),-math.sin(a),.6)): 
                for p in range(6): 
                    with at(rz=TAU*p/6): 
                        with at(.010,0,.002,ry=-.5,sy=.6,sz=.3): sphere(.010,'petal',8,6)
                sphere(.005,'gilt',8,6)
def mite():
    with node('mite','D'):   # tick-mite, faces -y, about 5cm
        with at(z=.012):
            with at(sz=.62,s=1,sy=1.25): sphere(.016,'brass',18,12)
            for s in(-1,1):
                with at(s*.0075,.002,.0045,rz=s*.12,sz=.55,s=1,sy=1.5): sphere(.0125,'copper',16,10)
                for y in(-.010,.002,.013): tube(catmull([(s*.012,y,0),(s*.024,y*1.3,.006),(s*.031,y*1.6,-.012)],4),[.0016,.0009],'steel',5)
                tube(catmull([(s*.004,-.022,.002),(s*.009,-.034,.010),(s*.016,-.040,.008)],4),.0008,'steel',4); 
                with at(s*.0055,-.0235,.003): sphere(.0028,'redeye',8,6)
            with at(0,-.021,0): sphere(.0085,'brass_dark',14,9)
            with at(0,.006,.0135): torus(.0035,.0011,'gilt',12,5); cyl(.001,.006,'gilt',6)
def playerheads():
    with node('h.hour','D'):   # precision
        neck(.05,.04)
        with at(z=.04):
            for z in(0,.29): 
                with at(z=z): lathe(rprof([(1e-5,0),(.10,0),(.108,.006),(.108,.018),(.10,.024),(1e-5,.024)],.003),'brass',48,cap=False)
            for i in range(4): 
                a=TAU*i/4+PI/4
                with at(.092*math.cos(a),.092*math.sin(a),.024): lathe(rprof([(.008,0),(.005,.03),(.010,.133),(.005,.236),(.008,.266)],.01),'gilt',14)
            lathe([(.03,.026),(.062,.035),(.078,.065),(.070,.10),(.035,.138),(.011,.157),(.035,.176),(.070,.214),(.078,.249),(.062,.279),(.03,.288)],'headglass',44,cap=False,ang=80)
            lathe([(1e-5,.032),(.058,.036),(.072,.058),(.050,.080),(1e-5,.105)],'sand',36,cap=False,ang=60); lathe([(1e-5,.160),(.028,.178),(.058,.208),(1e-5,.202)],'sand',36,cap=False,ang=60)
            tube([(0,0,.09),(0,0,.17)],.0022,'sand',6)
    with node('h.whistle','D'): # speed
        neck(.05,.04)
        with at(z=.04):
            lathe(rprof([(.055,0),(.075,.01),(.075,.03),(.050,.045),(.050,.075),(.085,.085),(.090,.10),(.040,.11),(.030,.115),(.030,.13),(.078,.14),(.082,.15),(.082,.27),(.074,.30),(.035,.325),(.015,.33),(.015,.35),(1e-5,.355)],.004),'brass',52,cap=False)
            for z in(.165,.255): 
                with at(z=z): torus(.083,.004,'copper',52,7)
            for k in range(8): 
                a=TAU*k/8; box_at(a,.0835,.21)
            tube(catmull([(.05,0,.06),(.12,0,.07),(.13,0,.13),(.10,0,.17),(.135,0,.22)],7),.007,'copper',10); 
            with at(.137,0,.235): sphere(.018,'redpaint',16,10)
            with at(0,0,.35): finial(.018,.04,'gilt')
    with node('h.cup','D'): # kindness
        neck(.05,.04)
        with at(z=.04):
            lathe(rprof([(1e-5,0),(.055,0),(.12,.018),(.150,.034),(.152,.040),(.118,.030),(.05,.018),(1e-5,.018)],.004),'china2',60,cap=False)
            with at(z=.02): 
                lathe(rprof([(1e-5,0),(.050,0),(.054,.01),(.085,.045),(.112,.11),(.120,.175),(.124,.19),(.118,.19),(.112,.172),(.104,.11),(.08,.055),(1e-5,.04)],.004),'china2',64,cap=False,ang=55)
                with at(z=.189): torus(.1215,.0035,'gilt',60,6)
                with at(z=.10): torus(.1095,.002,'gilt',60,5)
                tube(catmull([(.105,0,.155),(.17,0,.165),(.185,0,.11),(.14,0,.05),(.085,0,.05)],8),[.011,.009,.009,.010],'china2',12)
                lathe([(1e-5,.165),(.1115,.165)][::-1],'glowcoffee',44,cap=False)
def box_at(a,r,z):
    with at(rz=a): box(.006,.014,.05,'brass_dark',.002,c=(r,0,z))
def build():
    gent(); gown(); heavy(); cape(); ruff()
    h_lamp(); h_gram(); h_helm(); h_orrery(); h_cage(); h_clock(); h_pot(); h_bulb(); h_gauge(); h_camera(); h_teapot(); hats(); mite(); playerheads()
if __name__=='__main__':
    from export import *
    build(); out=finalize(); L=[localize(o) for o in out]
    par=lambda n:n.split('.')[0]+('.'+n.split('.')[1] if n.startswith('h.') else '')
    for nd in {o['node'] for o in L}: vertex_ao([o for o in L if o['node']==nd],48,.10,1.15)
    pack(A+'patrons.bin',merge(L),dict(nodes=nodes_meta()))
    from collections import Counter
    c=Counter(); 
    for o in out: c[o['node']]+=len(o['P'])
    print(c.most_common(60))

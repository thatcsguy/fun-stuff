from export import *; import patrons
def gearN(n,mat,sp=5): r=n*.005; gear(r+.0042,n,.022,mat,spokes=sp,b=.0014,h=.0092,rim=.16)
def frame(w,h,mat='enamel'):
    with at(0,.03,0): box(w,.03,h,mat,.012,3)
    sweep_rect(w,h,[(-.012,-.016),(-.012,.0),(-.006,.010),(.004,.020),(.018,.020),(.028,.012),(.028,-.02)][::-1],'brass')
    for sx in(-1,1):
        for sz in(-1,1):
            with along((sx*(w/2-.035),.013,sz*(h/2-.035)),(0,-1,0)): lathe([(.011,0),(.010,.003),(.006,.005),(1e-5,.0055)],'brass',18,cap=False)
def build():
    I=lambda n:node(n,'D')
    with I('pz.valves'):
        frame(1.24,.66)
        pipe([(-.62,-.0,-.02),(.62,-.0,-.02)],.018,'copper')
        for i in(-1,0,1):
            x=i*.38; pipe([(x,0,-.02),(x,0,.04)],.016,'copper'); pipe([(x,0,-.02),(x,0,-.14)],.016,'copper')
            with at(x,-.005,.145): 
                with along((0,.02,0),(0,-1,0)): lathe(rprof([(.08,-.0),(.118,.0),(.120,.022),(.128,.026),(.128,.040),(.118,.044),(.112,.034)],.003),'brass',64,cap=False)
                disc(.113,'gauge',.004,64)
    with I('pz.needle'):
        with at(rx=PI/2): prism([(-.004,-.028),(.004,-.028),(.0022,.088),(-.0022,.088)],.002,'ebony',b=.0004,seg=1); lathe(rprof([(1e-5,0),(.012,0),(.012,.005),(1e-5,.007)],.001),'brass',22,cap=False)
    with I('pz.wheel'):
        with along((0,0,0),(0,-1,0)):
            torus(.085,.0105,'redpaint',56,12); cyl(.012,.05,'steel',18,z=-.045); lathe(rprof([(1e-5,-.012),(.022,-.012),(.024,.0),(.020,.012),(1e-5,.015)],.003),'brass',26,cap=False)
            for k in range(5):
                a=TAU*k/5+PI/2; tube(catmull([(.016*math.cos(a),.016*math.sin(a),0),(.05*math.cos(a+.12),.05*math.sin(a+.12),-.004),(.084*math.cos(a),.084*math.sin(a),0)],5),[.0085,.0065,.0085],'redpaint',10)
            with at(.0,.085,.010): sphere(.010,'brass',14,9)
    s=.145
    def tile():
        box(s-.004,.012,s-.004,'enamel',.004,2,c=(0,.020,0)); 
        for x in(-1,1):
            for z in(-1,1):
                with along((x*(s/2-.013),.014,z*(s/2-.013)),(0,-1,0)): lathe([(.0045,0),(.003,.002),(1e-5,.0025)],'brass',10,cap=False)
    def pp(P):
        tube(bend(P,.045,8),.0185,'brass',18); 
        for a,b in((P[0],P[1]),(P[-1],P[-2])):
            d=np.array(b,float)-np.array(a,float); d/=np.linalg.norm(d); collar(np.array(a)+d*.011,d,.0185,'copper')
    with I('pp.i'): tile(); pp([(-s/2,-.012,0),(s/2,-.012,0)]); win((0,-.012,0),(1,0,0))
    with I('pp.l'): tile(); pp([(-s/2,-.012,0),(0,-.012,0),(0,-.012,-s/2)]); win((-.020,-.012,-.020),(1,0,-1))
    with I('pp.t'): tile(); pp([(-s/2,-.012,0),(s/2,-.012,0)]); tube([(0,-.012,0),(0,-.012,-s/2)],.0185,'brass',18); collar((0,-.012,-s/2+.011),(0,0,1),.0185,'copper'); collar((0,-.012,-.026),(0,0,1),.0185,'copper'); win((0,-.012,0),(1,0,0))
    with I('pp.frame'): frame(.145*6+.05,.145*4+.05,'enamel')
    with I('pp.port'): 
        with along((0,-.012,0),(1,0,0)): lathe(rprof([(.018,-.02),(.034,-.02),(.036,.0),(.034,.04),(.022,.055),(.0185,.07)],.004),'copper',30)
    for n,m in((12,'copper'),(18,'brass'),(24,'steel')):
        with I(f'pg.{n}'):
            with at(rx=PI/2): gearN(n,m,{12:4,18:5,24:6}[n])
    with I('pg.lock'):
        with at(rx=PI/2): gearN(18,'gilt',3); 
        with along((0,-.02,0),(0,-1,0)): lathe(rprof([(1e-5,0),(.03,0),(.032,.008),(.02,.014),(1e-5,.014)],.002),'redpaint',28,cap=False)
        with at(0,-.036,0,rx=PI/2): prism([(-.004,-.012),(.004,-.012),(.004,.004),(-.004,.004)],.002,'ebony'); 
    with I('pg.drive'):
        with at(rx=PI/2): gearN(18,'brass_dark',5)
        with along((0,-.01,0),(0,-1,0)): lathe(rprof([(1e-5,0),(.022,0),(.022,.02),(1e-5,.02)],.002),'copper',24,cap=False); 
        with along((.034,-.03,0),(0,-1,0)): cyl(.008,.045,'ebony',14)
        box(.05,.008,.014,'copper',.003,c=(.016,-.032,0))
    with I('pg.peg'): 
        with along((0,.012,0),(0,-1,0)): lathe(rprof([(.017,0),(.017,.004),(.0085,.007),(.0085,.024),(1e-5,.026)],.0015),'steel',22)
    with I('pg.frame'): frame(1.30,.66,'wood_dark')
    # orrery
    with I('po.base'):
        with along((0,.05,0),(0,-1,0)):
            lathe(rprof([(1e-5,0),(.36,0),(.375,.012),(.375,.03),(.352,.036),(.345,.024),(1e-5,.022)],.004),'enamelk',110,cap=False)
            with at(z=.034): torus(.362,.007,'brass',110,10)
            for i in range(48):
                a=TAU*i/48; L=.018 if i%6 else .034
                with at(rz=a): box(L,.0022 if i%6 else .0045,.0015,'gilt',0,c=(.335-L/2,0,.0245))
            r=random.Random(4)
            for i in range(70):
                a=r.uniform(0,TAU); q=.32*math.sqrt(r.random()); 
                with at(q*math.cos(a),q*math.sin(a),.0225): cyl(r.uniform(.0008,.0022),.001,'gilt',6,b=0)
        with at(0,.02,0): sphere(.042,'sun',30,20)
        with at(0,-.0,.362,rx=PI/2): prism([(-.016,.0),(.016,.0),(0,-.028)],.012,'redpaint',b=.002,center=True)
    for k,(R,m,pr) in enumerate(((.09,'copper',.0135),(.15,'planetb',.018),(.21,'planetg',.022),(.275,'patcopper',.026))):
        with I(f'po.ring{k}'):
            with along((0,.012,0),(0,-1,0)): 
                lathe(rprof([(R-.012,0),(R+.012,0),(R+.012,.008),(R-.012,.008),(R-.012,0)],.0015),'brass' if k%2 else 'gilt',100,cap=False); 
                for i in range(8):
                    a=TAU*i/8
                    with at(R*math.cos(a),R*math.sin(a),.008): lathe([(.0045,0),(.004,.002),(1e-5,.0025)],'steel',10,cap=False)
                with at(0,R,.012): sphere(pr,m,26,18); 
                if k==2: 
                    with at(0,R,.012,rx=.45): torus(pr*1.7,.0032,'gilt',36,6,sq=.4)
                if k==3:
                    with at(pr*1.5,R+pr*1.1,.016): sphere(.007,'steel',12,8)
    with I('hatbox'):
        lathe(rprof([(1e-5,0),(.20,0),(.205,.01),(.205,.28),(1e-5,.28)],.004),'leather',56,cap=False)
        for z in(.02,.26): 
            with at(z=z): torus(.206,.006,'brass',56,8)
    with I('hatlid'): lathe(rprof([(.212,-.05),(.215,.0),(.20,.012),(1e-5,.018)],.005),'leather',56,cap=False); torus(.214,.005,'gilt',56,7); 
def win(p,d):
    with along(p,d):
        with at(z=-.022): lathe([(.0205,0),(.0215,.004),(.0205,.008)],'steel',22)
        with at(z=.014): lathe([(.0205,0),(.0215,.004),(.0205,.008)],'steel',22)
        lathe([(.0195,-.016),(.0198,0),(.0195,.016)],'sight',22)
import random
build(); out=finalize(); L=[localize(o) for o in out]
for nd in {o['node'] for o in L}: vertex_ao([o for o in L if o['node']==nd],40,.06,1.1)
pack(A+'puzzles.bin',merge(L),dict(nodes=nodes_meta()))

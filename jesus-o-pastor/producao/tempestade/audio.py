import numpy as np, soundfile as sf, json
from kokoro_onnx import Kokoro
from story import S
k=Kokoro("kokoro-v1.0.onnx","voices-v1.0.bin"); R=24000; rng=np.random.default_rng(4)
VO={"N":("pf_dora",.9,1),"P":("pf_dora",.86,1.24),"J":("pm_alex",.8,.97),"D":("pm_alex",1.0,1.07)}
def say(v,s):
    n,sp,pi=VO[v]; x,_=k.create(s,voice=n,speed=sp,lang="pt-br"); x=np.asarray(x).ravel()
    if pi!=1: i=np.arange(0,len(x)-1,pi); x=np.interp(i,np.arange(len(x)),x)
    return x/np.abs(x).max()*.85
out=[np.zeros(R*4)]; n=R*4; sc=[{"id":"title","a":0,"b":4.0,"l":[]}]
for sid,ls in S:
    a=n; pre=int(R*(1.6 if sid in("s5","s9") else .7)); out.append(np.zeros(pre)); n+=pre; L=[]
    for l in ls:
        x=say(l[0],l[1]); L.append([round(n/R,3),round((n+len(x))/R,3),l[1],l[0]]); g=int(R*(l[2] if len(l)>2 else .55)); out+= [x,np.zeros(g)]; n+=len(x)+g
    g=int(R*(1.3 if sid=="s8" else .5)); out.append(np.zeros(g)); n+=g
    sc.append({"id":sid,"a":round(a/R,3),"b":round(n/R,3),"l":L})
out.append(np.zeros(R*4)); n+=R*4; sc[-1]["b"]=round(n/R,3); v=np.concatenate(out); N=len(v); tt=np.arange(N)/R
A={s["id"]:s for s in sc}
def lp(x,c):  # filtro FFT
    F=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/R); return np.fft.irfft(F/(1+(f/c)**4),len(x))
def bp(x,a,b): return lp(x,b)-lp(x,a)
env=lambda pts: np.interp(tt,[p[0] for p in pts],[p[1] for p in pts])
st0,st1=A["s5"]["a"],A["s8"]["l"][1][1]+.5
sea=lp(rng.standard_normal(N),700); sea/=np.abs(sea).max(); sea*=(.55+.45*np.sin(2*np.pi*tt/5.2))
seaE=env([(0,.05),(A["s4"]["a"]-.5,.06),(A["s4"]["a"]+1,.13),(st0,.13),(st0+3,.42),(st1-.3,.42),(st1+1.2,.06),(N/R,.05)])
wind=bp(rng.standard_normal(N),300,900); wind/=np.abs(wind).max(); wind*=(.6+.4*np.sin(2*np.pi*tt/3.3+1))
windE=env([(0,0),(st0,0),(st0+2.5,.32),(st1-.3,.32),(st1+.8,0),(N/R,0)])
rain=bp(rng.standard_normal(N),2500,6000); rain/=np.abs(rain).max(); fx=sea*seaE+wind*windE+rain*windE*.22
TH=[A["s5"]["a"]+.5,A["s5"]["l"][1][0]-.5,A["s5"]["b"]-.7,A["s6"]["l"][1][0]-.6,A["s7"]["a"]+.1,A["s8"]["a"]+.1]
for q in TH:
    m=int(R*2.6); b=lp(rng.standard_normal(m),130); b=b/np.abs(b).max()*np.exp(-1.6*np.arange(m)/R)*.55; p=int((q+.25)*R); fx[p:p+m]+=b[:N-p]
# trilha original: arpejo suave; some na tempestade, volta mais lenta na calmaria
f=lambda z:440*2**((z-69)/12); mu=np.zeros(N+R*5)
def note(t0,z,g,d,h):
    q=np.arange(int(R*3))/R; y=(np.sin(2*np.pi*f(z)*q)+h*np.sin(2*np.pi*2*f(z)*q)+.3*h*np.sin(2*np.pi*3*f(z)*q))*np.exp(-d*q)*np.minimum(1,q/.012); p=int(t0*R)
    if p<N: mu[p:p+len(y)]+=y*g
ch=[[50,57,62,66],[55,59,62,67],[52,59,64,67],[45,57,61,64]]; me=[74,0,78,76,74,0,71,0,79,78,76,0,73,76,74,0]
t=0;i=0
while t<N/R:
    if st0+1<t<st1:
        note(t,[38,38,41,40][(i//4)%4],.16,1.2,.6); t+=.5
    else:
        c=ch[(i//8)%4]; note(t,c[[0,2,1,3,2,3,1,2][i%8]],.1,1.7,.35)
        if i%2==0 and me[(i//2)%16]: note(t,me[(i//2)%16],.13,1.9,.2)
        t+=.42 if t<st0 else .5
    i+=1
mu=mu[:N]/np.abs(mu).max()*.3
e=np.convolve(np.abs(v),np.ones(R//4)/(R//4),'same'); du=np.where(e>.01,.24,.85); du=np.convolve(du,np.ones(R//2)/(R//2),'same')
fo=np.ones(N); fo[-R*3:]=np.linspace(1,0,R*3); bed=(mu*du+fx*np.where(du<.6,.3,1)*1.0)
bed2=np.roll(bed,int(.011*R)); m=np.stack([(v+bed)*fo,(v+.55*bed+.45*bed2)*fo],1); m=m/np.abs(m).max()*.95
sf.write("mix.wav",m,R); json.dump({"dur":N/R,"scenes":sc,"th":TH,"st":[st0,st1]},open("tl.json","w"),ensure_ascii=False)
rms=lambda x:20*np.log10(np.sqrt((x**2).mean())+1e-9)
for s in sc[1:]:
    for l in s["l"]: a,b=int(l[0]*R),int(l[1]*R); print(s["id"],l[3],round(l[1]-l[0],1),"voz-fundo dB",round(rms(v[a:b])-rms(bed[a:b]),1))
print(N/R)

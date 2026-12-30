import numpy as np, soundfile as sf, json
from kokoro_onnx import Kokoro
from story import S
k=Kokoro("kokoro-v1.0.onnx","voices-v1.0.bin"); R=24000; rng=np.random.default_rng(4)
VO={"N":("pf_dora",.9,1),"T":("pf_dora",.9,1.15),"J":("pm_alex",.8,.97),"D":("pm_alex",1.0,1.07)}
def say(v,s):
    if '|' in s:
        o=[]
        for w in s.split('|'): o+= [say(v,w),np.zeros(int(R*.42))]
        return np.concatenate(o[:-1])
    n,sp,pi=VO[v]; x,_=k.create(s,voice=n,speed=sp,lang="pt-br"); x=np.asarray(x).ravel()
    if pi!=1: i=np.arange(0,len(x)-1,pi); x=np.interp(i,np.arange(len(x)),x)
    return x/np.abs(x).max()*.85
out=[np.zeros(R*4)]; n=R*4; sc=[{"id":"title","a":0,"b":4.0,"l":[]}]
for sid,ls in S:
    a=n; pre=int(R*(1.2 if sid=="s8" else .7)); out.append(np.zeros(pre)); n+=pre; L=[]
    for l in ls:
        x=say(l[0],l[1]); L.append([round(n/R,3),round((n+len(x))/R,3),l[1].replace('!|',', '),l[0]]); g=int(R*(l[2] if len(l)>2 else .55)); out+= [x,np.zeros(g)]; n+=len(x)+g
    g=int(R*(.5)); out.append(np.zeros(g)); n+=g
    sc.append({"id":sid,"a":round(a/R,3),"b":round(n/R,3),"l":L})
out.append(np.zeros(R*4)); n+=R*4; sc[-1]["b"]=round(n/R,3); v=np.concatenate(out); N=len(v); tt=np.arange(N)/R
fx=np.zeros(N)
# trilha original: arpejo suave; some na tempestade, volta mais lenta na calmaria
f=lambda z:440*2**((z-69)/12); mu=np.zeros(N+R*5)
def note(t0,z,g,d,h):
    q=np.arange(int(R*3))/R; y=(np.sin(2*np.pi*f(z)*q)+h*np.sin(2*np.pi*2*f(z)*q)+.3*h*np.sin(2*np.pi*3*f(z)*q))*np.exp(-d*q)*np.minimum(1,q/.012); p=int(t0*R)
    if p<N: mu[p:p+len(y)]+=y*g
ch=[[43,59,62,67],[48,60,64,67],[50,57,62,66],[43,59,62,67]]; me=[79,0,83,81,79,0,76,0,74,78,81,0,79,0,0,0]
t=0;i=0
while t<N/R:
    c=ch[(i//8)%4]; note(t,c[[0,2,3,1,0,3,2,1][i%8]],.13,2.6,.5)
    if i%2==0 and me[(i//2)%16]: note(t,me[(i//2)%16],.12,2.2,.35)
    t+=.3; i+=1
mu=mu[:N]/np.abs(mu).max()*.3
e=np.convolve(np.abs(v),np.ones(R//4)/(R//4),'same'); du=np.where(e>.01,.24,.85); du=np.convolve(du,np.ones(R//2)/(R//2),'same')
fo=np.ones(N); fo[-R*3:]=np.linspace(1,0,R*3); bed=(mu*du+fx*np.where(du<.6,.3,1)*1.0)
bed2=np.roll(bed,int(.011*R)); m=np.stack([(v+bed)*fo,(v+.55*bed+.45*bed2)*fo],1); m=m/np.abs(m).max()*.95
sf.write("mix.wav",m,R); json.dump({"dur":N/R,"scenes":sc},open("tl.json","w"),ensure_ascii=False)
rms=lambda x:20*np.log10(np.sqrt((x**2).mean())+1e-9)
for s in sc[1:]:
    for l in s["l"]: a,b=int(l[0]*R),int(l[1]*R); print(s["id"],l[3],round(l[1]-l[0],1),"voz-fundo dB",round(rms(v[a:b])-rms(bed[a:b]),1))
print(N/R)

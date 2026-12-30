import numpy as np, soundfile as sf, json
from kokoro_onnx import Kokoro
from story import S
k=Kokoro("kokoro-v1.0.onnx","voices-v1.0.bin"); R=24000
print([v for v in k.get_voices() if v.startswith('p')])
out=[np.zeros(int(R*4.0))]; t=4.0; scenes=[{"id":"title","a":0,"b":4.0,"l":[]}]
for sid,ls in S:
    a=t; L=[]
    out.append(np.zeros(int(R*.7))); t+=int(R*.7)/R
    for s in ls:
        x,_=k.create(s,voice="pf_dora",speed=0.88,lang="pt-br"); x=np.asarray(x).ravel()
        L.append([round(t,3),round(t+len(x)/R,3),s]); out.append(x); t+=len(x)/R
        g=np.zeros(int(R*.55)); out.append(g); t+=len(g)/R
    out.append(np.zeros(int(R*.5))); t+=int(R*.5)/R
    scenes.append({"id":sid,"a":round(a,3),"b":round(t,3),"l":L})
out.append(np.zeros(R*4)); t+=4; scenes[-1]["b"]=round(t,3)
v=np.concatenate(out); v=v/np.abs(v).max()*.89; N=len(v)
# trilha original: caixinha de música
m=np.zeros(N+R*4); f=lambda n:440*2**((n-69)/12)
ch=[[60,64,67,72],[57,60,64,69],[65,69,72,77],[55,59,62,67]]
mel=[76,79,72,74, 72,76,69,71, 77,76,74,72, 74,71,67,0]
b=.62; i=0
while i*b<N/R:
    c=ch[(i//4)%4]; n=[c[i%4]+0]
    if i%2==0 and mel[(i//2)%16]: n.append(mel[(i//2)%16])
    for q in n:
        tt=np.arange(int(R*2.2))/R
        y=(np.sin(2*np.pi*f(q)*tt)+.25*np.sin(4*np.pi*f(q)*tt)*np.exp(-3*tt))*np.exp(-2.2*tt)*np.minimum(1,tt/.008)
        p=int(i*b*R); m[p:p+len(y)]+=y*.12
    i+=1
m=m[:N]; e=np.convolve(np.abs(v),np.ones(R//4)/(R//4),'same'); duck=np.where(e>.01,.32,.8); duck=np.convolve(duck,np.ones(R//2)/(R//2),'same')
m=m/np.abs(m).max()*.30*duck; fo=np.ones(N); fo[-R*3:]=np.linspace(1,0,R*3)
sf.write("mix.wav",np.clip((v+m)*fo,-1,1),R); sf.write("voz.wav",v,R)
json.dump({"dur":N/R,"scenes":scenes},open("tl.json","w"),ensure_ascii=False); print(N/R,[ (s["id"],round(s["b"]-s["a"],1)) for s in scenes])

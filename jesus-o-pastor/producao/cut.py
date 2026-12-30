import json,subprocess
J=[("paes","Cinco Paes e Dois Peixes TikTok.mp4","s5","s9","corte-paes.mp4")]
for d,f,a,b,o in J:
    s={x["id"]:x for x in json.load(open(f"/home/claude/{d}/tl.json"))["scenes"]}; A,B=s[a]["a"],s[b]["b"]; du=2.2+B-A
    fc=f"[0:v]trim=1.0:3.2,setpts=PTS-STARTPTS[v0];[0:a]atrim=1.0:3.2,asetpts=PTS-STARTPTS,aformat=channel_layouts=stereo,afade=t=in:d=0.15,afade=t=out:st=1.9:d=0.3[a0];[0:v]trim={A}:{B},setpts=PTS-STARTPTS[v1];[0:a]atrim={A}:{B},asetpts=PTS-STARTPTS,aformat=channel_layouts=stereo,afade=t=in:d=0.3[a1];[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][x];[x]afade=t=out:st={du-.8}:d=0.8[a]"
    subprocess.run(["ffmpeg","-v","error","-y","-i",f"/home/claude/{d}/{f}","-filter_complex",fc,"-map","[v]","-map","[a]","-r","24","-c:v","libx264","-preset","fast","-crf","19","-pix_fmt","yuv420p","-c:a","aac","-b:a","192k","-movflags","+faststart","/home/claude/cortes/"+o],check=True); print(o,round(du,1))

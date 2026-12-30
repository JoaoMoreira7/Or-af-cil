import sys,json,base64,subprocess
from playwright.sync_api import sync_playwright
mode,v,a,b,out=sys.argv[1],int(sys.argv[2]),float(sys.argv[3]),float(sys.argv[4]),sys.argv[5]
tl=json.load(open('tl.json'))
with sync_playwright() as p:
    br=p.chromium.launch(); pg=br.new_page(); pg.on('pageerror',lambda e:print('ERR',e)); pg.goto('file:///home/claude/tempestade/anim.html')
    pg.evaluate("async()=>{await document.fonts.ready}"); pg.evaluate("([v,t])=>init(v,t)",[v,tl])
    if mode=='sheet':
        for i,s in enumerate(tl['scenes']):
            for j,f in enumerate((.3,.8)):
                open(f'{out}_{i:02d}{j}.jpg','wb').write(base64.b64decode(pg.evaluate("t=>jpg(t,.8)",s['a']+(s['b']-s['a'])*f)))
    else:
        ff=subprocess.Popen(['ffmpeg','-v','error','-y','-f','image2pipe','-framerate','24','-c:v','mjpeg','-i','-','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p',out],stdin=subprocess.PIPE)
        n0,n1=round(a*24),round(b*24)
        for n in range(n0,n1): ff.stdin.write(base64.b64decode(pg.evaluate("t=>jpg(t)",n/24)))
        ff.stdin.close(); ff.wait()

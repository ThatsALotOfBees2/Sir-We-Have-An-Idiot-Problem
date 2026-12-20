import sys
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance
B='/tmp/claude-0/s/148847220354/scratchpad/ui-mockups/a-tactical/bg/'
def key(path, bg, tol=18, soft=40, spill_green=False):
    a=np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    d=np.sqrt(((a-np.array(bg,np.float32))**2).sum(-1))
    al=np.clip((d-tol)/soft,0,1)
    if spill_green:
        g=a[...,1]; mx=np.maximum(a[...,0],a[...,2]); a[...,1]=np.minimum(g,mx*1.05+4)
    out=np.dstack([a,al*255]).astype(np.uint8)
    im=Image.fromarray(out,'RGBA'); return im.crop(im.getbbox())
def grade(im, warm=(1.06,1.0,0.9), bright=0.92):
    a=np.asarray(im).astype(np.float32); a[...,0]*=warm[0]*bright; a[...,1]*=warm[1]*bright; a[...,2]*=warm[2]*bright
    return Image.fromarray(np.clip(a,0,255).astype(np.uint8),im.mode)
def shadow(base, cx, cy, w, h, op=0.55):
    sh=Image.new('L',base.size,0); from PIL import ImageDraw
    ImageDraw.Draw(sh).ellipse([cx-w/2,cy-h/2,cx+w/2,cy+h/2],fill=int(255*op))
    sh=sh.filter(ImageFilter.GaussianBlur(h*0.35))
    dark=Image.new('RGBA',base.size,(30,14,8,255)); base.paste(dark,(0,0),sh)
def place(base, sprite, cx, bottom, height, rgbgrade=True):
    s=sprite.resize((int(sprite.width*height/sprite.height),height),Image.LANCZOS)
    if rgbgrade: s=grade(s)
    shadow(base,cx,bottom-2,s.width*0.9,max(6,height*0.09))
    base.alpha_composite(s,(int(cx-s.width/2),int(bottom-s.height)))
def main():
    scene=Image.open(B+'map_cp0.png').convert('RGBA')
    robots={r:key(B+f'r_{r}.png',(0,255,0),spill_green=True) for r in ['scrapper','ranger','brute','gunner']}
    vm=key(B+'vm.png',(86,96,106),tol=6,soft=14)
    vmfull=Image.new('RGBA',(1280,720)); 
    a=np.asarray(Image.open(B+'vm.png').convert('RGB')).astype(np.float32); d=np.sqrt(((a-np.array([86,96,106]))**2).sum(-1)); al=np.clip((d-6)/14,0,1)
    vmfull=Image.fromarray(np.dstack([a,al*255]).astype(np.uint8),'RGBA')
    turret=key(B+'turret.png',(0,255,0),spill_green=True)
    # --- combat scene
    s=scene.copy()
    for r,cx,bot,h in [('ranger',760,392,44),('scrapper',700,398,48),('gunner',880,402,52),('scrapper',808,410,56),('brute',640,436,92),('ranger',930,424,62),('scrapper',560,452,70)]:
        place(s,robots[r],cx,bot,h)
    s.alpha_composite(vmfull)
    s=ImageEnhance.Contrast(s.convert('RGB')).enhance(1.04)
    s.save(B+'scene_combat.png')
    # --- sentry scene (looking at a deployed sentry)
    s=scene.copy()
    for r,cx,bot,h in [('scrapper',790,392,40),('ranger',850,396,44)]:
        place(s,robots[r],cx,bot,h)
    place(s,turret,470,560,300)
    s.alpha_composite(vmfull)
    s.convert('RGB').save(B+'scene_sentry.png')
    # --- blurred variants for modals / menus
    Image.open(B+'scene_combat.png').filter(ImageFilter.GaussianBlur(14)).save(B+'scene_combat_blur.png')
    m=Image.open('/tmp/claude-0/s/148847220354/scratchpad/ui-mockups/ref/menu.png').convert('RGB')
    m.save(B+'menu_ref.png')
    print('ok')

if __name__=="__main__" and len(sys.argv)==1:
    main()

def menu():
    scene=Image.open(B+'map_cp0.png').convert('RGBA')
    robots={r:key(B+f'r_{r}.png',(0,255,0),spill_green=True) for r in ['scrapper','ranger','brute','gunner']}
    s=scene.copy()
    for r,cx,bot,h in [('ranger',800,388,38),('scrapper',845,390,40),('gunner',880,394,44),('scrapper',760,396,46),('ranger',925,404,52),('scrapper',700,410,58),('gunner',980,420,70),('brute',860,470,140),('scrapper',640,452,84),('ranger',1080,470,110),('scrapper',990,520,150)]:
        place(s,robots[r],cx,bot,h)
    s.convert('RGB').save('/tmp/claude-0/s/148847220354/scratchpad/ui-mockups/a-tactical/assets/menu_scene.jpg',quality=90)
if __name__=="__main__" and len(sys.argv)>1 and sys.argv[1]=='menu': menu()

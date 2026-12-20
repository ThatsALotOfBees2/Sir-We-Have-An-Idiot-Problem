import sys; sys.path.insert(0,'/tmp/claude-0/s/148847220354/scratchpad/ui-mockups/a-tactical/tools')
from composite import key
from PIL import Image
B='/tmp/claude-0/s/148847220354/scratchpad/ui-mockups/a-tactical/bg/'; A='/tmp/claude-0/s/148847220354/scratchpad/ui-mockups/a-tactical/assets/'
for w in ['ar_warden','smg_hornet','sg_breaker','dmr_longbow','lmg_bulwark','plasma_ember','arc_tesla','gl_thumper','rail_lance','p_sidekick','rv_magnum','mp_stinger','sg_sawedoff']:
    im=key(B+f'w_{w}.png',(0,255,0),spill_green=True); im.save(A+f'w_{w}.png'); print(w, im.size)
for m in ['rust_canyon','frost_relay','neon_district','ironworks','verdant_dam']:
    Image.open(B+f'map_{m}.png').convert('RGB').resize((480,270),Image.LANCZOS).save(A+f'map_{m}.jpg',quality=88)
for n in ['scene_combat','scene_sentry','hero_rust','map_cp0']:
    Image.open(B+n+'.png').convert('RGB').save(A+n+'.jpg',quality=90)

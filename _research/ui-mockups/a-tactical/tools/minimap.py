import math, sys
def mm(heading=32, size=188):
    C=size/2; R=84
    o=[]
    o.append(f'<svg viewBox="0 0 {size} {size}" width="{size}" height="{size}">')
    o.append(f'<defs><clipPath id="mmc"><circle cx="{C}" cy="{C}" r="{R}"/></clipPath>'
             f'<radialGradient id="cone" cx="{C}" cy="{C}" r="70" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>')
    o.append(f'<g clip-path="url(#mmc)">')
    # topo lines
    for i,(cx,cy,rx,ry) in enumerate([(20,40,60,40),(170,150,70,50),(10,170,50,40),(180,20,60,45)]):
        for k in range(3):
            o.append(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx-k*14}" ry="{ry-k*10}" fill="none" stroke="rgba(255,255,255,.05)"/>')
    # grid rotated with heading
    o.append(f'<g transform="rotate({-heading} {C} {C})" stroke="rgba(255,255,255,.045)">')
    for x in range(-200,400,24): o.append(f'<line x1="{x}" y1="-200" x2="{x}" y2="400"/>')
    for y in range(-200,400,24): o.append(f'<line x1="-200" y1="{y}" x2="400" y2="{y}"/>')
    o.append('</g>')
    lane="M122 210 C 114 160, 88 132, 94 94 S 70 28, 56 -16"
    o.append(f'<path d="{lane}" fill="none" stroke="rgba(220,232,240,.30)" stroke-width="34"/>')
    o.append(f'<path d="{lane}" fill="none" stroke="#1a2228" stroke-width="31.5"/>')
    o.append(f'<path d="{lane}" fill="none" stroke="rgba(220,232,240,.09)" stroke-width="31.5"/>')
    o.append(f'<path d="{lane}" fill="none" stroke="rgba(220,232,240,.22)" stroke-width="1" stroke-dasharray="3 5"/>')
    # gates: (x,y,angle,color,dash)
    def gate(x,y,a,col,w=36,extra=''):
        return f'<g transform="translate({x} {y}) rotate({a})"><rect x="{-w/2}" y="-2.5" width="{w}" height="5" fill="{col}" {extra}/></g>'
    o.append(gate(66,12,-28,'none',36,'stroke="#ff4b3f" stroke-dasharray="3 2" stroke-width="1.2"'))
    o.append('<g transform="translate(66 12) rotate(-28)"><path d="M-4 -4 L4 4 M4 -4 L-4 4" stroke="#ff4b3f" stroke-width="1.6"/></g>')
    o.append(gate(86,58,-22,'#ffc23a'))
    o.append('<g transform="translate(86 58) rotate(-22)"><rect x="-21" y="-5.5" width="42" height="11" fill="none" stroke="#ff8a1e" stroke-width="1"/></g>')
    o.append(gate(103,140,-30,'#46e08a'))
    # beacon
    o.append('<circle cx="78" cy="40" r="7" fill="none" stroke="#ff8a1e" stroke-width="1" stroke-dasharray="2 2"/><circle cx="78" cy="40" r="2" fill="#ff8a1e"/>')
    # enemies
    for (x,y) in [(70,32),(77,45),(64,47),(83,40),(72,24),(60,20),(80,28),(68,4),(88,48)]:
        o.append(f'<circle cx="{x}" cy="{y}" r="2.6" fill="#ff4b3f"/>')
    o.append('<path d="M54 -2 l7 7 -7 7 -7 -7z" fill="#ff4b3f" stroke="#fff" stroke-width=".8"/>')  # boss
    o.append('<path d="M100 30 l3 3 -3 3 -3 -3z" fill="#ff4b3f"/>')  # flyer
    # friendlies: sentries, mates, terminal
    for (x,y) in [(106,74),(72,80)]:
        o.append(f'<rect x="{x-3.5}" y="{y-3.5}" width="7" height="7" fill="#46e08a" stroke="#0b0e11" stroke-width="1"/>')
    for (x,y,a) in [(104,106,-20),(80,116,10),(92,124,0)]:
        o.append(f'<path transform="translate({x} {y}) rotate({a})" d="M0 -5 L4 4 L0 2 L-4 4Z" fill="#4cb8ff" stroke="#0b0e11" stroke-width=".8"/>')
    o.append('<rect x="114" y="122" width="10" height="10" fill="#0b0e11" stroke="#ff8a1e"/><path d="M116.5 125h5M119 125v4.5" stroke="#ff8a1e" stroke-width="1.2"/>')
    # view cone + player
    o.append(f'<path d="M{C} {C} L{C-38} {C-70} A 80 80 0 0 1 {C+38} {C-70} Z" fill="url(#cone)"/>')
    o.append(f'<path d="M{C} {C-7} L{C+5.5} {C+6} L{C} {C+3} L{C-5.5} {C+6} Z" fill="#fff" stroke="#0b0e11" stroke-width="1"/>')
    o.append('</g>')
    # ring + ticks
    o.append(f'<circle cx="{C}" cy="{C}" r="{R}" fill="none" stroke="rgba(225,236,245,.28)"/>')
    for b in range(0,360,10):
        a=math.radians(b-heading); r1=R+2; r2=R+(7 if b%30==0 else 4)
        o.append(f'<line x1="{C+r1*math.sin(a):.1f}" y1="{C-r1*math.cos(a):.1f}" x2="{C+r2*math.sin(a):.1f}" y2="{C-r2*math.cos(a):.1f}" stroke="rgba(225,236,245,{.6 if b%30==0 else .28})" stroke-width="1"/>')
    for b,l in [(0,'N'),(90,'E'),(180,'S'),(270,'W')]:
        a=math.radians(b-heading); r=R+15
        col='#ff8a1e' if l=='N' else 'rgba(225,236,245,.75)'
        o.append(f'<text x="{C+r*math.sin(a):.1f}" y="{C-r*math.cos(a)+3.6:.1f}" text-anchor="middle" font-family="JetBrains Mono" font-weight="700" font-size="10" fill="{col}">{l}</text>')
    # heading caret at top
    o.append(f'<path d="M{C-5} 0 L{C+5} 0 L{C} 6 Z" fill="#fff"/>')
    # spawn direction notch (hostile) on ring
    a=math.radians(-24); o.append(f'<circle cx="{C+R*math.sin(a):.1f}" cy="{C-R*math.cos(a):.1f}" r="3.2" fill="#ff4b3f" stroke="#0b0e11"/>')
    o.append('</svg>')
    return '\n'.join(o)
def ddir(angle=235):
    # damage arc around crosshair, angle clockwise from up
    R=118; span=40
    a0=math.radians(angle-span/2); a1=math.radians(angle+span/2)
    x0,y0=130+R*math.sin(a0),130-R*math.cos(a0); x1,y1=130+R*math.sin(a1),130-R*math.cos(a1)
    R2=R-14; x2,y2=130+R2*math.sin(a1),130-R2*math.cos(a1); x3,y3=130+R2*math.sin(a0),130-R2*math.cos(a0)
    am=math.radians(angle); 
    return (f'<svg viewBox="0 0 260 260"><defs><linearGradient id="dg" gradientUnits="userSpaceOnUse" x1="{130+R2*math.sin(am):.1f}" y1="{130-R2*math.cos(am):.1f}" x2="{130+(R+8)*math.sin(am):.1f}" y2="{130-(R+8)*math.cos(am):.1f}"><stop offset="0" stop-color="#ff4b3f" stop-opacity=".0"/><stop offset="1" stop-color="#ff4b3f" stop-opacity="1"/></linearGradient></defs>'
            f'<path d="M{x0:.1f} {y0:.1f} A{R} {R} 0 0 1 {x1:.1f} {y1:.1f} L{x2:.1f} {y2:.1f} A{R2} {R2} 0 0 0 {x3:.1f} {y3:.1f} Z" fill="url(#dg)"/>'
            f'<path d="M{130+(R+4)*math.sin(am-0.05):.1f} {130-(R+4)*math.cos(am-0.05):.1f} L{130+(R+11)*math.sin(am):.1f} {130-(R+11)*math.cos(am):.1f} L{130+(R+4)*math.sin(am+0.05):.1f} {130-(R+4)*math.cos(am+0.05):.1f}" fill="#ff4b3f"/></svg>')
if __name__=='__main__':
    open(sys.argv[1],'w').write(mm())
    open(sys.argv[2],'w').write(ddir())

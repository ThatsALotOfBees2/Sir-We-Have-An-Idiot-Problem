import cv2, numpy as np, sys
ref = sys.argv[1]; out = sys.argv[2]
img = cv2.imread(ref + '/game_start.png')
mask = np.zeros(img.shape[:2], np.uint8)
rects = [(480,10,810,86),(18,92,292,242),(1052,8,1268,298),(388,212,892,312),(512,336,768,388),(462,438,808,488),(16,626,332,704),(1108,608,1268,708),(636,330,646,384)]
for x0,y0,x1,y1 in rects: mask[y0:y1, x0:x1] = 255
inp = cv2.inpaint(img, mask, 7, cv2.INPAINT_TELEA)
# soften the patches: blend a blurred copy inside the mask only
blur = cv2.GaussianBlur(inp, (0,0), 6)
m3 = cv2.GaussianBlur(mask, (0,0), 8).astype(np.float32)[...,None]/255
clean = (inp*(1-m3) + blur*m3).astype(np.uint8)
cv2.imwrite(out + '/scene_clean.png', clean)
# scene for the HUD: slight depth blur
cv2.imwrite(out + '/scene_hud.jpg', cv2.GaussianBlur(clean, (0,0), 1.6), [cv2.IMWRITE_JPEG_QUALITY, 90])
# scene behind modals: heavier blur
cv2.imwrite(out + '/scene_modal.jpg', cv2.GaussianBlur(clean, (0,0), 9), [cv2.IMWRITE_JPEG_QUALITY, 88])
# menu backdrop: duotone navy->cyan of blurred menu.png right side
m = cv2.imread(ref + '/menu.png')
m = cv2.GaussianBlur(m, (0,0), 10)
g = cv2.cvtColor(m, cv2.COLOR_BGR2GRAY).astype(np.float32)/255
g = np.clip((g-0.03)*1.9, 0, 1)
lo = np.array([20,10,4],np.float32); hi = np.array([200,170,70],np.float32)  # BGR navy -> teal
duo = lo + (hi-lo)*g[...,None]
cv2.imwrite(out + '/menu_backdrop.jpg', duo.astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 88])
# also a duotone of the clean scene (alt backdrop)
g2 = cv2.cvtColor(cv2.GaussianBlur(clean,(0,0),3), cv2.COLOR_BGR2GRAY).astype(np.float32)/255
duo2 = lo + (hi-lo)*np.clip(g2*1.1,0,1)[...,None]
cv2.imwrite(out + '/scene_duo.jpg', duo2.astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 88])

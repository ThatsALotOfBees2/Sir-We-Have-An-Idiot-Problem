import{A as e,Ar as t,Et as n,G as r,Gn as i,Lt as a,Mr as o,Q as s,Qn as c,_t as l,bt as u,c as d,f,g as p,hr as m,j as h,jr as g,jt as _,k as v,l as y,sn as b,tr as x,u as S,v as C,vt as ee}from"./three.core-C-xlVf1d.js";var te=class extends e{constructor(e){super(e),this.type=s}parse(e){let t=function(e,t){switch(e){case 1:throw Error(`THREE.HDRLoader: Read Error: `+(t||``));case 2:throw Error(`THREE.HDRLoader: Write Error: `+(t||``));case 3:throw Error(`THREE.HDRLoader: Bad File Format: `+(t||``));default:case 4:throw Error(`THREE.HDRLoader: Memory Error: `+(t||``))}},n=function(e,t,n){t||=1024;let r=e.pos,i=-1,a=0,o=``,s=String.fromCharCode.apply(null,new Uint16Array(e.subarray(r,r+128)));for(;0>(i=s.indexOf(`
`))&&a<t&&r<e.byteLength;)o+=s,a+=s.length,r+=128,s=String.fromCharCode.apply(null,new Uint16Array(e.subarray(r,r+128)));return-1<i&&(!1!==n&&(e.pos+=a+i+1),o+s.slice(0,i))},i=function(e){let r=/^#\?(\S+)/,i=/^\s*GAMMA\s*=\s*(\d+(\.\d+)?)\s*$/,a=/^\s*EXPOSURE\s*=\s*(\d+(\.\d+)?)\s*$/,o=/^\s*FORMAT=(\S+)\s*$/,s=/^\s*\-Y\s+(\d+)\s+\+X\s+(\d+)\s*$/,c={valid:0,string:``,comments:``,programtype:`RGBE`,format:``,gamma:1,exposure:1,width:0,height:0},l,u;for((e.pos>=e.byteLength||!(l=n(e)))&&t(1,`no header found`),(u=l.match(r))||t(3,`bad initial token`),c.valid|=1,c.programtype=u[1],c.string+=l+`
`;l=n(e),!1!==l;)if(c.string+=l+`
`,l.charAt(0)===`#`)c.comments+=l+`
`;else if((u=l.match(i))&&(c.gamma=parseFloat(u[1])),(u=l.match(a))&&(c.exposure=parseFloat(u[1])),(u=l.match(o))&&(c.valid|=2,c.format=u[1]),(u=l.match(s))&&(c.valid|=4,c.height=parseInt(u[1],10),c.width=parseInt(u[2],10)),c.valid&2&&c.valid&4)break;return c.valid&2||t(3,`missing format specifier`),c.valid&4||t(3,`missing image size specifier`),c},a=function(e,n,r){let i=n;if(i<8||i>32767||e[0]!==2||e[1]!==2||e[2]&128)return new Uint8Array(e);i!==(e[2]<<8|e[3])&&t(3,`wrong scanline width`);let a=new Uint8Array(4*n*r);a.length||t(4,`unable to allocate buffer space`);let o=0,s=0,c=4*i,l=new Uint8Array(4),u=new Uint8Array(c),d=r;for(;d>0&&s<e.byteLength;){s+4>e.byteLength&&t(1),l[0]=e[s++],l[1]=e[s++],l[2]=e[s++],l[3]=e[s++],(l[0]!=2||l[1]!=2||(l[2]<<8|l[3])!=i)&&t(3,`bad rgbe scanline format`);let n=0,r;for(;n<c&&s<e.byteLength;){r=e[s++];let i=r>128;if(i&&(r-=128),(r===0||n+r>c)&&t(3,`bad scanline data`),i){let t=e[s++];for(let e=0;e<r;e++)u[n++]=t}else u.set(e.subarray(s,s+r),n),n+=r,s+=r}let f=i;for(let e=0;e<f;e++){let t=0;a[o]=u[e+t],t+=i,a[o+1]=u[e+t],t+=i,a[o+2]=u[e+t],t+=i,a[o+3]=u[e+t],o+=4}d--}return a},o=function(e,t,n,r){let i=2**(e[t+3]-128)/255;n[r+0]=e[t+0]*i,n[r+1]=e[t+1]*i,n[r+2]=e[t+2]*i,n[r+3]=1},c=function(e,t,n,r){let i=2**(e[t+3]-128)/255;n[r+0]=h.toHalfFloat(Math.min(e[t+0]*i,65504)),n[r+1]=h.toHalfFloat(Math.min(e[t+1]*i,65504)),n[r+2]=h.toHalfFloat(Math.min(e[t+2]*i,65504)),n[r+3]=h.toHalfFloat(1)},d=new Uint8Array(e);d.pos=0;let f=i(d),p=f.width,m=f.height,g=a(d.subarray(d.pos),p,m),_,v,y;switch(this.type){case r:y=g.length/4;let e=new Float32Array(y*4);for(let t=0;t<y;t++)o(g,t*4,e,t*4);_=e,v=r;break;case s:y=g.length/4;let t=new Uint16Array(y*4);for(let e=0;e<y;e++)c(g,e*4,t,e*4);_=t,v=s;break;default:throw Error(`THREE.HDRLoader: Unsupported type: `+this.type)}return{width:p,height:m,data:_,header:f.string,gamma:f.gamma,exposure:f.exposure,type:v,colorSpace:u,minFilter:l,magFilter:l,generateMipmaps:!1,flipY:!0}}setDataType(e){return this.type=e,this}},ne=(()=>{let e=`./`;return e.endsWith(`/`)||(e+=`/`),e})();function re(e){return`${ne}assets/${e.replace(/^\/+/,``)}`}var w=new Map,T=new Map,ie=null,ae=8;function oe(e){try{ae=e.capabilities.getMaxAnisotropy()||8}catch{}}var se=typeof createImageBitmap==`function`&&typeof navigator<`u`&&!/^((?!chrome|android).)*safari/i.test(navigator.userAgent);function ce(e){return fetch(e).then(t=>{if(!t.ok)throw Error(`${t.status} ${e}`);return t.blob()}).then(e=>createImageBitmap(e,{imageOrientation:`flipY`,premultiplyAlpha:`none`,colorSpaceConversion:`none`}))}function E(e,{srgb:t=!0,repeat:n=!0,anisotropy:r=8,mipmaps:a=!0}={}){let o=`t:${e}:${t?`s`:`l`}:${a?`m`:`n`}`,s=w.get(o);if(s)r&&s.then(e=>{e&&e.anisotropy<r&&(e.anisotropy=Math.min(r,ae))});else{let u=re(e);s=(se?ce(u):function(e){return new Promise((t,n)=>{let r=new Image;r.crossOrigin=`anonymous`,r.onload=()=>t(r),r.onerror=()=>n(Error(`failed ${e}`)),r.src=e})}(u)).then(s=>{let u=new m(s);return u.flipY=!se,u.colorSpace=t?c:``,u.wrapS=u.wrapT=n?i:p,u.generateMipmaps=a,u.minFilter=a?ee:l,u.magFilter=l,u.anisotropy=Math.min(r,ae),u.userData.shared=!0,u.userData.assetKey=o,u.name=e,u.needsUpdate=!0,u}).catch(t=>(console.warn(`[assets] texture failed:`,e,t.message||t),w.delete(o),null)),w.set(o,s)}return s}function le(e,{float:t=!1}={}){let n=`h:${e}:${t?`f`:`h`}`,i=w.get(n);if(!i){let a=new te;t&&a.setDataType(r),i=a.loadAsync(re(e)).then(t=>(t.mapping=303,t.userData.shared=!0,t.userData.assetKey=n,t.name=e,t)).catch(t=>(console.warn(`[assets] hdr failed:`,e,t.message||t),w.delete(n),null)),w.set(n,i)}return i}function ue(e){let t=`j:${e}`,n=w.get(t);return n||(n=fetch(re(e)).then(e=>{if(!e.ok)throw Error(String(e.status));return e.json()}).catch(n=>(console.warn(`[assets] json failed:`,e,n.message||n),w.delete(t),null)),w.set(t,n)),n}function de(){return ie||=ue(`manifest.json`).then(e=>e||{hdri:{},tex:{}})}function et(e,{res:t=`1k`,anisotropy:n=8}={}){let r=`p:${e}:${t}`,i=w.get(r);return i||(i=de().then(r=>{if(r&&r.tex&&!r.tex[e])return console.warn(`[assets] unknown PBR set`,e),null;let i=r?.tex?.[e]?.includes(t)?t:`1k`;return Promise.all([E(`tex/${e}/col_${i}.webp`,{srgb:!0,anisotropy:n}),E(`tex/${e}/nrm_${i}.webp`,{srgb:!1,anisotropy:n}),E(`tex/${e}/arm_1k.webp`,{srgb:!1,anisotropy:n})]).then(([t,n,r])=>!t||!n?null:{id:e,res:i,map:t,normalMap:n,arm:r,roughnessMap:r,metalnessMap:r,aoMap:r})}),w.set(r,i)),i}function tt(e){return e?e.isTexture?[e]:[...new Set([e.map,e.normalMap,e.arm].filter(Boolean))]:[]}function nt(e){for(let t of tt(e))T.set(t,(T.get(t)||0)+1);return e}function rt(e){for(let t of tt(e)){let e=(T.get(t)||0)-1;e<=0?(T.delete(t),t.dispose()):T.set(t,e)}}function it(e){let t=(typeof e==`string`?at(e):e)>>>0,n=()=>{t=t+0x6d2b79f5|0;let e=Math.imul(t^t>>>15,1|t);return(((e=e+Math.imul(e^e>>>7,61|e)^e)^e>>>14)>>>0)/4294967296};return n.range=(e,t)=>e+n()*(t-e),n.int=(e,t)=>Math.floor(e+n()*(t-e+1)),n.pick=e=>e[Math.floor(n()*e.length)%e.length],n.sign=()=>n()<.5?-1:1,n}function at(e){let t=0x811c9dc5;for(let n=0;n<e.length;n++)t^=e.charCodeAt(n),t=Math.imul(t,16777619);return t>>>0}function D(e,t,n){let r=Math.imul(e|0,374761393)+Math.imul(t|0,668265263)+Math.imul(n|0,0x55fdc781);return(((r=Math.imul(r^r>>>13,0x4bf19f61))^r>>>16)>>>0)/4294967296}function O(e,t,n,r){let i=Math.imul(e|0,374761393)+Math.imul(t|0,668265263)+Math.imul(n|0,0x7fffffff)+Math.imul(r|0,0x55fdc781);return(((i=Math.imul(i^i>>>13,0x4bf19f61))^i>>>16)>>>0)/4294967296}var k=e=>e*e*(3-2*e);function ot(e,t,n=0){let r=Math.floor(e),i=Math.floor(t),a=k(e-r),o=k(t-i),s=D(r,i,n),c=D(r+1,i,n),l=D(r,i+1,n),u=D(r+1,i+1,n);return s+(c-s)*a+(l-s)*o+(s-c-l+u)*a*o}function st(e,t,n,r=0){let i=Math.floor(e),a=Math.floor(t),o=Math.floor(n),s=k(e-i),c=k(t-a),l=k(n-o),u=(e,t,n)=>e+(t-e)*n,d=O(i,a,o,r),f=O(i+1,a,o,r),p=O(i,a+1,o,r),m=O(i+1,a+1,o,r),h=O(i,a,o+1,r),g=O(i+1,a,o+1,r),_=O(i,a+1,o+1,r),v=O(i+1,a+1,o+1,r);return u(u(u(d,f,s),u(p,m,s),c),u(u(h,g,s),u(_,v,s),c),l)}function ct(e,t,n=4,r=0){let i=0,a=.5,o=1,s=0;for(let c=0;c<n;c++)i+=ot(e*o,t*o,r+c*17)*a,s+=a,a*=.5,o*=2.03;return i/s}function lt(e,t,n,r=4,i=0){let a=0,o=.5,s=1,c=0;for(let l=0;l<r;l++)a+=st(e*s,t*s,n*s,i+l*17)*o,c+=o,o*=.5,s*=2.03;return a/c}function A(e,t,n,r=0){let i=Math.floor(e),a=Math.floor(t),o=k(e-i),s=k(t-a),c=e=>(e%n+n)%n,l=c(i),u=c(i+1),d=c(a),f=c(a+1),p=D(l,d,r),m=D(u,d,r),h=D(l,f,r),g=D(u,f,r);return p+(m-p)*o+(h-p)*s+(p-m-h+g)*o*s}function j(e,t,n=4,r=4,i=0){let a=0,o=.5,s=0,c=n;for(let n=0;n<r;n++)a+=A(e*c,t*c,c,i+n*31)*o,s+=o,o*=.5,c*=2;return a/s}function M(e,t,n,r=0){let i=e*n,a=t*n,o=Math.floor(i),s=Math.floor(a),c=9,l=9,u=0;for(let e=-1;e<=1;e++)for(let t=-1;t<=1;t++){let d=o+t,f=s+e,p=(d%n+n)%n,m=(f%n+n)%n,h=d+D(p,m,r),g=f+D(p,m,r+7),_=Math.hypot(h-i,g-a);_<c?(l=c,c=_,u=D(p,m,r+13)):_<l&&(l=_)}return[c,l,u]}var N=(e,t,n)=>e<t?t:e>n?n:e,P=(e,t,n)=>{let r=N((n-e)/(t-e),0,1);return r*r*(3-2*r)},F=(e,t,n)=>e+(t-e)*n,I=new Map;function L(e,t,n){return[e[0]+(t[0]-e[0])*n,e[1]+(t[1]-e[1])*n,e[2]+(t[2]-e[2])*n]}function R(e,t,n){let r=new v(e,t,t,b);return r.wrapS=r.wrapT=i,r.magFilter=l,r.minFilter=ee,r.generateMipmaps=!0,r.anisotropy=8,r.colorSpace=n?c:``,r.needsUpdate=!0,r.userData.shared=!0,r}function z(e,t,n,r=2){if(I.has(e))return I.get(e);let i=t*t,a=new Float32Array(i),o=new Uint8Array(i*4),s={h:0,c:[0,0,0],r:1};for(let e=0;e<t;e++)for(let r=0;r<t;r++){let i=e*t+r;n(r/t,e/t,s),a[i]=s.h,o[i*4]=N(s.c[0],0,255),o[i*4+1]=N(s.c[1],0,255),o[i*4+2]=N(s.c[2],0,255),o[i*4+3]=N(s.r*255,0,255)}let c=new Uint8Array(i*4),l=r*t/256;for(let e=0;e<t;e++)for(let n=0;n<t;n++){let r=(n-1+t)%t,i=(n+1)%t,o=(e-1+t)%t,s=(e+1)%t,u=(a[e*t+i]-a[e*t+r])*l,d=(a[s*t+n]-a[o*t+n])*l,f=Math.hypot(u,d,1),p=(e*t+n)*4;c[p]=(-u/f*.5+.5)*255,c[p+1]=(d/f*.5+.5)*255,c[p+2]=(1/f*.5+.5)*255,c[p+3]=255}let u={map:R(o,t,!0),normal:R(c,t,!1)};return I.set(e,u),u}function B(e){switch(e){case`snow`:return{a:z(`snowA`,512,(e,t,n)=>{let r=j(e,t,8,5,3),i=j(e,t,32,2,9),[a]=M(e,t,22,5);n.h=r*.6+i*.25+P(0,.3,a)*.15;let o=P(.55,.75,j(e,t,4,4,11));n.c=L(L([214,224,236],[180,192,206],r),[140,136,132],o*.55),n.r=.55+r*.25-o*.1},3),b:z(`snowB`,512,(e,t,n)=>{let r=j(e,t,4,5,21),i=A(e*256,t*256,256,4);n.h=r,n.c=L([236,242,250],[206,220,236],1-r),n.r=i>.93?.15:.7+r*.2},2)};case`asphalt`:return{a:z(`asphA`,512,(e,t,n)=>{let r=j(e,t,6,5,1),i=A(e*220,t*220,220,2),a=P(.56,.6,j(e,t,3,4,77)),[o,s]=M(e,t,5,8),c=1-P(0,.025,s-o);n.h=(i*.35+r*.4)*(1-a)-c*.3;let l=34+i*26+r*16-c*14;n.c=L([l,l,l+4],[18,18,24],a*.85),n.r=F(.62+i*.25,.1,a)},2.5),b:z(`asphB`,512,(e,t,n)=>{let r=j(e,t,8,4,31),i=e*4%1,a=t*4%1,o=Math.max(1-P(0,.03,i),1-P(0,.03,a)),s=A(Math.floor(e*4)+.5,Math.floor(t*4)+.5,4,5),c=P(.6,.64,j(e,t,4,3,55));n.h=(1-o)*.6+r*.3;let l=70+s*22+r*20-o*40;n.c=L([l,l,l+6],[30,30,38],c*.7),n.r=F(.7+r*.2,.08,Math.max(c,o*.3))},2)};case`metal`:return{a:z(`metalA`,512,(e,t,n)=>{let r=e*2%1,i=t*2%1,a=Math.max(1-P(0,.012,Math.min(r,1-r)),1-P(0,.012,Math.min(i,1-i))),o=e*48,s=t*48,c=Math.floor(o),l=Math.floor(s),u=o-c-.5,d=s-l-.5,f=(c+l)%2==0?1:-1,p=(u+f*d)*.7071,m=(u-f*d)*.7071,h=1-P(.7,1,Math.hypot(p/.36,m/.09)),g=Math.min(r,1-r),_=Math.min(i,1-i),v=g<.05&&_<.05?1-P(.006,.012,Math.hypot(g-.025,_-.025)):0,y=P(.5,.72,j(e,t,4,5,9)),b=j(e,t,16,3,2);n.h=h*.5+v*.7-a*.6+0;let x=62+b*26+h*22-a*30;n.c=L([x,x*.98,x*.96],[92,50,30],y*.8),n.r=F(.42-h*.12,.85,y)},3),b:z(`metalB`,512,(e,t,n)=>{let r=e*48%1,i=t*24%1,a=Math.max(1-P(.12,.2,Math.min(r,1-r)),1-P(.08,.14,Math.min(i,1-i))),o=P(.45,.7,j(e,t,4,5,19)),s=j(e,t,8,4,3);n.h=a;let c=20+a*(60+s*24);n.c=L([c,c*.97,c*.94],[80*a+10,42*a+8,26*a+6],o*.7),n.r=a>.5?F(.45,.85,o):.95},4)};case`grass`:return{a:z(`dirtA`,512,(e,t,n)=>{let r=j(e,t,6,5,5),[i,,a]=M(e,t,36,3),o=P(.34,.1,i)*+(a>.8),s=P(.55,.7,j(e,t,3,4,41)),c=j(e,t,20,2,8);n.h=r*.5+o*.3+c*.2,n.c=L(L([112,84,58],[78,58,40],r),[120,110,96],o*.5),n.c=L(n.c,[52,40,30],s*.6),n.r=F(.9,.35,s)-o*.1},2.2),b:z(`grassB`,512,(e,t,n)=>{j(e,t,5,5,8);let r=A(e*160,t*40,160,3)*.6+A(e*90,t*200,90,6)*.4,i=P(.4,.7,j(e,t,10,3,14)),a=P(.6,.78,j(e,t,3,3,23)),o=P(.35,.6,j(e,t,2,3,31));n.h=r*.6+i*.4;let s=L([34,58,22],[78,112,40],r*.6+i*.4);s=L(s,[22,38,16],(1-o)*.5),n.c=L(s,[104,100,56],a*.3),n.r=.8+r*.15},2.5)};default:return{a:z(`sandA`,512,(e,t,n)=>{let r=j(e,t,6,5,2),[i,,a]=M(e,t,40,6),o=P(.32,.12,i)*+(a>.86),s=j(e,t,24,2,7),c=Math.sin((t*24+j(e,t,3,3,4)*5)*Math.PI*2)*.5+.5;n.h=r*.45+o*.25+s*.1+c*.2,n.c=L(L([200,154,104],[168,118,76],r),[140,104,76],o*.5),n.r=.9-o*.1},2.2),b:z(`sandB`,512,(e,t,n)=>{let r=j(e,t,3,3,4),i=Math.sin((t*40+r*6+A(e*8,t*8,8,2)*1.2)*Math.PI*2)*.5+.5,a=j(e,t,8,4,12);n.h=i**1.6*.7+a*.3,n.c=L([214,168,112],[182,128,80],(1-i)*.5+a*.4),n.r=.95},2.2)}}}function ut(e){switch(e){case`ice`:return{side:z(`iceSide`,512,(e,t,n)=>{let[r,i,a]=M(e,t*.5+.13,6,4),o=1-P(0,.04,i-r),s=j(e,t,6,5,3),c=P(.35,.65,A(e*2,t*10,2,5));n.h=s,n.c=L(L([120,158,196],[196,224,244],a*.6+s*.4),[70,96,130],c*.35),n.c=L(n.c,[236,246,255],o*.6),n.r=.18+s*.25+o*.3}),top:B(`snow`).b};case`concrete`:return{side:z(`concSide`,512,(e,t,n)=>{let r=e*4%1,i=t*4%1,a=Math.max(1-P(0,.012,Math.min(r,1-r)),1-P(0,.012,Math.min(i,1-i))),o=Math.abs(r-.5)<.25&&Math.abs(i-.5)<.25?1-P(.008,.016,Math.hypot(r*2%.5-.25,i*2%.5-.25)):0,s=j(e,t,8,5,6),c=P(.5,.85,A(e*64,t*3,64,3))*P(.3,.9,j(e,t,4,3,8)),l=P(.58,.74,j(e,t,5,5,44));n.h=s*.4-a*.5-o*.3;let u=150+s*40-a*50-o*40-c*55;n.c=L([u,u*.99,u*.94],[62,88,44],l*.75),n.r=.88-c*.1}),top:B(`grass`).b};case`industrial`:return{side:z(`corrugated`,512,(e,t,n)=>{let r=Math.sin(e*64*Math.PI*2)*.5+.5,i=t*2%1,a=1-P(0,.01,Math.min(i,1-i)),o=P(.5,.75,j(e,t,4,5,13)+(1-t)*0),s=P(.3,.9,j(+e,t,3,4,2)),c=70+r*40-a*40-s*30;n.h=r,n.c=L([c*.92,c*.96,c],[110,56,30],o*.75),n.r=F(.45,.9,o)}),top:B(`metal`).b};default:return{side:z(`strata`,512,(e,t,n)=>{let r=t+j(e,t,4,4,2)*.12,i=A(.5,r*14,14,9),a=A(.5,r*41,41,3),o=[[150,70,38],[196,112,62],[222,170,112],[120,60,36],[178,96,52],[232,196,146]],s=Math.floor(i*o.length)%o.length,c=L(o[s],o[(s+1)%o.length],P(.3,.7,a)*.35),l=1-P(0,.08,Math.abs(r*41%1-.5)*2-.9),u=j(e,t,10,4,5),d=P(.6,.95,A(e*32,t*3,32,6))*P(.4,.8,j(e,t,4,3,21));c=L(c,[70,36,24],l*.25+d*.14),n.h=u*.6+a*.4,n.c=L(c,[255,230,200],(u-.5)*.25),n.r=.86+u*.1}),top:B(`sand`).b}}}function dt(e){let t=`facade${e}`;if(I.has(t))return I.get(t);let n=262144,r=new Uint8Array(n*4),i=new Uint8Array(n*4),a=it(`facade${e}`),o=[],s=[],c=[[255,190,120],[240,214,176],[170,205,240],[230,150,200],[140,230,210]];for(let e=0;e<36;e++)o.push(a()<.34?a()*.55+.25:0),s.push(a()<.85?c[a()<.6?0:a()<.6?1:2]:c[3+Math.floor(a()*2)]);let l=[[46,44,58],[60,54,50],[34,40,52],[70,66,72]][e%4],u=[.18,.12,.26,.1][e%4];for(let t=0;t<512;t++)for(let n=0;n<512;n++){let a=n/512,c=t/512,d=Math.floor(a*6),f=Math.floor(c*6),p=a*6-d,m=c*6-f,h=p>u&&p<1-u&&m>.22&&m<.85,g=j(a,c,8,3,e),_=(t*512+n)*4,v=[l[0]+g*20,l[1]+g*20,l[2]+g*20];!h&&m<.12&&(v=[v[0]*.7,v[1]*.7,v[2]*.7]),e===1&&!h&&Math.abs(p-.5)>.47&&(v=[v[0]*1.3,v[1]*1.25,v[2]*1.2]);let y=[0,0,0],b=.75;if(h){let t=o[f*6+d],n=m*18%1<.25&&t>0&&(d+f)%3==0;if(v=[20,24,32],b=.08,t>0){let r=s[f*6+d],i=(m-.22)/.63,a=(p-u)/(1-2*u),o=(.55+.45*i)*(.75+.25*Math.sin(a*Math.PI)),c=i<.35&&A(d*7+a*6,f*5,64,e+3)>.55?.35:1,l=t*o*c*(n?.4:1);y=[r[0]*l,r[1]*l,r[2]*l],v=[r[0]*.3,r[1]*.3,r[2]*.3]}}r[_]=v[0],r[_+1]=v[1],r[_+2]=v[2],r[_+3]=b*255,i[_]=y[0],i[_+1]=y[1],i[_+2]=y[2],i[_+3]=255}let d={map:R(r,512,!0),emissive:R(i,512,!0)};return I.set(t,d),d}var en=new Map;function V(e,t,n,r,i=!0){if(en.has(e))return en.get(e);let a=document.createElement(`canvas`);a.width=t,a.height=n,r(a.getContext(`2d`),t,n);let o=new f(a);return o.colorSpace=i?c:``,o.anisotropy=4,o.userData.shared=!0,en.set(e,o),o}var tn=[`VOLTA`,`NOODL`,`OPEN`,`HOTEL`,`ZEN`,`BAR`,`24H`,`KIRO`,`LUX`,`SYNTH`,`RAMEN`,`DOJO`,`ARC`,`PAWN`,`TECH`,`OK`];function nn(){return V(`neonAtlas`,1024,1024,(e,t)=>{e.fillStyle=`#000`,e.fillRect(0,0,t,t);let n=t/4;tn.forEach((t,r)=>{let i=r%4*n,a=Math.floor(r/4)*n;e.save(),e.translate(i+n/2,a+n/2),e.strokeStyle=`#fff`,e.fillStyle=`#fff`,e.lineWidth=7,e.lineJoin=`round`,e.strokeRect(-n*.44,-n*.3,n*.88,n*.6),e.font=`bold ${Math.floor(n*(t.length>4?.2:.3))}px sans-serif`,e.textAlign=`center`,e.textBaseline=`middle`,e.lineWidth=5,e.strokeText(t,0,0),e.globalAlpha=.35,e.fillText(t,0,0),e.globalAlpha=1,e.restore()})})}function rn(){return V(`worldHazard`,128,128,(e,t)=>{e.fillStyle=`#d8a414`,e.fillRect(0,0,t,t),e.fillStyle=`#16161a`;for(let n=-t;n<t*2;n+=t/2)e.beginPath(),e.moveTo(n,0),e.lineTo(n+t/4,0),e.lineTo(n+t/4-t,t),e.lineTo(n-t,t),e.closePath(),e.fill()})}function an(){return V(`softSprite`,128,128,(e,t)=>{let n=e.createRadialGradient(t/2,t/2,0,t/2,t/2,t/2);n.addColorStop(0,`rgba(255,255,255,1)`),n.addColorStop(.4,`rgba(255,255,255,0.45)`),n.addColorStop(1,`rgba(255,255,255,0)`),e.fillStyle=n,e.fillRect(0,0,t,t)})}var H={value:0},on=`
float wHash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float wNoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(wHash(i), wHash(i+vec2(1,0)), f.x), mix(wHash(i+vec2(0,1)), wHash(i+vec2(1,1)), f.x), f.y); }
float wFbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<4;i++){ v+=a*wNoise(p); p*=2.03; a*=0.5; } return v; }
`,sn={sand:0,snow:1,asphalt:2,metal:3,grass:4};function cn(e,t,n={}){return ei(e,t,n)||ln(e,t,n)}function ln(e,n){let r=B(e),i=sn[e]??0,o=new a({map:r.a.map,normalMap:r.a.normal,roughness:1,metalness:e===`metal`?.75:0,normalScale:new t(1,1).multiplyScalar(e===`snow`?.6:1)}),s=new Float32Array(5);n.forEach((e,t)=>{t<5&&(s[t]=e)});let c={mapB:{value:r.b.map},normalB:{value:r.b.normal},uCp:{value:s},uTime:H};return o.onBeforeCompile=e=>{Object.assign(e.uniforms,c),e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
attribute vec3 aLane;
varying vec3 vLane;
varying vec2 vWxz;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
vLane = aLane;
vWxz = (modelMatrix * vec4(position,1.0)).xz;`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>
uniform sampler2D mapB; uniform sampler2D normalB; uniform float uCp[5]; uniform float uTime;
varying vec3 vLane; varying vec2 vWxz;
${on}
float laneMask(){
  float al = abs(vLane.y), hw = vLane.z;
  float n = wFbm(vWxz*0.12) - 0.5;
  #if ${i} == 0
    return smoothstep(hw*0.42 - 1.5, hw*0.42 + 2.5, al + n*5.0);
  #elif ${i} == 1
    return smoothstep(hw*0.36 - 1.0, hw*0.36 + 3.0, al + n*4.0);
  #elif ${i} == 2
    return step(hw - 2.4, al);
  #elif ${i} == 3
    return step(hw - 1.7, al);
  #else
    return smoothstep(hw*0.3 - 1.0, hw*0.3 + 2.0, al + n*6.0);
  #endif
}`).replace(`#include <map_fragment>`,`
  float lm = laneMask();
  vec4 cA = texture2D(map, vMapUv);
  vec4 cB = texture2D(mapB, vMapUv * 0.9 + 0.37);
  vec4 fc = mix(cA, cB, lm);
  float al = abs(vLane.y), hw = vLane.z, dd = vLane.x;
  float rOverride = -1.0;
  // macro tone variation
  fc.rgb *= 0.86 + 0.28 * wFbm(vWxz * 0.035 + 3.1);
  #if ${i} == 2
    // curb line + road markings
    float curb = 1.0 - smoothstep(0.0, 0.18, abs(al - (hw - 2.4)));
    fc.rgb = mix(fc.rgb, vec3(0.32,0.32,0.34), curb * 0.85);
    float paint = 0.0; vec3 pc = vec3(0.85);
    if (al < hw - 2.4) {
      float c1 = 1.0 - smoothstep(0.06, 0.1, abs(abs(vLane.y) - 0.18));
      paint = max(paint, c1);
      float dash = step(0.5, fract(dd / 6.0));
      float l2 = (1.0 - smoothstep(0.06, 0.1, abs(al - (hw - 2.4) * 0.5))) * dash;
      float edge = 1.0 - smoothstep(0.07, 0.11, abs(al - (hw - 3.0)));
      paint = max(paint, max(l2, edge));
      if (c1 > 0.0) pc = vec3(0.95, 0.68, 0.12);
      for (int i = 0; i < 5; i++) {
        float z = dd - (uCp[i] - 9.0);
        if (z > 0.0 && z < 3.2) { float zb = step(0.5, fract(vLane.y / 1.1)); paint = max(paint, zb * (1.0 - step(hw - 3.2, al))); pc = vec3(0.85); }
      }
      float wear = smoothstep(0.35, 0.7, wFbm(vWxz * 1.7));
      paint *= wear;
    }
    fc.rgb = mix(fc.rgb, pc, paint * 0.8);
    if (paint > 0.2) rOverride = mix(cA.a, 0.5, paint);
  #elif ${i} == 3
    // hazard stripe band at the grating edge + yellow walkway lines
    float band = step(hw - 2.3, al) * (1.0 - step(hw - 1.7, al));
    float stripe = step(0.5, fract((dd + al * sign(vLane.y)) / 1.2));
    vec3 hz = mix(vec3(0.02), vec3(0.85, 0.6, 0.06), stripe);
    float wear = smoothstep(0.25, 0.6, wFbm(vWxz * 1.3));
    fc.rgb = mix(fc.rgb, hz, band * wear);
    float walk = (1.0 - smoothstep(0.08, 0.12, abs(al - (hw - 3.2)))) * step(0.35, fract(dd / 3.0)) * wear;
    fc.rgb = mix(fc.rgb, vec3(0.8, 0.55, 0.05), walk * 0.8);
    if (band * wear + walk > 0.3) rOverride = 0.6;
  #endif
  // contact darkening near the walls
  fc.rgb *= mix(1.0, 0.55, smoothstep(hw - 1.6, hw + 0.2, al));
  diffuseColor *= vec4(fc.rgb, 1.0);
  float floorRough = rOverride >= 0.0 ? rOverride : fc.a;
`).replace(`#include <roughnessmap_fragment>`,`float roughnessFactor = roughness * max(0.03, floorRough);`).replace(`#include <normal_fragment_maps>`,`
  vec3 mapN = mix(texture2D(normalMap, vNormalMapUv).xyz, texture2D(normalB, vNormalMapUv * 0.9 + 0.37).xyz, lm) * 2.0 - 1.0;
  mapN.xy *= normalScale * (1.0 - smoothstep(0.2, 0.05, floorRough) * 0.85);
  normal = normalize(tbn * mapN);
`)},o.customProgramCacheKey=()=>`wfloor${i}`,o}var un={canyon:{tint:0xffeee0,topTint:0xfff0e0,heightBlend:.7},ice:{tint:0xdfe6ee,topTint:0xf6f9ff,sideRough:.8,snowLine:9},concrete:{tint:0xdcdde0,topTint:0xd8e8c8,heightBlend:.8,streaks:1.5},industrial:{tint:0xd8d0c8,topTint:0xffffff,metal:.65,streaks:.8}};function dn(e,t={}){let n=W.terrain[e];if(n){let{sideScale:r=1/24,topScale:i=.1,topMin:a=.55,topMax:o=.8,metalness:s,envBoost:c=1,sideOnly:l=!1}=t,u=un[e]||{},d=Math.max(1,1/r/14),f=Math.max(1,1/i/9),p=ur({side:n[0],top:l?null:n[1],sideSize:(U[n[0]]??4)*d,topSize:(U[n[1]]??3)*f,topMin:a,topMax:o,tint:u.tint,topTint:u.topTint,metalness:s??u.metal,envBoost:c,heightBlend:u.heightBlend??.5,sideRough:u.sideRough??1,snowLine:u.snowLine,macro:.35+(d-1)*.1,streaks:u.streaks??0});if(p)return p}return er(e,t)}function er(e,{sideScale:n=1/24,topScale:r=.1,topMin:i=.55,topMax:o=.8,flat:s=!1,metalness:c=0,envBoost:l=1,color:u=0xffffff,sideOnly:d=!1}={}){let f=ut(e),p=new a({color:u,roughness:1,metalness:c,flatShading:s,vertexColors:!0});p.envMapIntensity=l;let m={tpSide:{value:f.side.map},tpTop:{value:f.top.map},tpSideScale:{value:n},tpTopScale:{value:r},tpTopRange:{value:new t(i,o)}};return p.onBeforeCompile=e=>{Object.assign(e.uniforms,m),e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
varying vec3 vTpPos;
varying vec3 vTpN;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
vTpPos = (modelMatrix * vec4(transformed,1.0)).xyz;
vTpN = normalize(mat3(modelMatrix) * objectNormal);`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>
uniform sampler2D tpSide; uniform sampler2D tpTop; uniform float tpSideScale; uniform float tpTopScale; uniform vec2 tpTopRange;
varying vec3 vTpPos; varying vec3 vTpN;
${on}`).replace(`#include <map_fragment>`,`
  vec3 tn = normalize(vTpN);
  vec3 bw = pow(abs(tn), vec3(4.0));
  vec4 sx = texture2D(tpSide, vTpPos.zy * tpSideScale);
  vec4 sz = texture2D(tpSide, vTpPos.xy * tpSideScale);
  vec4 side = (sx * bw.x + sz * bw.z) / max(bw.x + bw.z, 1e-4);
  ${d?`vec4 tc = side;`:`
  vec4 top = texture2D(tpTop, vTpPos.xz * tpTopScale);
  float tb = smoothstep(tpTopRange.x, tpTopRange.y, tn.y + (wNoise(vTpPos.xz * 0.15) - 0.5) * 0.35);
  vec4 tc = mix(side, top, tb);`}
  tc.rgb *= 0.78 + 0.44 * wFbm(vTpPos.xz * 0.018 + vTpPos.y * 0.01);
  diffuseColor *= vec4(tc.rgb, 1.0);
  float tpRough = tc.a;
`).replace(`#include <roughnessmap_fragment>`,`float roughnessFactor = roughness * max(0.04, tpRough);`)},p.customProgramCacheKey=()=>`wterrain${e}${d?`s`:``}`,p}function tr(e,{amp:t=.25,freq:n=1.6}={}){e.userData.sway=!0;let r=e.onBeforeCompile;e.onBeforeCompile=(i,a)=>{r?.call(e,i,a),i.uniforms.uTime=H,i.vertexShader=i.vertexShader.replace(`#include <common>`,`#include <common>
attribute float aSway;
uniform float uTime;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
  { vec3 swp = position; float ph = uTime * ${n.toFixed(3)} + swp.x * 0.23 + swp.z * 0.19;
    float s = aSway * aSway * ${t.toFixed(3)};
    transformed.x += (sin(ph) + 0.4 * sin(ph * 2.7 + 1.3)) * s;
    transformed.z += (cos(ph * 0.83) + 0.3 * sin(ph * 3.1)) * s * 0.8; }`)};let i=e.customProgramCacheKey?.bind(e);return e.customProgramCacheKey=()=>`${i?i():``}sway${t}${n}`,e}function nr(){return new x({uniforms:{uTime:H},vertexShader:`varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,fragmentShader:`uniform float uTime; varying vec2 vUv; varying vec3 vW; ${on}
      void main(){
        vec2 p = vW.xz * 0.35;
        float n = wFbm(p + vec2(uTime*0.15, uTime*0.05));
        float m = wFbm(p * 2.3 - vec2(uTime*0.22, -uTime*0.1) + n);
        float crust = smoothstep(0.42, 0.62, m);
        float pulse = 0.85 + 0.15*sin(uTime*1.7 + vW.x*0.3 + vW.z*0.2);
        vec3 hot = mix(vec3(4.5, 1.3, 0.18), vec3(6.0, 3.2, 0.7), n) * pulse;
        vec3 col = mix(hot, vec3(0.05, 0.025, 0.02), crust * 0.92);
        gl_FragColor = vec4(col, 1.0);
      }`,toneMapped:!1})}function rr(){return new x({uniforms:{uTime:H,fogColor:{value:new C},fogNear:{value:1},fogFar:{value:1e3}},vertexShader:`varying vec2 vUv; varying float vFog; void main(){ vUv = uv; vec4 mv = modelViewMatrix*vec4(position,1.0); vFog = -mv.z; gl_Position = projectionMatrix*mv; }`,fragmentShader:`uniform float uTime; uniform vec3 fogColor; uniform float fogNear; uniform float fogFar; varying vec2 vUv; varying float vFog; ${on}
      void main(){
        float s = wFbm(vec2(vUv.x * 3.0, vUv.y * 0.25 + uTime * 1.6));
        float s2 = wNoise(vec2(vUv.x * 12.0, vUv.y * 0.6 + uTime * 2.4));
        vec3 col = mix(vec3(0.18, 0.32, 0.36), vec3(0.85, 0.95, 1.0), smoothstep(0.35, 0.75, s * 0.7 + s2 * 0.4));
        col = mix(col, fogColor, smoothstep(fogNear, fogFar, vFog));
        gl_FragColor = vec4(col, 0.92);
      }`,transparent:!0,fog:!0})}function ir(e,t=2.5,{transparent:n=!1,opacity:r=1,side:i=0}={}){let a=new _({color:new C(e).multiplyScalar(t),toneMapped:!1,transparent:n,opacity:r,side:i,depthWrite:!n});return a.userData.noShadow=!0,a.userData.baseColor=a.color.clone(),n||(a.userData.tintKey=`glow`,a.userData.tint=a.color.clone()),a}function ar(){let e=new _({color:0xffffff,vertexColors:!0,toneMapped:!1});return e.userData.noShadow=!0,e.name=`glowAll`,e}var U={cliff_side:7,sandy_gravel_02:2.2,rocky_trail_02:2.6,snow_02:3,snow_03:2.6,rock_boulder_dry:3.2,rock_face:3.2,asphalt_02:3.6,concrete_pavement:3,metal_plate:1.6,metal_grate_rusty:1.8,corrugated_iron_02:2.4,rust_coarse_01:2,concrete_wall_008:3.6,forest_ground_04:2.6,leafy_grass:2.2,mossy_rock:3},W={floor:{sand:[`rocky_trail_02`,`sandy_gravel_02`],snow:[`snow_02`,`snow_02`],asphalt:[`asphalt_02`,`concrete_pavement`],metal:[`concrete_pavement`,`metal_plate`],grass:[`forest_ground_04`,`leafy_grass`]},terrain:{canyon:[`cliff_side`,`sandy_gravel_02`],ice:[`rock_boulder_dry`,`snow_02`],concrete:[`concrete_wall_008`,`leafy_grass`],industrial:[`corrugated_iron_02`,`metal_grate_rusty`]},rock:{canyon:[`rock_face`,`sandy_gravel_02`],ice:[`rock_boulder_dry`,`snow_02`],concrete:[`mossy_rock`,`leafy_grass`],industrial:[`rock_face`,null],city:[`rock_boulder_dry`,null]},props:[`concrete_wall_008`,`rust_coarse_01`]};function or(e,t){let n=new Set;for(let e of W.floor[t]||[])n.add(e);for(let t of W.terrain[e.id]||[])n.add(t);for(let t of W.terrain[e.rockTex]||[])n.add(t);for(let t of W.rock[e.id]||[])t&&n.add(t);for(let e of W.props)n.add(e);return[...n]}var G={sets:{},q:{},wet:0};function sr(e,t={},{wet:n=0}={}){G={sets:e||{},q:t||{},wet:n}}function K(e){return e&&G.sets[e]||null}function cr(){let e=G.q.name;return e===`low`?0:e===`medium`?1:2}var lr=`
float pHash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float pNoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(pHash(i), pHash(i+vec2(1,0)), f.x), mix(pHash(i+vec2(0,1)), pHash(i+vec2(1,1)), f.x), f.y); }
float pFbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<4;i++){ v+=a*pNoise(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return v; }
float pLum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
// stochastic no-tile sampling (two offset lookups blended by a low-frequency noise)
struct NT { vec2 oa; vec2 ob; float f; vec2 dx; vec2 dy; };
NT ntSetup(vec2 uv){
  NT n;
  float l = pNoise(uv * 0.31) * 7.0;
  float ia = floor(l);
  n.f = fract(l);
  n.oa = sin(vec2(3.0, 7.0) * ia);
  n.ob = sin(vec2(3.0, 7.0) * (ia + 1.0));
  n.dx = dFdx(uv); n.dy = dFdy(uv);
  return n;
}
float ntW(NT n, vec3 a, vec3 b){ return smoothstep(0.2, 0.8, n.f - 0.1 * (a.x + a.y + a.z - b.x - b.y - b.z)); }
`;function ur(e={}){let n=K(e.side);if(!n)return null;let r=K(e.top),i=cr(),o=new a({color:e.color??0xffffff,roughness:1,metalness:e.metalness??0,vertexColors:e.vertexColors!==!1,flatShading:!1});o.envMapIntensity=e.envBoost??1;let s=e.sideSize??U[e.side]??4,c=e.topSize??U[e.top]??3,l={tSideC:{value:n.map},tSideN:{value:n.normalMap},tSideA:{value:n.arm},tTopC:{value:r?.map||n.map},tTopN:{value:r?.normalMap||n.normalMap},tTopA:{value:r?.arm||n.arm},uSideS:{value:1/s},uTopS:{value:1/c},uTopR:{value:new t(e.topMin??.55,e.topMax??.8)},uSideTint:{value:new C(e.tint??0xffffff)},uTopTint:{value:new C(e.topTint??0xffffff)},uMacro:{value:e.macro??.35},uHeightBlend:{value:e.heightBlend??.5},uWet:{value:e.wet??G.wet??0},uRough:{value:new t(e.sideRough??1,e.topRough??1)},uNrm:{value:e.normalScale??1},uSnowLine:{value:e.snowLine??1e4},uFarScale:{value:e.farScale??.23},uSnowFix:{value:/^snow/.test(e.top||``)&&!e.sideOnly?1:0},uMetalOverride:{value:e.metalness??-1},uTime:H,uStreaks:{value:e.streaks??0}},u=!!r&&!e.sideOnly,d=!!e.flat,f=i;return o.userData.pbr=!0,o.onBeforeCompile=e=>{Object.assign(e.uniforms,l),e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
varying vec3 vTpPos;
varying vec3 vTpN;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
#ifdef USE_INSTANCING
  vTpPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
  vTpN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
#else
  vTpPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vTpN = normalize(mat3(modelMatrix) * objectNormal);
#endif`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>
uniform sampler2D tSideC, tSideN, tSideA, tTopC, tTopN, tTopA;
uniform float uSnowFix, uSideS, uTopS, uMacro, uHeightBlend, uWet, uNrm, uSnowLine, uFarScale, uMetalOverride, uStreaks;
uniform vec2 uTopR, uRough; uniform vec3 uSideTint, uTopTint;
varying vec3 vTpPos; varying vec3 vTpN;
${lr}
#define PBR_LVL ${f}
#define HAS_TOP ${+!!u}
vec3 tpWN; vec3 tpArm; vec3 tpNW;
// one set, side projections only (x & z) or top projection (y): albedo, world normal, arm
void tpSample(sampler2D C, sampler2D N, sampler2D A, float s, vec3 w, vec3 wn, out vec3 col, out vec3 nw, out vec3 arm){
  col = vec3(0.0); arm = vec3(0.0);
  vec3 nx = vec3(0.0), ny = vec3(0.0), nz = vec3(0.0);
  vec3 sg = sign(wn + 1e-5);
  if (w.x > 0.004) {
    vec2 uv = vTpPos.zy * s; uv.x *= -sg.x;
    col += texture(C, uv).rgb * w.x;
    #if PBR_LVL > 0
      arm += texture(A, uv).rgb * w.x;
      vec3 t = texture(N, uv).xyz * 2.0 - 1.0; t.x *= -sg.x; t.xy *= uNrm;
      nx = vec3(t.xy + wn.zy, abs(t.z) * wn.x);
    #endif
  }
  if (w.y > 0.004) {
    vec2 uv = vTpPos.xz * s; uv.x *= -sg.y;
    col += texture(C, uv).rgb * w.y;
    #if PBR_LVL > 0
      arm += texture(A, uv).rgb * w.y;
      vec3 t = texture(N, uv).xyz * 2.0 - 1.0; t.x *= -sg.y; t.xy *= uNrm;
      ny = vec3(t.xy + wn.xz, abs(t.z) * wn.y);
    #endif
  }
  if (w.z > 0.004) {
    vec2 uv = vTpPos.xy * s; uv.x *= sg.z;
    col += texture(C, uv).rgb * w.z;
    #if PBR_LVL > 0
      arm += texture(A, uv).rgb * w.z;
      vec3 t = texture(N, uv).xyz * 2.0 - 1.0; t.x *= sg.z; t.xy *= uNrm;
      nz = vec3(t.xy + wn.xy, abs(t.z) * wn.z);
    #endif
  }
  #if PBR_LVL > 0
    nw = normalize(nx.zyx * w.x + ny.xzy * w.y + nz.xyz * w.z);
  #else
    nw = wn; arm = vec3(1.0, 0.85, 0.0);
  #endif
}
`).replace(`#include <map_fragment>`,`
  vec3 wn = normalize(vTpN);
  ${d?`wn = normalize(cross(dFdx(vTpPos), dFdy(vTpPos))); if (dot(wn, vTpN) < 0.0) wn = -wn;`:``}
  tpWN = wn;
  float dist = length(vTpPos - cameraPosition);
  vec3 bw = pow(abs(wn), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);
  // top coverage from slope (+ noise, + altitude for snow lines)
  float tb = 0.0;
  #if HAS_TOP
    float tn = pFbm(vTpPos.xz * 0.11 + vTpPos.y * 0.07) - 0.5;
    tb = smoothstep(uTopR.x, uTopR.y, wn.y + tn * 0.45 + smoothstep(uSnowLine, uSnowLine + 14.0, vTpPos.y) * 0.35);
  #endif
  vec3 sCol, sN, sArm, tCol = vec3(0.0), tN = wn, tArm = vec3(1.0, 0.9, 0.0);
  vec3 sideW = vec3(bw.x, 0.0, bw.z); float sws = sideW.x + sideW.z;
  // nearly flat faces still use the side texture through a y projection
  sideW = sws > 0.08 ? sideW / sws : vec3(0.0, 1.0, 0.0);
  sCol = vec3(0.0); sN = wn; sArm = vec3(1.0, 0.85, 0.0);
  if (tb < 0.995) {
    tpSample(tSideC, tSideN, tSideA, uSideS, sideW, wn, sCol, sN, sArm);
    #if PBR_LVL > 1
      // large-scale second sample kills visible tiling at distance
      vec3 fCol, fN, fArm;
      float fk = smoothstep(18.0, 70.0, dist) * 0.55;
      if (fk > 0.01) { tpSample(tSideC, tSideN, tSideA, uSideS * uFarScale, sideW, wn, fCol, fN, fArm); sCol = mix(sCol, fCol, fk); sArm = mix(sArm, fArm, fk); }
    #endif
    sCol *= uSideTint;
  }
  #if HAS_TOP
  if (tb > 0.005) {
    tpSample(tTopC, tTopN, tTopA, uTopS, vec3(0.0, 1.0, 0.0), wn, tCol, tN, tArm);
    // snow scan: its dark twig marks read as ink scribbles at game scale -> fill them with snow
    if (uSnowFix > 0.0) {
      float mS = smoothstep(0.3, 0.18, pLum(tCol)) * uSnowFix;
      tCol = mix(tCol, vec3(0.5, 0.515, 0.55), mS); tN = normalize(mix(tN, wn, mS)); tArm.r = mix(tArm.r, 1.0, mS);
      tCol *= 1.0 + 0.55 * uSnowFix;   // fresh-snow albedo, matching the lane floor's snow
    }
    tCol *= uTopTint;
    // height blend: top material settles into cracks (low AO) of the side material
    float hs = sArm.r + (1.0 - tb), ht = tArm.r * 0.6 + tb;
    float m = max(hs, ht) - 0.18;
    float b1 = max(hs - m, 0.0), b2 = max(ht - m, 0.0);
    tb = mix(tb, b2 / max(b1 + b2, 1e-4), uHeightBlend * step(0.005, tb) * step(tb, 0.995));
  }
  #endif
  // weathering on man-made walls: vertical run-off streaks + damp band at the foot
  if (uStreaks > 0.0) {
    float sv = 1.0 - abs(wn.y);
    float st = smoothstep(0.52, 0.85, pFbm(vec2((vTpPos.x + vTpPos.z) * 0.85, vTpPos.y * 0.05)));
    float foot = 1.0 - smoothstep(0.2, 1.6 + pNoise(vTpPos.xz * 0.7) * 0.8, vTpPos.y);
    sCol *= 1.0 - uStreaks * sv * (st * 0.4 + foot * 0.3);
  }
  vec3 tcol = mix(sCol, tCol, tb);
  tpArm = mix(sArm, tArm, tb);
  tpNW = normalize(mix(sN, tN, tb));
  // macro variation (breaks repetition, adds large-scale colour shifts)
  float mv = pFbm(vTpPos.xz * 0.012 + vTpPos.y * 0.004);
  tcol *= mix(1.0, 0.7 + 0.6 * mv, uMacro);
  tcol = mix(tcol, tcol * vec3(1.06, 0.98, 0.92), uMacro * smoothstep(0.55, 0.75, pFbm(vTpPos.xz * 0.004 + 7.0)));
  // wetness darkens porous albedo
  float wetK = uWet * (0.6 + 0.4 * smoothstep(0.3, 0.8, wn.y));
  tcol *= mix(1.0, 0.55, wetK * (1.0 - tpArm.b));
  diffuseColor.rgb *= tcol;
`).replace(`#include <roughnessmap_fragment>`,`
  float roughnessFactor = roughness * clamp(tpArm.g * mix(uRough.x, uRough.y, tb), 0.04, 1.0);
  roughnessFactor = mix(roughnessFactor, 0.12, wetK * 0.85);
`).replace(`#include <metalnessmap_fragment>`,`
  float metalnessFactor = uMetalOverride >= 0.0 ? uMetalOverride * mix(0.4, 1.0, tpArm.b) : tpArm.b;
`).replace(`#include <normal_fragment_maps>`,`
  #if PBR_LVL > 0
    normal = normalize(mat3(viewMatrix) * tpNW);
    #ifdef DOUBLE_SIDED
      normal *= faceDirection;
    #endif
  #endif
`).replace(`#include <aomap_fragment>`,`
  #if PBR_LVL > 0
  { float tAO = mix(1.0, tpArm.r, 0.85);
    reflectedLight.indirectDiffuse *= tAO;
    reflectedLight.indirectSpecular *= tAO; }
  #endif
`)},o.customProgramCacheKey=()=>`pbrT${f}${u?`t`:``}${d?`f`:``}`,o.userData.uniforms=l,o}var dr={sand:0,snow:1,asphalt:2,metal:3,grass:4};function ei(e,t,{wet:n=0,skyVis:r=!0,bounce:i=null}={}){let o=W.floor[e]||W.floor.sand,s=K(o[0]),c=K(o[1])||s;if(!s)return null;let l=dr[e]??0,d=cr(),f=new a({roughness:1,metalness:0,normalMap:s.normalMap}),p=new Float32Array(5);t.forEach((e,t)=>{t<5&&(p[t]=e)});let m=[[1.06,.95,.84],[.86,.88,.92],[1,1,1],[1,1,1],[1,1,1]][l],h={tAC:{value:s.map},tAN:{value:s.normalMap},tAA:{value:s.arm},tBC:{value:c.map},tBN:{value:c.normalMap},tBA:{value:c.arm},uAS:{value:1/(U[o[0]]??3)},uBS:{value:1/(U[o[1]]??3)},uTintA:{value:new C().setRGB(m[0],m[1],m[2],u)},uBounce:{value:i?i.clone():new C(0,0,0)},uBounceOn:{value:+!!i},uCp:{value:p},uTime:H,uWet:{value:n},uSkyVis:{value:+!!r}};return f.onBeforeCompile=e=>{Object.assign(e.uniforms,h),e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
attribute vec3 aLane;
attribute float aSky;
varying vec3 vLane;
varying vec2 vWxz;
varying float vSky;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
vLane = aLane;
vSky = aSky;
vWxz = (modelMatrix * vec4(position,1.0)).xz;`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>
uniform sampler2D tAC, tAN, tAA, tBC, tBN, tBA;
uniform float uAS, uBS, uCp[5], uTime, uWet, uSkyVis, uBounceOn; uniform vec3 uTintA, uBounce;
varying vec3 vLane; varying vec2 vWxz; varying float vSky;
${lr}
#define PBR_LVL ${d}
float laneMask(){
  float al = abs(vLane.y), hw = vLane.z;
  float n = pFbm(vWxz*0.12) - 0.5;
  #if ${l} == 0
    return smoothstep(hw*0.42 - 1.5, hw*0.42 + 2.5, al + n*5.0);
  #elif ${l} == 1
    return smoothstep(hw*0.36 - 1.0, hw*0.36 + 3.0, al + n*4.0);
  #elif ${l} == 2
    return step(hw - 2.4, al);
  #elif ${l} == 3
    return step(hw - 1.7, al);
  #else
    return smoothstep(hw*0.3 - 1.0, hw*0.3 + 2.0, al + n*6.0);
  #endif
}
vec3 flCol; vec3 flN; vec3 flArm;
void layer(sampler2D C, sampler2D N, sampler2D A, vec2 uv, out vec3 col, out vec3 nrm, out vec3 arm){
  NT n = ntSetup(uv);
  vec3 ca = textureGrad(C, uv + n.oa, n.dx, n.dy).rgb, cb = textureGrad(C, uv + n.ob, n.dx, n.dy).rgb;
  float w = ntW(n, ca, cb);
  col = mix(ca, cb, w);
  #if PBR_LVL > 0
    nrm = mix(textureGrad(N, uv + n.oa, n.dx, n.dy).xyz, textureGrad(N, uv + n.ob, n.dx, n.dy).xyz, w) * 2.0 - 1.0;
    arm = mix(textureGrad(A, uv + n.oa, n.dx, n.dy).rgb, textureGrad(A, uv + n.ob, n.dx, n.dy).rgb, w);
  #else
    nrm = vec3(0.0, 0.0, 1.0); arm = vec3(1.0, 0.8, 0.0);
  #endif
}
`).replace(`#include <map_fragment>`,`
  float lm = laneMask();
  vec3 cA = vec3(0.0), nA = vec3(0.0, 0.0, 1.0), aA = vec3(1.0, 0.8, 0.0);
  vec3 cB = vec3(0.0), nB = vec3(0.0, 0.0, 1.0), aB = vec3(1.0, 0.8, 0.0);
  if (lm < 0.995) layer(tAC, tAN, tAA, vWxz * uAS, cA, nA, aA);
  if (lm > 0.005) layer(tBC, tBN, tBA, vWxz * uBS * 0.83 + 0.37, cB, nB, aB);
  cA *= uTintA;
  #if ${l} == 1
    // snow: the scan's dark twig marks read as ink scribbles at game scale -> fill them with snow,
    // and lift the albedo to fresh-snow levels (~0.75 linear) with a faint blue cast in the hollows
    { float mA = smoothstep(0.31, 0.2, pLum(cA)), mB = smoothstep(0.34, 0.22, pLum(cB));
      cA = mix(cA, vec3(0.325, 0.335, 0.36), mA) * 1.6;
      cB = mix(cB, vec3(0.37, 0.38, 0.40), mB) * 1.75;
      nA = mix(nA, vec3(0.0, 0.0, 1.0), mA); aA.r = mix(aA.r, 1.0, mA);
      nB = mix(nB, vec3(0.0, 0.0, 1.0), mB); aB.r = mix(aB.r, 1.0, mB);
      cA = mix(cA * vec3(0.93, 0.96, 1.04), cA, smoothstep(0.2, 0.8, aA.r));
      cB = mix(cB * vec3(0.93, 0.96, 1.04), cB, smoothstep(0.2, 0.8, aB.r)); }
  #endif
  // height-aware blend between path and edge layers
  float hb = lm;
  if (lm > 0.005 && lm < 0.995) {
    float ha = aA.r + (1.0 - lm), hbb = aB.r + lm;
    float m = max(ha, hbb) - 0.2;
    float b1 = max(ha - m, 0.0), b2 = max(hbb - m, 0.0);
    hb = b2 / max(b1 + b2, 1e-4);
  }
  vec3 fc = mix(cA, cB, hb);
  flN = normalize(mix(nA, nB, hb));
  flArm = mix(aA, aB, hb);
  float al = abs(vLane.y), hw = vLane.z, dd = vLane.x;
  float rOverride = -1.0;
  // macro tone variation
  fc *= 0.84 + 0.32 * pFbm(vWxz * 0.03 + 3.1);
  #if ${l} == 0
    // tyre / foot wear: slightly darker, smoother compacted band in the middle
    fc *= mix(1.0, 0.9, (1.0 - smoothstep(0.0, hw * 0.35, al)) * smoothstep(0.4, 0.7, pFbm(vWxz * 0.25)));
  #endif
  #if ${l} == 2
    // curb line + road markings (worn paint)
    float curb = 1.0 - smoothstep(0.0, 0.18, abs(al - (hw - 2.4)));
    fc = mix(fc, vec3(0.3, 0.3, 0.31), curb * 0.85);
    float paint = 0.0; vec3 pc = vec3(0.8);
    if (al < hw - 2.4) {
      float c1 = 1.0 - smoothstep(0.06, 0.1, abs(abs(vLane.y) - 0.18));
      paint = max(paint, c1);
      float dash = step(0.5, fract(dd / 6.0));
      float l2 = (1.0 - smoothstep(0.06, 0.1, abs(al - (hw - 2.4) * 0.5))) * dash;
      float edge = 1.0 - smoothstep(0.07, 0.11, abs(al - (hw - 3.0)));
      paint = max(paint, max(l2, edge));
      if (c1 > 0.0) pc = vec3(0.85, 0.55, 0.08);
      for (int i = 0; i < 5; i++) {
        float z = dd - (uCp[i] - 9.0);
        if (z > 0.0 && z < 3.2) { float zb = step(0.5, fract(vLane.y / 1.1)); paint = max(paint, zb * (1.0 - step(hw - 3.2, al))); pc = vec3(0.8); }
      }
      paint *= smoothstep(0.32, 0.72, pFbm(vWxz * 1.7)) * smoothstep(0.15, 0.45, flArm.r);
    }
    fc = mix(fc, pc, paint * 0.85);
    if (paint > 0.2) { rOverride = mix(flArm.g, 0.45, paint); flN = normalize(mix(flN, vec3(0.0, 0.0, 1.0), paint * 0.7)); }
  #elif ${l} == 3
    float band = step(hw - 2.3, al) * (1.0 - step(hw - 1.7, al));
    float stripe = step(0.5, fract((dd + al * sign(vLane.y)) / 1.2));
    vec3 hz = mix(vec3(0.02), vec3(0.75, 0.5, 0.04), stripe);
    float wear = smoothstep(0.25, 0.6, pFbm(vWxz * 1.3));
    fc = mix(fc, hz, band * wear);
    float walk = (1.0 - smoothstep(0.08, 0.12, abs(al - (hw - 3.2)))) * step(0.35, fract(dd / 3.0)) * wear;
    fc = mix(fc, vec3(0.7, 0.45, 0.04), walk * 0.8);
    if (band * wear + walk > 0.3) rOverride = 0.55;
  #endif
  // wetness + puddles (rain maps)
  float wet = uWet;
  float puddle = 0.0;
  if (wet > 0.0) {
    float pn = pFbm(vWxz * 0.09 + 11.0) + (flArm.r - 0.7) * 0.25;
    puddle = smoothstep(0.56, 0.6, pn) * wet * (1.0 - step(hw - 0.5, al));
    fc *= mix(1.0, 0.62, wet);
    fc = mix(fc, fc * 0.45, puddle);
  }
  // contact darkening at the wall foot
  fc *= mix(1.0, 0.6, smoothstep(hw - 1.4, hw + 0.2, al));
  diffuseColor.rgb *= fc;
  float floorRough = rOverride >= 0.0 ? rOverride : flArm.g;
  floorRough = mix(floorRough, floorRough * 0.45, wet);
  floorRough = mix(floorRough, 0.07, puddle);
  #if ${l} == 1 && PBR_LVL > 1
    // ice-crystal glints: sparse tiny mirror facets, faded out once a cell gets smaller than a pixel
    { vec2 gc = vWxz * 55.0; vec2 gi = floor(gc);
      float gh = pHash(gi), gk = step(0.975, gh) * (1.0 - smoothstep(0.35, 0.9, length(fwidth(gc))));
      gk *= smoothstep(0.32, 0.08, length(fract(gc) - 0.5));
      if (gk > 0.0) { vec2 gd = vec2(pHash(gi + 3.7), pHash(gi + 9.1)) * 2.0 - 1.0;
        flN = normalize(mix(flN, normalize(vec3(gd * 0.6, 1.0)), gk)); floorRough = mix(floorRough, 0.04, gk); } }
  #endif
  flN = normalize(mix(flN, vec3(0.0, 0.0, 1.0), puddle));
`).replace(`#include <roughnessmap_fragment>`,`float roughnessFactor = roughness * clamp(floorRough, 0.03, 1.0);`).replace(`#include <metalnessmap_fragment>`,`float metalnessFactor = ${l===3?`flArm.b`:`0.0`};`).replace(`#include <normal_fragment_maps>`,`
  #if PBR_LVL > 0
    normal = normalize(tbn * flN);
  #endif
`).replace(`#include <aomap_fragment>`,`
  { float ao = mix(1.0, flArm.r, 0.8);
    float sky = mix(1.0, clamp(vSky, 0.0, 1.0), uSkyVis);
    // occluded part of the hemisphere sees the walls: their reflected light instead of the sky's
    reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * ao * sky + uBounceOn * (1.0 - sky) * ao * uBounce * diffuseColor.rgb;
    reflectedLight.indirectSpecular *= ao * mix(1.0, sky, 0.6); }
`)},f.customProgramCacheKey=()=>`pbrF${l}${d}`,f.userData.uniforms=h,f}function ti(e,{tint:t=0xffffff,metalness:n,rough:r=1,side:i=0,macro:a=.25,size:o,envBoost:s=1,top:c=null,topMin:l=.6,topMax:u=.85,vertexColors:d=!1,streaks:f=0}={}){let p=ur({side:e,top:c,sideSize:o,tint:t,metalness:n,sideRough:r,topRough:1,macro:a,envBoost:s,topMin:l,topMax:u,vertexColors:d,heightBlend:.6,streaks:f});return p&&(p.side=i),p}var q=new Map,ni=new Map;function ri(e){return e.userData.shared=!0,e}function J(e,t,n,{repeat:r=[1,1],srgb:a=!0}={}){let o=`${e}|${t}|${r}`;if(ni.has(o))return ni.get(o);let s=document.createElement(`canvas`);s.width=s.height=t,n(s.getContext(`2d`),t);let l=new f(s);return l.wrapS=l.wrapT=i,l.repeat.set(r[0],r[1]),l.anisotropy=4,a&&(l.colorSpace=c),l.userData.shared=!0,ni.set(o,l),l}function ii(e=256,t=1){return J(`grime${t}`,e,(e,n)=>{let r=e.createImageData(n,n),i=t*9301+49297,a=()=>(i=(i*9301+49297)%233280)/233280;for(let e=0;e<n*n;e++){let t=180+a()*60-(a()<.02?80:0);r.data[e*4]=r.data[e*4+1]=r.data[e*4+2]=t,r.data[e*4+3]=255}e.putImageData(r,0,0),e.globalAlpha=.08;for(let t=0;t<40;t++)e.fillStyle=a()<.5?`#000`:`#fff`,e.fillRect(a()*n,a()*n,1+a()*3,10+a()*60);e.globalAlpha=1},{srgb:!1})}function ai(e=512,t=`#8a8f96`,n=`#3a3e44`){return J(`panel${t}${n}`,e,(e,r)=>{e.fillStyle=t,e.fillRect(0,0,r,r);let i=r/4;e.strokeStyle=n,e.lineWidth=Math.max(1,r/256);for(let t=0;t<=4;t++)e.beginPath(),e.moveTo(0,t*i),e.lineTo(r,t*i),e.stroke(),e.beginPath(),e.moveTo(t*i+t%2*i*.5,0),e.lineTo(t*i+t%2*i*.5,r),e.stroke();e.fillStyle=n;for(let t=0;t<4;t++)for(let n=0;n<4;n++)for(let[a,o]of[[.08,.08],[.92,.08],[.08,.92],[.92,.92]])e.beginPath(),e.arc((t+a)*i,(n+o)*i,r/200,0,Math.PI*2),e.fill();for(let t=0;t<300;t++)e.fillStyle=`rgba(255,255,255,${Math.random()*.05})`,e.fillRect(Math.random()*r,Math.random()*r,Math.random()*6,Math.random()*2),e.fillStyle=`rgba(0,0,0,${Math.random()*.08})`,e.fillRect(Math.random()*r,Math.random()*r,Math.random()*10,Math.random()*10)})}function oi(e=128){return J(`hazard`,e,(e,t)=>{e.fillStyle=`#e8b818`,e.fillRect(0,0,t,t),e.fillStyle=`#1a1a1a`;for(let n=-t;n<t*2;n+=t/4)e.beginPath(),e.moveTo(n,0),e.lineTo(n+t/8,0),e.lineTo(n+t/8-t,t),e.lineTo(n-t,t),e.closePath(),e.fill()})}function si(e,t){if(q.has(e))return q.get(e);let n=ri(new a({metalness:.5,roughness:.55,...t}));return q.set(e,n),n}function ci(e,t,n=2.5){if(q.has(e))return q.get(e);let r=new C(t).multiplyScalar(n),i=ri(new _({color:r,toneMapped:!1}));return q.set(e,i),i}var li={auto:0,paint:1,metal:2,poly:3,fabric:4},ui={auto:`hard`,paint:`hard`,metal:`hard`,poly:`poly`,fabric:`fabric`};function Y(e,t,n){let r=new v(new Uint8Array([e,t,n,255]),1,1);return r.needsUpdate=!0,r.userData.shared=!0,r}var X={uSurfOn:{value:1},uSurfDirt:{value:new C(.075,.062,.05)},tHardD:{value:Y(128,128,0)},tHardN:{value:Y(128,128,128)},tHardR:{value:Y(128,128,255)},tPolyD:{value:Y(128,128,255)},tPolyN:{value:Y(128,128,128)},tFabricD:{value:Y(128,128,255)},tFabricN:{value:Y(128,128,128)}},di={hard:[[`tHardD`,`d`],[`tHardN`,`n`],[`tHardR`,`r`]],poly:[[`tPolyD`,`d`],[`tPolyN`,`n`]],fabric:[[`tFabricD`,`d`],[`tFabricN`,`n`]]},Z={},ea=new Set,ta=8;function na(e){return ea.add(e),X.uSurfOn.value?(Z[e]||(Z[e]=Promise.all(di[e].map(([t,n])=>E(`mat/${e}_${n}_1k.webp`,{srgb:!1,anisotropy:ta}).then(e=>(e&&(X[t].value=e),e))))),Z[e]):null}function ra(){return Promise.all(Object.values(Z))}var ia=null;function aa(e={}){let t=e.name||`high`;X.uSurfOn.value=t===`low`?0:1;let n=e.anisotropy||8;if(n!==ta){ta=n;for(let e in X){let t=X[e].value;t&&t.isTexture&&t.image&&t.image.width>1&&t.anisotropy!==n&&(t.anisotropy=n,t.needsUpdate=!0)}}if(ia=t,X.uSurfOn.value)for(let e of ea)na(e)}function oa(e){X.uSurfDirt.value.copy(e)}var sa=`
varying vec2 vSurfUv;
#ifdef SURF_TRI
varying vec3 vSurfPos; varying vec3 vSurfNrm;
#endif
`,ca=`
vSurfUv = uv;
#ifdef SURF_TRI
vSurfPos = position; vSurfNrm = normal;
#endif
`,la=`
varying vec2 vSurfUv;
#ifdef SURF_TRI
varying vec3 vSurfPos; varying vec3 vSurfNrm;
uniform mat3 normalMatrix;
#endif
uniform float uSurfOn, uSurfScale, uSurfDetail, uSurfNormal, uSurfWear, uSurfGrime, uSurfRust, uSurfDust, uSurfGround;
uniform vec4 uSurfEdge;   // curvature lo/hi (1/m), footprint fade lo/hi (m per pixel)
uniform vec3 uSurfBare, uSurfDirt;
#if SURF_PACK == 0
uniform sampler2D tHardD, tHardN, tHardR;
#define SURF_TD tHardD
#define SURF_TN tHardN
#elif SURF_PACK == 1
uniform sampler2D tPolyD, tPolyN;
#define SURF_TD tPolyD
#define SURF_TN tPolyN
#else
uniform sampler2D tFabricD, tFabricN;
#define SURF_TD tFabricD
#define SURF_TN tFabricN
#endif
`,ua=`
#ifdef SURF
if (uSurfOn > 0.5) {
  vec3 sP = -vViewPosition;
  vec3 sG = normalize(vNormal);
  vec3 dPx = dFdx(sP), dPy = dFdy(sP);
  float pp = max(dot(dPx, dPx) + dot(dPy, dPy), 1e-12);
  // signed curvature (1/m, convex > 0) from how fast the interpolated normal turns per metre
  float curv = (dot(dFdx(sG), dPx) + dot(dFdy(sG), dPy)) / pp;
  float foot = sqrt(pp * 0.5);
  float near = 1.0 - smoothstep(uSurfEdge.z, uSurfEdge.w, foot);
  // how far the smooth normal leans away from the flat triangle normal: ~0 mid-face, large towards
  // the border of a rounded / bevelled face. Gates the curvature so whole small 'pillow' faces
  // (low-segment rounded boxes) don't read as one big edge.
  vec3 sF = normalize(cross(dPx, dPy));
  sF *= sign(dot(sF, sG) + 1e-6);
  float devK = smoothstep(0.025, 0.16, 1.0 - dot(sF, sG));
  float edgeK = smoothstep(uSurfEdge.x, uSurfEdge.y, curv) * near * devK;
  float cavK = smoothstep(uSurfEdge.x, uSurfEdge.y, -curv) * near * devK;
  // ---- sample the pack
#ifdef SURF_TRI
  vec3 tw = pow(abs(normalize(vSurfNrm)), vec3(4.0)); tw /= (tw.x + tw.y + tw.z);
  vec3 tp = vSurfPos * uSurfScale;
  vec2 uvX = tp.zy, uvY = tp.xz + 0.37, uvZ = tp.xy + 0.71;
  vec3 sD = texture2D(SURF_TD, uvX).rgb * tw.x + texture2D(SURF_TD, uvY).rgb * tw.y + texture2D(SURF_TD, uvZ).rgb * tw.z;
  vec3 nX = texture2D(SURF_TN, uvX).rgb, nY = texture2D(SURF_TN, uvY).rgb, nZ = texture2D(SURF_TN, uvZ).rgb;
  vec3 sN = nX * tw.x + nY * tw.y + nZ * tw.z;
  vec3 oOff = vec3(0.0, nX.y - 0.5, nX.x - 0.5) * tw.x + vec3(nY.x - 0.5, 0.0, nY.y - 0.5) * tw.y + vec3(nZ.x - 0.5, nZ.y - 0.5, 0.0) * tw.z;
  vec3 nOff = normalMatrix * (oOff * 2.0);
  #if SURF_PACK == 0
  vec3 sR = texture2D(tHardR, uvX).rgb * tw.x + texture2D(tHardR, uvY).rgb * tw.y + texture2D(tHardR, uvZ).rgb * tw.z;
  #endif
  vec2 uvM = tw.x > tw.y ? (tw.x > tw.z ? uvX : uvZ) : (tw.y > tw.z ? uvY : uvZ);
  float fineN = texture2D(SURF_TN, uvM * 3.7 + 0.19).b;
  #if SURF_PACK == 0
  float rustLo = texture2D(tHardD, uvM * 0.29 + 0.53).b;
  #endif
#else
  vec2 suv = vSurfUv * uSurfScale;
  vec3 sD = texture2D(SURF_TD, suv).rgb;
  vec3 sN = texture2D(SURF_TN, suv).rgb;
  vec2 duv1 = dFdx(suv), duv2 = dFdy(suv);
  vec3 dp2perp = cross(dPy, sG), dp1perp = cross(sG, dPx);
  vec3 sT = dp2perp * duv1.x + dp1perp * duv2.x;
  vec3 sB = dp2perp * duv1.y + dp1perp * duv2.y;
  float sInv = inversesqrt(max(max(dot(sT, sT), dot(sB, sB)), 1e-20));
  vec3 nOff = (sT * (sN.x * 2.0 - 1.0) + sB * (sN.y * 2.0 - 1.0)) * sInv;
  #if SURF_PACK == 0
  vec3 sR = texture2D(tHardR, suv).rgb;
  float rustLo = texture2D(tHardD, suv * 0.29 + 0.53).b;
  #endif
  float fineN = texture2D(SURF_TN, suv * 3.7 + 0.19).b;
#endif
  float noiseN = sN.b;
  float mtl = metalnessFactor, rgh = roughnessFactor;
  vec3 wN = (vec4(normal, 0.0) * viewMatrix).xyz;
#if SURF_PACK == 0
  // ---- hard surfaces: painted metal / bare steel / rubber (auto)
  #if SURF_KIND == 0
  float wM = smoothstep(0.55, 0.8, mtl);
  float wR = (1.0 - wM) * smoothstep(0.8, 0.9, rgh) * (1.0 - smoothstep(0.1, 0.25, mtl));
  #elif SURF_KIND == 2
  float wM = 1.0, wR = 0.0;
  #else
  float wM = 0.0, wR = 0.0;
  #endif
  float wP = 1.0 - wM - wR;
  float detP = sD.r * 2.0, detS = sD.g * 2.0;
  diffuseColor.rgb *= mix(1.0, mix(detP, detS, wM), uSurfDetail * (1.0 - wR * 0.6));
  normal = normalize(normal + nOff * uSurfNormal * (1.0 - wR * 0.7));
  float rVar = mix(sR.r, sR.g, wM);
  rgh = clamp(rgh * (0.55 + 0.9 * rVar) * mix(1.0, 0.7 + 0.6 * fineN, 0.45 * uSurfDetail), 0.05, 1.0);
  diffuseColor.rgb *= mix(1.0, sR.b, 0.5);
  // chipped paint on convex edges (noise-broken), with a darker primer rim
  float sChip = edgeK * 0.7 + (noiseN * 0.45 + fineN * 0.55) * 0.55;
  float th = 1.2 - 0.55 * uSurfWear;
  float chip = smoothstep(th, th + 0.05, sChip) * wP * step(0.001, uSurfWear);
  float rim = (smoothstep(th - 0.07, th, sChip) - chip) * wP * step(0.001, uSurfWear);
  diffuseColor.rgb *= 1.0 - rim * 0.35;
  vec3 bare = uSurfBare * detS;
  diffuseColor.rgb = mix(diffuseColor.rgb, bare, chip);
  mtl = mix(mtl, 0.95, chip);
  rgh = mix(rgh, 0.36 + 0.2 * sR.g, chip);
  // bare steel: polished edges; rubber: scuffed lighter edges
  rgh *= 1.0 - edgeK * 0.4 * wM;
  diffuseColor.rgb *= 1.0 + edgeK * (0.3 * wM + 0.5 * wR * uSurfWear);
  // rust on steel, exposed chips and in cavities
  float rT = 1.0 - uSurfRust;
  float rMask = rustLo * 0.7 + sD.b * 0.3 + cavK * 0.25;
  float rustK = smoothstep(rT, rT + 0.12, rMask) * (wM + chip + (wP * cavK) * 0.8) * step(0.001, uSurfRust);
  rustK = clamp(rustK, 0.0, 1.0);
  vec3 rustC = mix(vec3(0.13, 0.045, 0.018), vec3(0.36, 0.14, 0.05), clamp(detS * 0.6 + noiseN * 0.3, 0.0, 1.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, rustC, rustK);
  mtl = mix(mtl, 0.15, rustK);
  rgh = mix(rgh, 0.88, rustK);
#else
  // ---- soft surfaces: polymer / rubber / leather grain, woven fabric
  float det = sD.r * 2.0;
  diffuseColor.rgb *= mix(1.0, det, uSurfDetail);
  normal = normalize(normal + nOff * uSurfNormal);
  rgh = clamp(rgh * (0.7 + 0.6 * sD.g), 0.05, 1.0);
  diffuseColor.rgb *= mix(1.0, sD.b, 0.6);
  // worn / lighter edges (scuffs, frayed seams)
  float scuff = edgeK * uSurfWear * smoothstep(0.35, 0.75, noiseN * 0.5 + fineN * 0.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.7 + 0.015, scuff);
  rgh = mix(rgh, min(1.0, rgh + 0.15), scuff);
#endif
  // ---- grime: concave corners, undersides
  diffuseColor.rgb *= 1.0 - cavK * 0.5 * uSurfGrime;
  rgh = min(1.0, rgh + cavK * 0.25 * uSurfGrime);
  diffuseColor.rgb *= 1.0 - smoothstep(0.2, 0.95, -wN.y) * 0.3 * uSurfGrime;
  // ---- world: dust on top faces, mud near the ground
  if (uSurfDust + uSurfGround > 0.001) {
    vec3 wP = cameraPosition + (vec4(sP, 0.0) * viewMatrix).xyz;
    float dust = smoothstep(0.45, 0.95, wN.y) * uSurfDust * smoothstep(0.25, 0.75, noiseN);
    float mud = uSurfGround * (1.0 - smoothstep(0.0, 0.12 + noiseN * 0.35, wP.y)) * smoothstep(0.15, 0.6, noiseN + 0.3);
    float dm = clamp(dust * 0.5 + mud * 0.8, 0.0, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, uSurfDirt * (0.7 + 0.6 * noiseN), dm);
    mtl = mix(mtl, 0.0, dm);
    rgh = mix(rgh, 0.95, dm);
  }
  metalnessFactor = mtl;
  roughnessFactor = rgh;
}
#endif
`;function da(e,t={}){if(!e||e.userData.surface||!e.isMeshStandardMaterial)return e;let r=t.kind||`auto`,i=ui[r]??`hard`;(function(){let e=cr(),t=e===0?`low`:e===1?`medium`:`high`;t!==ia&&(ia!==`ultra`||t!==`high`)&&aa({name:t,anisotropy:e===0?2:e===1?4:8})})(),na(i);let a=t.edgeRadius??.02,s={uSurfScale:{value:t.scale??1},uSurfDetail:{value:t.detail??.8},uSurfNormal:{value:t.normal??.6},uSurfWear:{value:t.wear??.5},uSurfGrime:{value:t.grime??.5},uSurfRust:{value:t.rust??0},uSurfDust:{value:t.dust??0},uSurfGround:{value:t.ground??0},uSurfBare:{value:new C(t.bare??9080208)},uSurfEdge:{value:new o(.25/a,.9/a,a*.25,a*.9)}};e.userData.surface=s,e.defines={...e.defines||{},SURF:``,SURF_KIND:li[r]??0,SURF_PACK:i===`hard`?0:i===`poly`?1:2},t.proj===`tri`&&(e.defines.SURF_TRI=``);let c=e.onBeforeCompile,l=e.customProgramCacheKey,u=Object.prototype.hasOwnProperty.call(e,`customProgramCacheKey`);e.onBeforeCompile=function(e,t){c&&c!==n.prototype.onBeforeCompile&&c.call(this,e,t),Object.assign(e.uniforms,s,X),e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
${sa}`).replace(`#include <uv_vertex>`,`#include <uv_vertex>
${ca}`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>
${la}`).replace(`#include <normal_fragment_maps>`,`#include <normal_fragment_maps>
${ua}`)};let d=u?l.call(e):c?c.toString():``;return e.customProgramCacheKey=()=>`${d}|surf`,e.needsUpdate=!0,e}function eo(e,t){return!e?.userData?.surface||!t||(t.onBeforeCompile=e.onBeforeCompile,Object.prototype.hasOwnProperty.call(e,`customProgramCacheKey`)&&(t.customProgramCacheKey=e.customProgramCacheKey),t.defines={...e.defines||{}},t.userData.surface=e.userData.surface,t.needsUpdate=!0),t}function to(e,t,n=e.envMapIntensity){return e.envMap=null,e.onBeforeRender=function(e,r){let i=r.environment?null:t;this.envMap!==i&&(this.envMap=i,i&&(this.envMapIntensity=n),this.needsUpdate=!0)},e}var Q=new g;function $(e,t,n,r,i,a){let o=2*Math.PI*i/4,s=Math.max(a-2*i,0),c=Math.PI/4;Q.copy(t),Q[r]=0,Q.normalize();let l=.5*o/(o+s),u=1-Q.angleTo(e)/c;return Math.sign(Q[n])===1?u*l:s/(o+s)+l+l*(1-u)}var no=class e extends d{constructor(e=1,t=1,n=1,r=2,i=.1){let a=r*2+1;if(i=Math.min(e/2,t/2,n/2,i),super(1,1,1,a,a,a),this.type=`RoundedBoxGeometry`,this.parameters={width:e,height:t,depth:n,segments:r,radius:i},a===1)return;let o=this.toNonIndexed();this.index=null,this.attributes.position=o.attributes.position,this.attributes.normal=o.attributes.normal,this.attributes.uv=o.attributes.uv;let s=new g,c=new g,l=new g(e,t,n).divideScalar(2).subScalar(i),u=this.attributes.position.array,d=this.attributes.normal.array,f=this.attributes.uv.array,p=u.length/6,m=new g,h=.5/a;for(let r=0,a=0;r<u.length;r+=3,a+=2)switch(s.fromArray(u,r),c.copy(s),c.x-=Math.sign(c.x)*h,c.y-=Math.sign(c.y)*h,c.z-=Math.sign(c.z)*h,c.normalize(),u[r+0]=l.x*Math.sign(s.x)+c.x*i,u[r+1]=l.y*Math.sign(s.y)+c.y*i,u[r+2]=l.z*Math.sign(s.z)+c.z*i,d[r+0]=c.x,d[r+1]=c.y,d[r+2]=c.z,Math.floor(r/p)){case 0:m.set(1,0,0),f[a+0]=$(m,c,`z`,`y`,i,n),f[a+1]=1-$(m,c,`y`,`z`,i,t);break;case 1:m.set(-1,0,0),f[a+0]=1-$(m,c,`z`,`y`,i,n),f[a+1]=1-$(m,c,`y`,`z`,i,t);break;case 2:m.set(0,1,0),f[a+0]=1-$(m,c,`x`,`z`,i,e),f[a+1]=$(m,c,`z`,`x`,i,n);break;case 3:m.set(0,-1,0),f[a+0]=1-$(m,c,`x`,`z`,i,e),f[a+1]=1-$(m,c,`z`,`x`,i,n);break;case 4:m.set(0,0,1),f[a+0]=1-$(m,c,`x`,`y`,i,e),f[a+1]=1-$(m,c,`y`,`x`,i,t);break;case 5:m.set(0,0,-1),f[a+0]=$(m,c,`x`,`y`,i,e),f[a+1]=1-$(m,c,`y`,`x`,i,t)}}static fromJSON(t){return new e(t.width,t.height,t.depth,t.segments,t.radius)}};function ro(e,t=!1){let n=e[0].index!==null,r=new Set(Object.keys(e[0].attributes)),i=new Set(Object.keys(e[0].morphAttributes)),a={},o={},s=e[0].morphTargetsRelative,c=new S;c.morphTargetsRelative=s;let l=0;for(let u=0;u<e.length;++u){let d=e[u],f=0,p=0;if(n!==(d.index!==null))return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. All geometries must have compatible attributes; make sure index attribute exists among all geometries, or in none of them.`),null;for(let e in d.attributes){if(!r.has(e))return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. All geometries must have compatible attributes; make sure "`+e+`" attribute exists among all geometries, or in none of them.`),null;a[e]===void 0&&(a[e]=[]),a[e].push(d.attributes[e]),f++}if(f!==r.size)return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. Make sure all geometries have the same number of attributes.`),null;if(s!==d.morphTargetsRelative)return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. .morphTargetsRelative must be consistent throughout all geometries.`),null;for(let t in d.morphAttributes){if(!i.has(t))return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`.  .morphAttributes must be consistent throughout all geometries.`),null;if(d.morphAttributes[t].length!==e[0].morphAttributes[t].length)return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. All geometries must have the same number of morph targets for the "`+t+`" morph attribute.`),null;o[t]===void 0&&(o[t]=[]),o[t].push(d.morphAttributes[t]),p++}if(p!==i.size)return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. Make sure all geometries have the same number of morph attributes.`),null;if(t){let e;if(n)e=d.index.count;else if(d.attributes.position!==void 0)e=d.attributes.position.count;else return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. The geometry must have either an index or a position attribute`),null;c.addGroup(l,e,u),l+=e}}if(n){let t=0,n=[];for(let r=0;r<e.length;++r){let i=e[r].index;for(let e=0;e<i.count;++e)n.push(i.getX(e)+t);t+=e[r].attributes.position.count}c.setIndex(n)}for(let e in a){let t=io(a[e]);if(!t)return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the `+e+` attribute.`),null;c.setAttribute(e,t)}for(let e in o){let t=o[e][0].length;if(t!==0){c.morphAttributes=c.morphAttributes||{},c.morphAttributes[e]=[];for(let n=0;n<t;++n){let t=[];for(let r=0;r<o[e].length;++r)t.push(o[e][r][n]);let r=io(t);if(!r)return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the `+e+` morphAttribute.`),null;c.morphAttributes[e].push(r)}}}return c}function io(e){let t,n,r,i=-1,a=0;for(let o=0;o<e.length;++o){let s=e[o];if(t===void 0&&(t=s.array.constructor),t!==s.array.constructor)return console.error(`THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.array must be of consistent array types across matching attributes.`),null;if(n===void 0&&(n=s.itemSize),n!==s.itemSize)return console.error(`THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.itemSize must be consistent across matching attributes.`),null;if(r===void 0&&(r=s.normalized),r!==s.normalized)return console.error(`THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.normalized must be consistent across matching attributes.`),null;if(i===-1&&(i=s.gpuType),i!==s.gpuType)return console.error(`THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.gpuType must be consistent across matching attributes.`),null;a+=s.count*n}let o=new t(a),s=new y(o,n,r),c=0;for(let t=0;t<e.length;++t){let r=e[t];if(r.isInterleavedBufferAttribute){let e=c/n;for(let t=0,i=r.count;t<i;t++)for(let i=0;i<n;i++){let n=r.getComponent(t,i);s.setComponent(t+e,i,n)}}else o.set(r.array,c);c+=r.count*n}return i!==void 0&&(s.gpuType=i),s}function ao(e,t=1e-4){t=Math.max(t,2**-52);let n={},r=e.getIndex(),i=e.getAttribute(`position`),a=r?r.count:i.count,o=0,s=Object.keys(e.attributes),c=[],l=new Map,u=[],d=[`getX`,`getY`,`getZ`,`getW`],f=t*.5,p=10**Math.log10(1/t),m=f*p;for(let t=0;t<a;t++){let i=r?r.getX(t):t,a=``;for(let t=0,n=s.length;t<n;t++){let n=s[t],r=e.getAttribute(n),o=r.itemSize;for(let e=0;e<o;e++)a+=`${Math.trunc(r[d[e]](i)*p+m)},`}a in n?u.push(n[a]):(c.push(i),n[a]=o,u.push(o),o++)}let h=e.clone();for(let t in e.attributes)h.setAttribute(t,co(e.attributes[t],c,l));for(let t in e.morphAttributes)h.morphAttributes[t]=e.morphAttributes[t].map(e=>co(e,c,l));return h.setIndex(u),h}function oo(e,t){if(t===0)return console.warn(`THREE.BufferGeometryUtils.toTrianglesDrawMode(): Geometry already defined as triangles.`),e;if(t===2||t===1){let n=e.getIndex();if(n===null){let t=[],r=e.getAttribute(`position`);if(r!==void 0){for(let e=0;e<r.count;e++)t.push(e);e.setIndex(t),n=e.getIndex()}else return console.error(`THREE.BufferGeometryUtils.toTrianglesDrawMode(): Undefined position attribute. Processing not possible.`),e}let r=n.count-2,i=[];if(t===2)for(let e=1;e<=r;e++)i.push(n.getX(0)),i.push(n.getX(e)),i.push(n.getX(e+1));else for(let e=0;e<r;e++)e%2==0?(i.push(n.getX(e)),i.push(n.getX(e+1)),i.push(n.getX(e+2))):(i.push(n.getX(e+2)),i.push(n.getX(e+1)),i.push(n.getX(e)));return i.length/3!==r&&console.error(`THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unable to generate correct amount of triangles.`),e.setIndex(i),e.clearGroups(),e}return console.error(`THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unknown draw mode:`,t),e}function so(e,t=Math.PI/3){let n=e.index?e.toNonIndexed():e,r=n.attributes.position,i=r.count,a;if(r.isBufferAttribute===!0&&r.itemSize===3&&r.normalized===!1)a=r.array;else{a=new Float64Array(i*3);for(let e=0;e<i;e++)a[3*e+0]=r.getX(e),a[3*e+1]=r.getY(e),a[3*e+2]=r.getZ(e)}let o=Math.cos(t),s=(1+1e-10)*100,c=i/3,l=new Float64Array(c*3);for(let e=0;e<c;e++){let t=9*e,n=a[t+0],r=a[t+1],i=a[t+2],o=a[t+3],s=a[t+4],c=a[t+5],u=a[t+6],d=a[t+7],f=a[t+8],p=u-o,m=d-s,h=f-c,g=n-o,_=r-s,v=i-c,y=m*v-h*_,b=h*g-p*v,x=p*_-m*g,S=1/(Math.sqrt(y*y+b*b+x*x)||1);l[3*e+0]=y*S,l[3*e+1]=b*S,l[3*e+2]=x*S}let u=new Int32Array(i),d=new Float64Array(i*3),f=1;for(;f<i*2;)f<<=1;let p=f-1,m=new Int32Array(f),h=0;for(let e=0;e<i;e++){let t=3*e,n=Math.trunc(a[t+0]*s),r=Math.trunc(a[t+1]*s),i=Math.trunc(a[t+2]*s),o=(Math.imul(n,73856093)^Math.imul(r,19349663)^Math.imul(i,83492791))&p;for(;;){let t=m[o];if(t===0){let t=3*h;d[t+0]=n,d[t+1]=r,d[t+2]=i,m[o]=h+1,u[e]=h++;break}let a=3*(t-1);if(d[a+0]===n&&d[a+1]===r&&d[a+2]===i){u[e]=t-1;break}o=o+1&p}}let g=new Int32Array(h+1);for(let e=0;e<i;e++)g[u[e]+1]++;for(let e=0;e<h;e++)g[e+1]+=g[e];let _=new Int32Array(i),v=g.slice(0,h);for(let e=0;e<c;e++){let t=3*e;_[v[u[t+0]]++]=e,_[v[u[t+1]]++]=e,_[v[u[t+2]]++]=e}let b=new Float32Array(i*3);for(let e=0;e<c;e++){let t=3*e,n=l[t+0],r=l[t+1],i=l[t+2];for(let e=0;e<3;e++){let a=t+e,s=u[a],c=0,d=0,f=0;for(let e=g[s],t=g[s+1];e<t;e++){let t=3*_[e],a=l[t+0],s=l[t+1],u=l[t+2];n*a+r*s+i*u>o&&(c+=a,d+=s,f+=u)}let p=1/(Math.sqrt(c*c+d*d+f*f)||1);b[3*a+0]=c*p,b[3*a+1]=d*p,b[3*a+2]=f*p}}return n.setAttribute(`normal`,new y(b,3,!1)),n}function co(e,t,n=new Map){let r=e.isInterleavedBufferAttribute,i=r?e.data:e,a=r?i.stride:e.itemSize,o=r?n.get(i):void 0;if(o===void 0){let s=new i.array.constructor(t.length*a);for(let e=0;e<t.length;e++)for(let n=0;n<a;n++)s[e*a+n]=i.array[t[e]*a+n];(o=r?new i.constructor(s,a,i.meshPerAttribute):new e.constructor(s,e.itemSize,e.normalized,e.meshPerAttribute)).setUsage(i.usage),r&&n.set(i,o)}let s=r?new e.constructor(o,e.itemSize,e.offset,e.normalized):o;return s.name=e.name,r||(s.gpuType=e.gpuType),s}export{rr as A,at as B,H as C,ir as D,ar as E,nn as F,de as G,P as H,an as I,rt as J,et as K,N as L,V as M,dt as N,nr as O,rn as P,ct as R,or as S,cn as T,le as U,it as V,ue as W,oe as X,nt as Y,ra as _,no as a,ur as b,to as c,ai as d,oa as f,da as g,si as h,oo as i,tn as j,dn as k,ii as l,ci as m,ao as n,J as o,aa as p,E as q,so as r,eo as s,ro as t,oi as u,W as v,tr as w,sr as x,ti as y,lt as z};
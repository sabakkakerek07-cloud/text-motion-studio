/* ===== GPU-композитор. Смешивание слоёв — шейдер из APK (blend/fragment_simple.glsl, uMode 1–11); остальное моё ===== */
const glc=$('glc');
const BLEND_FS="precision highp float;\n\nuniform sampler2D uSrc;\nuniform sampler2D uDst;\nuniform float uOpacity;\n// 1 on the scene composite, whose canvas background is added after composition.\nuniform float uBlackBackdrop;\nuniform int uMode;\n\nvarying vec2 vSrcTexCoord;\nvarying vec2 vDstTexCoord;\n\n\n#ifdef SOURCE_FEATHER\nuniform mat4 uSourceFromDst;\nuniform vec2 uSourceSize;\nuniform float uSourceFeather;\n\nfloat sourceCoverage(vec2 uv) {\n    vec4 local = uSourceFromDst * vec4(uv * 2.0 - 1.0, 0.0, 1.0);\n    if (abs(local.w) < 0.00001 || min(uSourceSize.x, uSourceSize.y) <= 0.0) return 0.0;\n    vec2 p = local.xy / local.w * 0.5 + 0.5;\n    vec2 inset = min(p, 1.0 - p) * uSourceSize;\n    float width = uSourceFeather * min(uSourceSize.x, uSourceSize.y);\n    return smoothstep(0.0, max(width, 0.00001), min(inset.x, inset.y));\n}\n#endif\n\nconst float EPS = 1e-5;\n\nvec3 toStraight(vec3 c, float a) { return c / max(a, EPS); }\nvec3 toPremul(vec3 c, float a) { return c * a; }\n\nfloat inside(vec2 uv) {\n    vec2 inXY = step(vec2(0.0), uv) * step(uv, vec2(1.0));\n    return inXY.x * inXY.y;\n}\n\nvec3 blendDarken(vec3 s, vec3 d) { return min(s, d); }\nvec3 blendLighten(vec3 s, vec3 d) { return max(s, d); }\nvec3 blendMultiply(vec3 s, vec3 d) { return s * d; }\nvec3 blendScreen(vec3 s, vec3 d) { return 1.0 - (1.0 - s) * (1.0 - d); }\nvec3 blendLinearBurn(vec3 s, vec3 d) { return max(s + d - 1.0, 0.0); }\nvec3 blendLinearDodge(vec3 s, vec3 d) { return max(s + d, 0.0); }\nvec3 blendOverlay(vec3 s, vec3 d) {\n    vec3 m = 2.0 * s * d;\n    vec3 sc = 1.0 - 2.0 * (1.0 - s) * (1.0 - d);\n    return mix(m, sc, step(0.5, d));\n}\nvec3 blendSoftLight(vec3 s, vec3 d) {\n    vec3 res = mix(d - (1.0 - 2.0 * s) * d * (1.0 - d),\n                   d + (2.0 * s - 1.0) * (sqrt(d) - d),\n                   step(0.5, s));\n    return clamp(res, 0.0, 1.0);\n}\nvec3 blendHardLight(vec3 s, vec3 d) {\n    vec3 m = 2.0 * s * d;\n    vec3 sc = 1.0 - 2.0 * (1.0 - s) * (1.0 - d);\n    return mix(m, sc, step(0.5, s));\n}\nvec3 blendDifference(vec3 s, vec3 d) { return abs(d - s); }\nvec3 blendExclusion(vec3 s, vec3 d) { return s + d - 2.0 * s * d; }\n\nvoid main() {\n    vec4 dstP = texture2D(uDst, vDstTexCoord);\n    vec4 srcP = texture2D(uSrc, vSrcTexCoord) * inside(vSrcTexCoord);\n\n#ifdef SOURCE_FEATHER\n    srcP *= sourceCoverage(vDstTexCoord);\n#endif\n\n    // A transparent scene backdrop is the black canvas; other surfaces keep straight color.\n    vec3 d = mix(toStraight(dstP.rgb, dstP.a), dstP.rgb, uBlackBackdrop);\n    vec3 s = toStraight(srcP.rgb, max(srcP.a, EPS));\n\n    vec3 b = s;\n    if      (uMode == 1)  b = blendDarken(s, d);\n    else if (uMode == 2)  b = blendMultiply(s, d);\n    else if (uMode == 3)  b = blendLinearBurn(s, d);\n    else if (uMode == 4)  b = blendLighten(s, d);\n    else if (uMode == 5)  b = blendScreen(s, d);\n    else if (uMode == 6)  b = blendLinearDodge(s, d);\n    else if (uMode == 7)  b = blendOverlay(s, d);\n    else if (uMode == 8)  b = blendSoftLight(s, d);\n    else if (uMode == 9)  b = blendHardLight(s, d);\n    else if (uMode == 10) b = blendDifference(s, d);\n    else if (uMode == 11) b = blendExclusion(s, d);\n\n    float aS = clamp(srcP.a * uOpacity, 0.0, 1.0);\n    float aD = dstP.a;\n    float Aout = aS + aD * (1.0 - aS);\n    vec3 num = (1.0 - aS) * mix(aD, 1.0, uBlackBackdrop) * d + aS * b;\n\n    gl_FragColor = vec4(Aout > EPS ? num : vec3(0.0), Aout);\n}\n";
const BMODE={DARKEN:1,MULTIPLY:2,LINEAR_BURN:3,LIGHTEN:4,SCREEN:5,LINEAR_DODGE:6,OVERLAY:7,SOFT_LIGHT:8,HARD_LIGHT:9,DIFFERENCE:10,EXCLUSION:11};
const mTr=(M,x,y)=>[M[0],M[1],M[2],M[3],M[0]*x+M[2]*y+M[4],M[1]*x+M[3]*y+M[5]];
const mRot=(M,a)=>{const c=Math.cos(a),s=Math.sin(a);return[M[0]*c+M[2]*s,M[1]*c+M[3]*s,-M[0]*s+M[2]*c,-M[1]*s+M[3]*c,M[4],M[5]]};
const mScale=(M,x,y)=>[M[0]*x,M[1]*x,M[2]*y,M[3]*y,M[4],M[5]];
const cropUV=cr=>cr?[cr.l,cr.t,1-cr.r,1-cr.b]:[0,0,1,1];
const GL=(()=>{
  let gl=null;try{gl=glc.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false,premultipliedAlpha:true,powerPreference:'high-performance'})}catch(e){}
  const off=()=>{glc.style.display='none';cv.style.background='#000';return{on:false}};
  if(!gl)return off();
  try{
  const mk=(ty,src)=>{const s=gl.createShader(ty);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s};
  const prog=(vs,fs)=>{const p=gl.createProgram();gl.attachShader(p,mk(gl.VERTEX_SHADER,vs));gl.attachShader(p,mk(gl.FRAGMENT_SHADER,fs));gl.bindAttribLocation(p,0,'aPos');gl.bindAttribLocation(p,1,'aUv');gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));const u={},n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const nm=gl.getActiveUniform(p,i).name;u[nm]=gl.getUniformLocation(p,nm)}return{p,u}};
  const layerP=prog('attribute vec2 aPos;attribute vec2 aUv;uniform vec2 uRes;varying vec2 vUv;void main(){gl_Position=vec4(aPos.x/uRes.x*2.0-1.0,1.0-aPos.y/uRes.y*2.0,0.0,1.0);vUv=aUv;}',
    'precision mediump float;uniform sampler2D uTex;uniform float uA;varying vec2 vUv;void main(){gl_FragColor=texture2D(uTex,vUv)*uA;}');
  // Текст/фигуры с маской-появлением и размытием прямо в шейдере: никаких перерисовок canvas и загрузок текстуры на каждом кадре
  const fxP=prog('attribute vec2 aPos;attribute vec2 aUv;uniform vec2 uRes;varying vec2 vUv;void main(){gl_Position=vec4(aPos.x/uRes.x*2.0-1.0,1.0-aPos.y/uRes.y*2.0,0.0,1.0);vUv=aUv;}',
    `precision highp float;uniform sampler2D uTex;uniform float uA,uClipT,uClipV,uBlur;uniform vec2 uSz,uBox;varying vec2 vUv;
    float inside(vec2 p){float v=uClipV;vec2 B=uBox;
      if(uClipT<.5)return 1.0;
      if(uClipT<1.5)return step(-B.y*.5,p.y)*step(p.y,B.y*.5)*step(-B.x*.5,p.x)*step(p.x,-B.x*.5+B.x*v);
      if(uClipT<2.5)return step(length(p),length(B)*.5*v);
      if(uClipT<3.5){float a=mod(atan(p.y,p.x)+1.5707963,6.2831853);return step(a,6.2831853*v);}
      if(uClipT<5.5){float n=6.0,cw=B.x/n,rows=ceil(B.y/cw);vec2 q=(p+B*.5)/cw;vec2 ij=floor(q);if(ij.x<0.0||ij.x>=n||ij.y<0.0||ij.y>=rows)return 0.0;
        float d=uClipT<4.5?mod(ij.x+ij.y,2.0)*.5:(ij.x+ij.y)/(n+rows);float s=clamp((v-d*.5)/.5,0.0,1.0);vec2 f=abs(fract(q)-.5);return step(max(f.x,f.y),s*.5);}
      {float n=8.0,sh=B.y/n,i=floor((p.y+B.y*.5)/sh);if(i<0.0||i>=n)return 0.0;float s=clamp(v*1.6-i/n*.6,0.0,1.0);return step(p.x+B.x*.5,B.x*s);}}
    void main(){vec4 c;
      if(uBlur>.3){c=vec4(0.0);float tw=0.0;vec2 px=1.0/uSz;
        for(int i=0;i<24;i++){float fi=float(i),r=sqrt((fi+.5)/24.0)*uBlur*2.0,a=fi*2.3999632;vec2 o=vec2(cos(a),sin(a))*r;float w=exp(-r*r/(2.0*uBlur*uBlur));c+=texture2D(uTex,vUv+o*px)*w;tw+=w;}
        c/=tw;}else c=texture2D(uTex,vUv);
      gl_FragColor=c*uA*inside((vUv-.5)*uSz);}`);
  const CLIPN={wipe:1,iris:2,radial:3,checker:4,tiles:5,strips:6};
  const FSV='attribute vec2 aPos;attribute vec2 aUv;varying vec2 vSrcTexCoord;varying vec2 vDstTexCoord;varying vec2 vUv;void main(){gl_Position=vec4(aPos,0.0,1.0);vec2 t=aPos*0.5+0.5;vSrcTexCoord=t;vDstTexCoord=t;vUv=t;}';
  const copyP=prog(FSV,'precision mediump float;uniform sampler2D uTex;varying vec2 vUv;void main(){gl_FragColor=texture2D(uTex,vUv);}');
  const blendP=prog(FSV,BLEND_FS);
  const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.enableVertexAttribArray(0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(0,2,gl.FLOAT,false,16,0);gl.vertexAttribPointer(1,2,gl.FLOAT,false,16,8);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.disable(gl.DEPTH_TEST);
  const newTex=()=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t};
  const up=(t,src)=>{gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src)};
  let W=0,H=0,T=[],F=[],cur=0;  // T,F: 0,1 — сцена (пинг-понг), 2 — слой
  const target=()=>{const t=newTex();gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,W,H,0,gl.RGBA,gl.UNSIGNED_BYTE,null);const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);return[t,f]};
  const resize=(w,h)=>{if(w===W&&h===H)return;W=w;H=h;glc.width=w;glc.height=h;T.forEach(t=>gl.deleteTexture(t));F.forEach(f=>gl.deleteFramebuffer(f));T=[];F=[];for(let i=0;i<3;i++){const [t,f]=target();T.push(t);F.push(f)}};
  const bindTex=(t,unit=0)=>{gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t)};
  const fs=()=>{gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,0,0,1,-1,0,0,-1,1,0,0,1,1,0,0]),gl.STREAM_DRAW);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)};
  const scr=document.createElement('canvas'),sg=scr.getContext('2d');let scrT=null;
  glc.addEventListener('webglcontextlost',e=>{e.preventDefault();api.on=false;glc.style.display='none';cv.style.background='#000'});
  const api={on:true,
    begin(w,h){resize(w,h);cur=0;gl.bindFramebuffer(gl.FRAMEBUFFER,F[0]);gl.viewport(0,0,W,H);gl.disable(gl.BLEND);gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT)},
    mediaTex(m){if(!m._gt)m._gt=newTex();const el=m.el;
      if(m.kind==='image'){if(!m._gu){up(m._gt,el);m._gu=1}}else{
        // при воспроизведении — только по сигналу «новый кадр» (rVFC); иначе — по смене времени
        const rv=el._mt!=null&&playing&&!exporting&&performance.now()-el._mtAt<150,  // rVFC жив — грузим только новые кадры; молчит (бывает на iPhone) — по времени
          sig=rv?'':el.currentTime+'|'+el.readyState+'|'+el.videoWidth;
        if(el.readyState>=2&&(rv?(el._fresh||m._ge!==el):(sig!==m._gs||m._ge!==el))){try{up(m._gt,el);m._gs=sig;m._ge=el;el._fresh=false}catch(e){}}}return m._gt},
    canvasTex(c){const t=newTex();up(t,c);return t},
    scratch(w,h){if(scr.width!==w||scr.height!==h){scr.width=w;scr.height=h}else sg.clearRect(0,0,w,h);return sg},
    scratchTex(){if(!scrT)scrT=newTex();up(scrT,scr);return scrT},
    del(t){gl.deleteTexture(t)},
    layer(o){const [x,y,w,h]=[o.x,o.y,o.w,o.h],M=o.M,[u0,v0,u1,v1]=o.uv;const P=(px,py)=>[M[0]*px+M[2]*py+M[4],M[1]*px+M[3]*py+M[5]];
      const a=P(x,y),b=P(x+w,y),c=P(x,y+h),d=P(x+w,y+h);const data=new Float32Array([a[0],a[1],u0,v0,b[0],b[1],u1,v0,c[0],c[1],u0,v1,d[0],d[1],u1,v1]);
      const mode=o.mode||0,fx=o.fx,P_=fx?fxP:layerP;gl.useProgram(P_.p);gl.uniform2f(P_.u.uRes,W,H);gl.uniform1i(P_.u.uTex,0);bindTex(o.tex);
      if(fx){gl.uniform1f(fxP.u.uClipT,fx.clip?CLIPN[fx.clip[0]]||0:0);gl.uniform1f(fxP.u.uClipV,fx.clip?fx.clip[1]:1);gl.uniform1f(fxP.u.uBlur,fx.blur||0);gl.uniform2f(fxP.u.uSz,fx.sz[0],fx.sz[1]);gl.uniform2f(fxP.u.uBox,fx.box[0],fx.box[1])}
      if(!mode){gl.bindFramebuffer(gl.FRAMEBUFFER,F[cur]);gl.viewport(0,0,W,H);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.uniform1f(P_.u.uA,o.a);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STREAM_DRAW);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);return}
      // режим смешивания: слой → отдельная текстура → шейдер APK смешивает её со сценой
      gl.bindFramebuffer(gl.FRAMEBUFFER,F[2]);gl.viewport(0,0,W,H);gl.disable(gl.BLEND);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.uniform1f(P_.u.uA,1);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STREAM_DRAW);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      gl.disable(gl.BLEND);const nx=1-cur;gl.bindFramebuffer(gl.FRAMEBUFFER,F[nx]);gl.useProgram(blendP.p);bindTex(T[2],0);bindTex(T[cur],1);gl.uniform1i(blendP.u.uSrc,0);gl.uniform1i(blendP.u.uDst,1);gl.uniform1f(blendP.u.uOpacity,o.a);gl.uniform1f(blendP.u.uBlackBackdrop,0);gl.uniform1i(blendP.u.uMode,mode);fs();cur=nx;bindTex(null,1);gl.activeTexture(gl.TEXTURE0)},
    end(){gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,W,H);gl.disable(gl.BLEND);gl.useProgram(copyP.p);bindTex(T[cur]);gl.uniform1i(copyP.u.uTex,0);fs()}};
  return api}catch(e){console.warn('WebGL off:',e);return off()}})();
function drawMainGL(t){const a=seq().find(o=>t>=o.start&&t<o.end);if(!a)return;const c=a.c,m=media[c.src],[sw,sh]=srcSize(m,c.crop),W=cv.width,H=cv.height;if(!sw||!sh||!ready(m))return;
  const k=c.fit==='cover'?Math.max(W/sw,H/sh):Math.min(W/sw,H/sh),dw=sw*k,dh=sh*k;let M=[1,0,0,1,W/2,H/2];
  if(c.stab?.pts?.length){const s=stabAt(c,t-a.start);M=mScale(M,s.z,s.z);M=mTr(M,s.dx*W,s.dy*H)}
  M=mScale(M,c.flipH?-1:1,c.flipV?-1:1);GL.layer({tex:GL.mediaTex(m),M,x:-dw/2,y:-dh/2,w:dw,h:dh,uv:cropUV(c.crop),a:fade(t,a.start,a.end-a.start,c.fadeIn,c.fadeOut),mode:0})}

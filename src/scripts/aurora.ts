// Procedural aurora (simplex noise curtain) adapted from the nestjs.com hero on 21st.dev Sites.
// Pauses when off screen; draws a single still frame when the user prefers reduced motion.
const FRAG = `precision highp float;
uniform vec2 resolution;uniform vec2 mouse;uniform float time;uniform float narrow;uniform vec3 cA;uniform vec3 cB;uniform vec3 cN;uniform vec3 cC;uniform vec3 cG;uniform float punch;
vec3 permute(vec3 x){return mod(((x*34.)+1.)*x,289.);}
float noise(vec2 v){
 const vec4 C=vec4(.211324865405187,.366025403784439,-.577350269189626,.024390243902439);
 vec2 i=floor(v+dot(v,C.yy)),x0=v-i+dot(i,C.xx);vec2 i1=x0.x>x0.y?vec2(1,0):vec2(0,1);
 vec4 x12=x0.xyxy+C.xxzz;x12.xy-=i1;i=mod(i,289.);
 vec3 p=permute(permute(i.y+vec3(0,i1.y,1))+i.x+vec3(0,i1.x,1));
 vec3 m=max(.5-vec3(dot(x0,x0),dot(x12.xy,x12.xy),dot(x12.zw,x12.zw)),0.);m=m*m;m=m*m;
 vec3 x=2.*fract(p*C.www)-1.,h=abs(x)-.5,ox=floor(x+.5),a=x-ox;m*=1.79284291400159-.85373472095314*(a*a+h*h);
 return 130.*dot(m,vec3(a.x*x0.x+h.x*x0.y,a.y*x12.x+h.y*x12.y,a.z*x12.z+h.z*x12.w));
}
void main(){vec2 uv=gl_FragCoord.xy/resolution;
 vec3 a=cA,b=mix(cB,cN,narrow),c=cC;
 float side=abs(uv.x-.5)*2.;side=mix(side,side*side,punch);
 vec3 ramp=mix(b,uv.x<.5?a:c,side);
 float height=exp(noise(vec2(uv.x*2.+time*.1,time*.25))*.5);
 float intensity=.6*(uv.y*3.5-height+.2);
 float alpha=smoothstep(-.05,.45,intensity);
 float glow=1.-smoothstep(0.,.6,distance(uv,mouse));
 gl_FragColor=vec4(mix(intensity*ramp*mix(1.,clamp(intensity,0.,1.),punch),cG,glow*.3)*max(alpha,glow*.5),max(alpha,glow*.5));
}`;

type Rgb = [number, number, number];
const RED: Rgb[] = [[120, 15, 32], [5, 3, 3], [81, 7, 18], [90, 11, 24], [224, 35, 78]];
const BLUE: Rgb[] = [[24, 96, 255], [2, 3, 8], [14, 62, 210], [18, 80, 235], [42, 171, 238]];
// Landing themes (html[data-theme]) give the aurora their own colours: --aurora for the page, --aurora-tone for the brighter promo card
const palette = (tone: boolean): Rgb[] => {
  if (!document.documentElement.dataset.theme) return tone ? BLUE : RED;
  const css = getComputedStyle(document.documentElement);
  const rgb = (name: string) => css.getPropertyValue(name).split(',').map(Number) as Rgb;
  const times = (c: Rgb, k: number) => c.map((v) => v * k) as Rgb;
  const base = rgb(tone ? '--aurora-tone' : '--aurora');
  return [base, times(base, 0.04), times(base, css.getPropertyValue('--aurora-punch') ? 0.1 : 0.68), times(base, 0.75), rgb('--accent-rgb')];
};

export function aurora(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return;
  const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const uRes = u('resolution'), uMouse = u('mouse'), uTime = u('time'), uNarrow = u('narrow');
  const uCol = ['cA', 'cB', 'cN', 'cC', 'cG'].map(u), uPunch = u('punch');
  const paint = (p: Rgb[]) => p.forEach((c, i) => gl.uniform3f(uCol[i], c[0] / 255, c[1] / 255, c[2] / 255));
  // data-glow-rgb: a canvas with a colour of its own (the promotion order: the platform's); data-punch as --aurora-punch below
  // data-glow-narrow: only on phones and tablets, and brighter, as there is text and no picture over most of it
  // data-glow-boost: how much brighter than that (1 by default)
  const boost = Number(canvas.dataset.glowBoost ?? 1);
  const small = matchMedia('(max-width: 1023px)'), wide = 'glowNarrow' in canvas.dataset;
  const lit = () => !!canvas.dataset.glowRgb && (!wide || small.matches);
  const own = () => { if (!lit()) return palette(canvas.dataset.tone === 'blue'); const b = canvas.dataset.glowRgb!.split(',').map(Number) as Rgb, k = canvas.dataset.punch ? 0.05 : 0.16; return [0.36, 0.01, k, 0.28, 0.5].map((m) => b.map((v) => v * m * boost * (wide ? 1.7 : 1)) as Rgb); };
  const punch = () => (lit() ? Number(canvas.dataset.punch ?? 0) : Number(getComputedStyle(document.documentElement).getPropertyValue('--aurora-punch')) || 0);
  let colours = own();
  paint(colours);
  // yellow turns to swamp green in the half-tones: the acid theme stays bright at the edges and fades to black under the text (--aurora-punch: 1)
  gl.uniform1f(uPunch, punch());
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const target = [-2, -2], cur = [-2, -2];
  let raf = 0, visible = false, turn = 0;
  // soft gradient: half resolution is enough; phones get a third and 30 fps, which looks the same and costs ~3x less
  const coarse = matchMedia('(pointer: coarse)').matches;
  const scale = coarse ? 0.35 : Math.min(devicePixelRatio, 1.5) * 0.5;
  let lastDraw = 0;
  const resize = () => {
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(r.width * scale)); canvas.height = Math.max(1, Math.round(r.height * scale));
    gl.viewport(0, 0, canvas.width, canvas.height);
    if (still || !visible) draw(4000);
  };
  const draw = (t: number) => {
    cur[0] += (target[0] - cur[0]) * 0.08; cur[1] += (target[1] - cur[1]) * 0.08;
    gl.uniform2f(uRes, canvas.width, canvas.height); gl.uniform2f(uMouse, cur[0], cur[1]);
    gl.uniform1f(uTime, t * 0.001); gl.uniform1f(uNarrow, innerWidth <= 1024 ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const loop = (t: number) => { if (!coarse || t - lastDraw > 32) { draw(t); lastDraw = t; } raf = requestAnimationFrame(loop); };
  new ResizeObserver(resize).observe(canvas);
  // the colour changed: the light flows into the new one in half a second
  canvas.addEventListener('repaint', () => {
    const from = colours, to = own(), p0 = gl.getUniform(prog, uPunch!) as number, p1 = punch(), t0 = performance.now(), id = ++turn;
    const step = (now: number) => {
      if (id !== turn) return;
      const k = still ? 1 : Math.min(1, Math.max(0, (now - t0) / 500));
      colours = from.map((c, i) => c.map((v, j) => v + (to[i][j] - v) * k) as Rgb);
      paint(colours); gl.uniform1f(uPunch, p0 + (p1 - p0) * k);
      if (still || !visible) draw(4000);
      if (k < 1) requestAnimationFrame(step);
    };
    step(t0);
  });
  if (wide) small.addEventListener('change', () => canvas.dispatchEvent(new Event('repaint')));
  if (!still) {
    if (!coarse) addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); target[0] = (e.clientX - r.left) / r.width; target[1] = 1 - (e.clientY - r.top) / r.height; }, { passive: true });
    new IntersectionObserver(([en]) => {
      visible = en.isIntersecting; cancelAnimationFrame(raf);
      if (visible) raf = requestAnimationFrame(loop);
    }).observe(canvas);
  }
  resize();
}

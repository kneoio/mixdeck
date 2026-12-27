<template>
  <canvas v-show="supported" ref="canvas" class="mix-background" aria-hidden="true" />
  <div v-show="supported" class="mix-line" aria-hidden="true" />
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

const emit = defineEmits<{ unsupported: [] }>()
const canvas = ref<HTMLCanvasElement>()
const supported = ref(true)
let frame = 0
let cleanup = () => {}

const V: Record<string, { bpm: number; amp: number; chaos: number; c: string[] }> = {Neon:{bpm:112,amp:1,chaos:.5,c:['#ff2d95','#8b5cff','#22e0ff','#ff8a2a','#4d6bff']},
Chill:{bpm:76,amp:.6,chaos:.2,c:['#37e6c4','#2b8cff','#8af0ff','#6f7bff','#b6ffd9']},
Drive:{bpm:138,amp:1.35,chaos:1,c:['#ff3b30','#ff9f0a','#ffd60a','#ff375f','#ff6a00']},
Dream:{bpm:90,amp:.85,chaos:.35,c:['#c58cff','#ff9ad5','#8fb4ff','#f5d0ff','#7c5cff']}};
const VS=`attribute vec4 a;attribute float kind;
uniform float lp,beat,amp,chaos,asp,px;uniform vec2 m;uniform vec3 col[5];
varying vec3 vc;varying float va;
void main(){
 float T=lp*6.2831853,lane=a.y,r1=a.z,r2=a.w,an=r2*6.2831,size=1.6+2.2*r1*r1,al=.5;
 int L=int(lane);vec3 p,k=col[0];
 for(int i=0;i<5;i++) if(i==L) k=col[i];
 if(kind<.5){
  float u=fract(a.x+lp*(1.+step(2.5,lane)));float x=u*3.2-1.6;
  float spread=sqrt(r1)*(r2>.5?1.:.4);
  if(x<0.){
   float q=smoothstep(0.,1.45,-x);
   float y=(lane-2.)*.34*q+sin(x*4.+T*(2.+floor(lane*.5))+lane*1.7)*.13*q*(.5+amp*.5);
   float z=cos(x*3.+T*2.+lane*2.3)*.45*q;
   p=vec3(x,y,z)+vec3(0.,sin(an),cos(an))*spread*(.015+.05*q*chaos+.02);
   al=.55*smoothstep(1.6,1.2,-x);
  }else{
   float q=smoothstep(0.,.45,x);
   float ph=x*5.5-T*6.+lane*1.2566;
   float wave=sin(x*17.-T*18.+lane)*.03*beat*amp;
   float rad=(.07+.2*amp*q*(.7+.3*sin(x*3.-T*3.)))*(1.+.1*beat)*q+.02;
   p=vec3(x,sin(ph)*rad+wave,cos(ph)*rad)+vec3(0.,sin(an),cos(an))*spread*(.018+.03*chaos*x);
   al=.6*smoothstep(1.6,1.1,x);
  }
 }else if(kind<1.5){
  float th=a.x*6.2831+T*(1.+floor(r1*2.)),ph=acos(2.*r2-1.);
  float n=sin(3.*th+T*5.)*sin(4.*ph-T*4.)+sin(7.*ph+T*8.)*.4*chaos;
  float rad=.23*(1.+.17*n*amp+.08*beat)*(r1>.92?1.+fract(r1*37.+lp*6.)*.8:1.);
  p=rad*vec3(sin(ph)*cos(th),cos(ph),sin(ph)*sin(th));
  al=.3*(r1>.92?1.-fract(r1*37.+lp*6.):1.);
 }else if(kind<2.5){
  float ring=floor(a.x*3.),f=fract(lp*3.+ring/3.);
  float th=r2*6.2831,rad=.25+f*.75;
  p=vec3(cos(th)*rad,sin(th)*rad*.28,sin(th)*rad);p.y+=sin(th*6.+T*5.)*.02*amp;
  al=.22*(1.-f)*(1.-f);size=1.4;
 }else{
  p=vec3(a.x*5.-2.5,r1*3.-1.5,r2*3.-1.5);p.x+=sin(T+a.x*40.)*.06;
  al=.16+.14*sin(T*5.+a.x*90.);size=1.3;k=vec3(.55,.62,.9);
 }
 float ay=m.x*.45+sin(T)*.22,ax=m.y*.3+.16;
 p.xz=mat2(cos(ay),sin(ay),-sin(ay),cos(ay))*p.xz;
 p.yz=mat2(cos(ax),sin(ax),-sin(ax),cos(ax))*p.yz;
 float w=1./(1.+p.z*.38);float s=min(asp/1.5,1.)*1.0;
 gl_Position=vec4(p.x*w*s/min(asp,1.6)*1.05,p.y*w*s*(asp<1.6?asp/min(asp,1.6):asp/1.6),0.,1.);
 gl_Position.x+=.52*(1.-smoothstep(.6,1.,asp))*smoothstep(-1.1,-.3,gl_Position.x);
 gl_PointSize=size*mix(.55,1.,smoothstep(.5,1.,asp))*px*w*(1.+.12*beat);
 vc=k;va=mix(.45,1.,smoothstep(.5,1.,asp))*al*(.55+.45*w);
}`;
const FS=`precision mediump float;varying vec3 vc;varying float va;
void main(){float d=length(gl_PointCoord-.5)*2.;float g=max(0.,1.-d);gl_FragColor=vec4((vc*g+vec3(pow(g,5.))*.55)*va,1.);}`;
const rgb = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255)

function start(c: HTMLCanvasElement): boolean {
  const gl = c.getContext('webgl', { antialias: false, alpha: false })
  if (!gl) return false
  const pg = gl.createProgram()!
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as const) {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    gl.attachShader(pg, s)
  }
  gl.linkProgram(pg)
  if (!gl.getProgramParameter(pg, gl.LINK_STATUS)) return false
  gl.useProgram(pg)

  const counts = [60000, 16000, 2400, 900]
  const total = counts.reduce((s, n) => s + n)
  const data = new Float32Array(total * 5)
  let i = 0
  counts.forEach((n, kind) => {
    for (let j = 0; j < n; j++, i++) data.set([Math.random(), j % 5, Math.random(), Math.random(), kind], i * 5)
  })
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
  for (const [name, size, offset] of [['a', 4, 0], ['kind', 1, 16]] as const) {
    const l = gl.getAttribLocation(pg, name)
    gl.enableVertexAttribArray(l)
    gl.vertexAttribPointer(l, size, gl.FLOAT, false, 20, offset)
  }
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE)
  gl.clearColor(0.02, 0.02, 0.04, 1)

  const u = (n: string) => gl.getUniformLocation(pg, n)
  const U = { lp: u('lp'), beat: u('beat'), amp: u('amp'), chaos: u('chaos'), asp: u('asp'), px: u('px'), m: u('m'), col: u('col') }
  const names = Object.keys(V)
  const first = V[names[0]!]!
  const now = { bpm: first.bpm, amp: first.amp, chaos: first.chaos, col: first.c.flatMap(rgb) }
  const m: [number, number] = [0, 0]
  const target: [number, number] = [0, 0]
  const onMove = (e: PointerEvent) => {
    target[0] = (e.clientX / innerWidth) * 2 - 1
    target[1] = (e.clientY / innerHeight) * 2 - 1
  }
  addEventListener('pointermove', onMove)

  let last = 0
  let loop = 0
  let age = 0
  let vibe = 0
  const draw = (ms: number) => {
    const dt = Math.min(0.05, (ms - last) / 1000 || 0)
    last = ms
    const r = Math.min(2, devicePixelRatio || 1)
    const w = (c.clientWidth * r) | 0
    const h = (c.clientHeight * r) | 0
    if (c.width !== w || c.height !== h) {
      c.width = w
      c.height = h
      gl.viewport(0, 0, w, h)
    }
    age += dt
    if (age > 16) {
      age = 0
      vibe = (vibe + 1) % names.length
    }
    const next = V[names[vibe]!]!
    const e = 1 - Math.exp(-dt * 0.6)
    now.bpm += (next.bpm - now.bpm) * e
    now.amp += (next.amp - now.amp) * e
    now.chaos += (next.chaos - now.chaos) * e
    next.c.flatMap(rgb).forEach((v, j) => (now.col[j] = now.col[j]! + (v - now.col[j]!) * e))
    m[0] += (target[0] - m[0]) * e
    m[1] += (target[1] - m[1]) * e
    loop = (loop + (dt * now.bpm) / 112 / 16) % 1
    gl.uniform1f(U.lp, loop)
    gl.uniform1f(U.beat, 0.5 - 0.5 * Math.cos(loop * 16 * 2 * Math.PI))
    gl.uniform1f(U.amp, now.amp)
    gl.uniform1f(U.chaos, now.chaos)
    gl.uniform1f(U.asp, w / h)
    gl.uniform1f(U.px, Math.max(1, h / 600))
    gl.uniform2f(U.m, m[0], m[1])
    gl.uniform3fv(U.col, now.col)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.POINTS, 0, total)
    frame = requestAnimationFrame(draw)
  }
  frame = requestAnimationFrame(draw)

  cleanup = () => {
    cancelAnimationFrame(frame)
    removeEventListener('pointermove', onMove)
    gl.deleteBuffer(buffer)
    gl.deleteProgram(pg)
  }
  return true
}

onMounted(() => {
  supported.value = start(canvas.value!)
  if (!supported.value) emit('unsupported')
})

onBeforeUnmount(() => cleanup())
</script>

<style scoped>
.mix-background {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  pointer-events: none;
}

.mix-line {
  position: fixed;
  left: 50%;
  top: 25%;
  width: 1px;
  height: 50%;
  background: linear-gradient(transparent, rgba(170, 170, 170, 0.35) 30%, rgba(170, 170, 170, 0.35) 70%, transparent);
  pointer-events: none;
}

@media (max-width: 480px) {
  .mix-line {
    left: 76%;
  }
}
</style>

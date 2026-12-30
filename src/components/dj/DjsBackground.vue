<template>
  <canvas ref="canvas" class="djs-background" aria-hidden="true" />
</template>

<script setup lang="ts">
// The homepage's "Mix" for the directory: one stream of light per DJ, in black and white.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps<{ colors: string[]; focus?: string }>()
const canvas = ref<HTMLCanvasElement>()
let cleanup = () => {}
let recolor = () => {}

const VS = `attribute vec4 a;attribute vec3 col;
uniform float t,asp,px,amt;uniform vec3 focus;
varying vec3 vc;varying float va;
void main(){
 float lane=a.y,r1=a.z,r2=a.w;
 float u=fract(a.x+t*(.018+.022*fract(lane*7.31)));
 float x=u*2.4-1.2;
 float knot=smoothstep(0.,.85,abs(x-(asp<1.?.45:.3)));
 float y=(lane-.5)*1.9*knot
   +sin(x*3.+t*.7+lane*19.)*.11*(.3+knot)
   +sin(x*7.-t*1.3+lane*6.2831)*.2*(1.-knot*.7);
 float spread=(r1-.5)*(r2>.92?.16:.025);
 float beat=.5-.5*cos(t*11.7);
 gl_Position=vec4(x,(y+spread)*(asp<1.?.62:.8)+.12,0.,1.);
 gl_PointSize=(2.+5.*r1*r1*r1)*px*(1.+.18*beat*(1.-knot));
 vc=mix(col,focus,amt*.88);
 va=(.22+.35*r2)*smoothstep(1.2,.95,abs(x));
}`
const FS = `precision mediump float;varying vec3 vc;varying float va;
void main(){float d=length(gl_PointCoord-.5)*2.;float g=max(0.,1.-d);gl_FragColor=vec4((vec3(dot(vc,vec3(.299,.587,.114)))*g+vec3(pow(g,5.))*.35)*va,1.);}`
const rgb = (h: string) => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16) / 255)

function start(c: HTMLCanvasElement) {
  const gl = c.getContext('webgl', { antialias: false, alpha: false })
  if (!gl) return
  const pg = gl.createProgram()!
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as const) {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    gl.attachShader(pg, s)
  }
  gl.linkProgram(pg)
  if (!gl.getProgramParameter(pg, gl.LINK_STATUS)) return
  gl.useProgram(pg)

  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  for (const [name, size, offset] of [['a', 4, 0], ['col', 3, 16]] as const) {
    const l = gl.getAttribLocation(pg, name)
    gl.enableVertexAttribArray(l)
    gl.vertexAttribPointer(l, size, gl.FLOAT, false, 28, offset)
  }
  let total = 0
  recolor = () => {
    const lanes = props.colors.length
    const each = lanes ? Math.ceil(16000 / lanes) : 0
    total = each * lanes
    const data = new Float32Array(total * 7)
    props.colors.forEach((color, lane) => {
      const own = rgb(color)
      for (let j = 0; j < each; j++) {
        data.set([Math.random(), (lane + 0.5) / lanes, Math.random(), Math.random(), ...own], (lane * each + j) * 7)
      }
    })
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
  }
  recolor()

  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE)
  gl.clearColor(0.02, 0.02, 0.02, 1)
  const u = (n: string) => gl.getUniformLocation(pg, n)
  const U = { t: u('t'), asp: u('asp'), px: u('px'), amt: u('amt'), focus: u('focus') }
  const still = window.matchMedia('(prefers-reduced-motion: reduce)')
  const focus = [1, 1, 1]
  let amt = 0
  let t = 20
  let last = 0
  let frame = 0
  const draw = (ms: number) => {
    const dt = Math.min(0.05, (ms - last) / 1000 || 0)
    last = ms
    if (!still.matches) t += dt
    const e = 1 - Math.exp(-dt * 4)
    if (props.focus) rgb(props.focus).forEach((v, i) => (focus[i] = focus[i]! + (v - focus[i]!) * e))
    amt += ((props.focus ? 1 : 0) - amt) * e
    const r = Math.min(1.5, devicePixelRatio || 1)
    const w = (c.clientWidth * r) | 0
    const h = (c.clientHeight * r) | 0
    if (c.width !== w || c.height !== h) {
      c.width = w
      c.height = h
      gl.viewport(0, 0, w, h)
    }
    gl.uniform1f(U.t, t)
    gl.uniform1f(U.asp, w / h)
    gl.uniform1f(U.px, Math.max(1, r))
    gl.uniform1f(U.amt, amt)
    gl.uniform3fv(U.focus, focus)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.POINTS, 0, total)
    frame = requestAnimationFrame(draw)
  }
  frame = requestAnimationFrame(draw)

  cleanup = () => {
    cancelAnimationFrame(frame)
    gl.deleteBuffer(buffer)
    gl.deleteProgram(pg)
  }
}

watch(() => props.colors, () => recolor())
onMounted(() => start(canvas.value!))
onBeforeUnmount(() => cleanup())
</script>

<style scoped>
.djs-background { position: fixed; inset: 0; width: 100%; height: 100%; display: block; pointer-events: none; }
</style>

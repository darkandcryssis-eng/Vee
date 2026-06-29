import { useEffect, useRef } from 'react'
import { Camera, Geometry, Mesh, Program, Renderer, Transform } from 'ogl'

/**
 * Кинематографичный фон в духе Shopify Editions: облако точек («point cloud»),
 * сквозь которое медленно летит камера, с объёмным свечением, реакцией на
 * скролл и касание. Лёгкая адаптация под Telegram-webview: тиры устройств,
 * кламп DPR, уважение prefers-reduced-motion. Никаких тяжёлых ассетов —
 * геометрия генерируется на лету.
 */

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '').padEnd(6, 'f').slice(0, 6)
  return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255]
}

const vertex = `
attribute vec3 position;
attribute vec3 aColor;
attribute float aSize;
attribute float aSeed;

uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
uniform float uTime;
uniform float uScroll;
uniform vec2 uPointer;
uniform float uDepth;
uniform float uSize;
uniform float uDpr;
uniform float uMotion;

varying float vFade;
varying vec3 vColor;

void main() {
  vec3 p = position;

  // Полёт камеры сквозь облако: непрерывный сдвиг по глубине + скролл.
  float travel = uTime * 0.55 * uMotion + uScroll * 9.0;
  float z = mod(p.z + travel, uDepth) - uDepth; // (-uDepth .. 0), точки перед камерой

  // Лёгкий дрейф (атмосфера).
  p.x += sin(uTime * 0.3 + aSeed * 6.2831) * 0.18 * uMotion;
  p.y += cos(uTime * 0.27 + aSeed * 6.2831) * 0.18 * uMotion;

  // «Флюид»: отталкивание точек от курсора/касания.
  vec2 dir = p.xy - uPointer * 4.2;
  float d = length(dir);
  p.xy += normalize(dir + 0.0001) * exp(-d * d * 0.22) * 0.7 * uMotion;

  vec4 mv = modelViewMatrix * vec4(p.xy, z, 1.0);
  gl_Position = projectionMatrix * mv;

  gl_PointSize = uSize * aSize * uDpr * (1.0 / max(0.25, -mv.z));

  float nearF = smoothstep(0.0, 7.0, -z);                 // плавный вход из глубины
  float farF = 1.0 - smoothstep(uDepth - 12.0, uDepth, -z); // затухание вдали
  vFade = nearF * farF;
  vColor = aColor;
}
`

const fragment = `
precision highp float;
varying float vFade;
varying vec3 vColor;
uniform float uOpacity;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c);
  float a = smoothstep(0.5, 0.0, r);
  a *= a;
  gl_FragColor = vec4(vColor, a * vFade * uOpacity);
}
`

export default function EditionsBackground({ accent = '#ba6a87' }: { accent?: string }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = ref.current
    if (!container) return undefined

    const reduceMotion =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const coarse = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
    const w = window.innerWidth

    // Тиры устройств (как у Editions): мобайл урезаем агрессивно по памяти.
    let count = 16000
    let dprCap = 2
    if (coarse || w < 768) {
      count = 5000
      dprCap = 1.5
    }
    if (w < 380) {
      count = 2800
      dprCap = 1.3
    }

    let renderer: Renderer
    try {
      renderer = new Renderer({ alpha: true, premultipliedAlpha: false, antialias: false, dpr: Math.min(window.devicePixelRatio || 1, dprCap) })
    } catch {
      return undefined // нет WebGL — фон просто не появится (Tier 0)
    }
    const gl = renderer.gl
    gl.clearColor(0, 0, 0, 0)

    const camera = new Camera(gl, { fov: 50 })
    camera.position.set(0, 0, 0)
    const scene = new Transform()

    const depth = 60
    const accentRgb = hexToRgb(accent)
    const positions = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)
    const sizes = new Float32Array(count)
    const seeds = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const spread = 9
      positions[i * 3 + 0] = (Math.random() * 2 - 1) * spread
      positions[i * 3 + 1] = (Math.random() * 2 - 1) * spread
      positions[i * 3 + 2] = Math.random() * depth
      // Большинство — холодный свет, часть — акцент (роза), редко — ярче.
      const t = Math.random()
      const tint = t > 0.78 ? accentRgb : [0.86, 0.88, 0.95]
      const lum = 0.55 + Math.random() * 0.45
      colors[i * 3 + 0] = tint[0] * lum
      colors[i * 3 + 1] = tint[1] * lum
      colors[i * 3 + 2] = tint[2] * lum
      sizes[i] = 0.6 + Math.random() * 1.8
      seeds[i] = Math.random()
    }

    const geometry = new Geometry(gl, {
      position: { size: 3, data: positions },
      aColor: { size: 3, data: colors },
      aSize: { size: 1, data: sizes },
      aSeed: { size: 1, data: seeds },
    })

    const program = new Program(gl, {
      vertex,
      fragment,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uScroll: { value: 0 },
        uPointer: { value: [0, 0] },
        uDepth: { value: depth },
        uSize: { value: 26 },
        uDpr: { value: Math.min(window.devicePixelRatio || 1, dprCap) },
        uMotion: { value: reduceMotion ? 0 : 1 },
        uOpacity: { value: 0.55 },
      },
    })
    // Аддитивное смешение → точки светятся.
    program.setBlendFunc(gl.SRC_ALPHA, gl.ONE)

    const mesh = new Mesh(gl, { geometry, program, mode: gl.POINTS })
    mesh.setParent(scene)

    container.appendChild(gl.canvas)

    function resize() {
      const cw = container!.offsetWidth || window.innerWidth
      const ch = container!.offsetHeight || window.innerHeight
      renderer.setSize(cw, ch)
      camera.perspective({ aspect: cw / Math.max(1, ch) })
    }
    const ro = new ResizeObserver(resize)
    ro.observe(container)
    resize()

    // ---- Курсор / касание ----
    const target = [0, 0]
    const cur = [0, 0]
    const onPointer = (e: PointerEvent) => {
      target[0] = (e.clientX / window.innerWidth) * 2 - 1
      target[1] = -((e.clientY / window.innerHeight) * 2 - 1)
    }
    if (!reduceMotion) window.addEventListener('pointermove', onPointer, { passive: true })

    // ---- Скролл (контейнер ленты или окно) ----
    let scrollT = 0
    const scroller = document.querySelector('.app-body') as HTMLElement | null
    const readScroll = () => {
      const el = scroller
      const top = el ? el.scrollTop : window.scrollY
      const max = el ? Math.max(1, el.scrollHeight - el.clientHeight) : 1
      scrollT = el ? top / max : top * 0.0004
    }
    const scrollTargetEl: HTMLElement | Window = scroller ?? window
    scrollTargetEl.addEventListener('scroll', readScroll, { passive: true })
    readScroll()

    let raf = 0
    let smoothScroll = 0
    let lost = false
    const onLost = (e: Event) => {
      e.preventDefault()
      lost = true
    }
    gl.canvas.addEventListener('webglcontextlost', onLost, false)

    function frame(t: number) {
      raf = requestAnimationFrame(frame)
      if (lost) return
      const time = t * 0.001
      program.uniforms.uTime.value = time
      cur[0] += (target[0] - cur[0]) * 0.06
      cur[1] += (target[1] - cur[1]) * 0.06
      program.uniforms.uPointer.value = [cur[0], cur[1]]
      smoothScroll += (scrollT - smoothScroll) * 0.08
      program.uniforms.uScroll.value = smoothScroll

      // Параллакс камеры: лёгкий дрейф + увод за касанием — глубина «как в кино».
      const mo = reduceMotion ? 0 : 1
      camera.position.x = (cur[0] * 1.6 + Math.sin(time * 0.12) * 0.5) * mo
      camera.position.y = (cur[1] * 1.6 + Math.cos(time * 0.1) * 0.4) * mo
      camera.lookAt([0, 0, -28])

      renderer.render({ scene, camera })
    }
    raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      if (!reduceMotion) window.removeEventListener('pointermove', onPointer)
      scrollTargetEl.removeEventListener('scroll', readScroll)
      gl.canvas.removeEventListener('webglcontextlost', onLost)
      if (gl.canvas.parentNode === container) container.removeChild(gl.canvas)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }, [accent])

  return <div ref={ref} className="editions-bg" aria-hidden="true" />
}

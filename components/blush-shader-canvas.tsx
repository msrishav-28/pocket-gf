'use client'

import React, { useEffect, useRef, useState } from 'react'
import { getResolvedTheme, useResolvedTheme, type ResolvedTheme } from '@/lib/client/theme'

interface BlushShaderCanvasProps {
  fluidityMode: 'silk' | 'subtle' | 'still'
}

interface ShaderPalette {
  paper: readonly [number, number, number]
  silk: readonly [number, number, number]
  wash: readonly [number, number, number]
  ink: readonly [number, number, number]
}

const SHADER_PALETTES: Record<ResolvedTheme, ShaderPalette> = {
  light: {
    paper: [0.9882, 0.8824, 0.8902], // #fce1e3 Blush Paper
    silk: [0.996, 0.9255, 0.931],    // sunlit blush highlight
    wash: [0.9647, 0.8039, 0.8196],  // blush crease
    ink: [0.8588, 0.251, 0.3098],    // #db404f Coral Crimson
  },
  dark: {
    paper: [0.0549, 0.0902, 0.2118], // #0e1736 Midnight Crimson
    silk: [0.0941, 0.1412, 0.2824],  // #182448 raised silk wave
    wash: [0.0627, 0.102, 0.2196],   // #101a38 deep navy crease
    ink: [1.0, 0.5294, 0.5922],      // #ff8797 Luminous Rose Ink
  },
}

const VERTEX_SHADER = `
  attribute vec2 a_position;
  varying vec2 v_uv;
  void main() {
    v_uv = a_position * 0.5 + 0.5;
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`

// GLSL Fragment Shader: Living Blush Paper (#fce1e3) with Coral Crimson (#db404f) ink-wash currents & 300gsm cotton grain
const FRAGMENT_SHADER = `
  precision mediump float;
  varying vec2 v_uv;
  uniform float u_time;
  uniform vec2 u_resolution;
  uniform vec2 u_mouse;
  uniform float u_intensity;
  uniform vec3 u_paper;
  uniform vec3 u_silk;
  uniform vec3 u_wash;
  uniform vec3 u_ink;

  // Simplex-like 2D noise
  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec3 permute(vec3 x) { return mod289(((x*34.0)+1.0)*x); }

  float snoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439,
             -0.577350269189626, 0.024390243902439);
    vec2 i  = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1;
    i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0))
      + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
    m = m*m;
    m = m*m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
    vec3 g;
    g.x  = a0.x  * x0.x  + h.x  * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  // Fine cotton paper fiber hash
  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    vec2 aspect = vec2(u_resolution.x / max(u_resolution.y, 1.0), 1.0);
    vec2 uv = v_uv * aspect;
    vec2 mouseUv = u_mouse * aspect;

    float t = u_time * 0.18 * u_intensity;

    // Cursor fluid ripple
    float distToMouse = length(uv - mouseUv);
    float mouseBloom = smoothstep(0.62, 0.0, distToMouse) * u_intensity;

    // Layered domain-warped fluid silk
    float n1 = snoise(uv * 1.65 + vec2(t * 0.7, -t * 0.5));
    float n2 = snoise(uv * 2.9 - vec2(n1 * 0.55, t * 0.65) + mouseBloom * 0.35);
    float n3 = snoise(uv * 5.2 + vec2(n2 * 0.4, t * 0.3));

    float fluid = (n1 * 0.5 + n2 * 0.35 + n3 * 0.15);

    vec3 color = mix(u_paper, u_silk, smoothstep(-0.6, 0.7, fluid));
    color = mix(color, u_wash, smoothstep(0.15, 0.95, -fluid) * 0.55 * u_intensity);

    // Subtle plasmamorphic ink bloom around cursor and fluid crests
    float inkCrest = smoothstep(0.35, 0.95, fluid + mouseBloom * 0.65);
    color = mix(color, u_ink, inkCrest * 0.075 * u_intensity);

    // Microscopic 300gsm cotton paper fiber grain
    float fiber = (hash(gl_FragCoord.xy * 0.5) - 0.5) * 0.018;
    color += fiber;

    gl_FragColor = vec4(color, 1.0);
  }
`

export function BlushShaderCanvas({ fluidityMode }: BlushShaderCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const mouseRef = useRef<{ x: number; y: number; targetX: number; targetY: number }>({
    x: 0.5,
    y: 0.5,
    targetX: 0.5,
    targetY: 0.5,
  })
  const resolvedTheme = useResolvedTheme()
  const paletteRef = useRef<ShaderPalette>(SHADER_PALETTES[resolvedTheme])
  const redrawRef = useRef<(() => void) | null>(null)

  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false)
  const [webglUnavailable, setWebglUnavailable] = useState(false)
  const [restoreCount, setRestoreCount] = useState(0)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const syncPreference = () => setPrefersReducedMotion(mediaQuery.matches)
    syncPreference()

    mediaQuery.addEventListener('change', syncPreference)
    return () => {
      mediaQuery.removeEventListener('change', syncPreference)
    }
  }, [])

  const effectiveMode: 'silk' | 'subtle' | 'still' = prefersReducedMotion ? 'still' : fluidityMode

  useEffect(() => {
    paletteRef.current = SHADER_PALETTES[getResolvedTheme()]
    const canvas = canvasRef.current
    if (!canvas) return

    const gl = canvas.getContext('webgl', { alpha: false, antialias: false })
    if (!gl) {
      setWebglUnavailable(true)
      return
    }

    const compileShader = (type: number, source: string) => {
      const shader = gl.createShader(type)
      if (!shader) return null
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader)
        return null
      }
      return shader
    }

    const vs = compileShader(gl.VERTEX_SHADER, VERTEX_SHADER)
    const fs = compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER)
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs)
      if (fs) gl.deleteShader(fs)
      setWebglUnavailable(true)
      return
    }

    const program = gl.createProgram()
    if (!program) {
      gl.deleteShader(vs)
      gl.deleteShader(fs)
      setWebglUnavailable(true)
      return
    }

    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.detachShader(program, vs)
      gl.detachShader(program, fs)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
      gl.deleteProgram(program)
      setWebglUnavailable(true)
      return
    }

    const positionBuffer = gl.createBuffer()
    if (!positionBuffer) {
      gl.detachShader(program, vs)
      gl.detachShader(program, fs)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
      gl.deleteProgram(program)
      setWebglUnavailable(true)
      return
    }

    setWebglUnavailable(false)
    gl.useProgram(program)

    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    )

    const posLoc = gl.getAttribLocation(program, 'a_position')
    if (posLoc >= 0) {
      gl.enableVertexAttribArray(posLoc)
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0)
    }

    const timeLoc = gl.getUniformLocation(program, 'u_time')
    const resLoc = gl.getUniformLocation(program, 'u_resolution')
    const mouseLoc = gl.getUniformLocation(program, 'u_mouse')
    const intensityLoc = gl.getUniformLocation(program, 'u_intensity')
    const paperLoc = gl.getUniformLocation(program, 'u_paper')
    const silkLoc = gl.getUniformLocation(program, 'u_silk')
    const washLoc = gl.getUniformLocation(program, 'u_wash')
    const inkLoc = gl.getUniformLocation(program, 'u_ink')

    const startTime = performance.now()
    let rafId = 0
    let contextLost = false

    const drawFrame = (now: number) => {
      if (contextLost || gl.isContextLost()) return

      const elapsed = effectiveMode === 'still' ? 0 : (now - startTime) * 0.001
      if (effectiveMode === 'still') {
        mouseRef.current.x = 0.5
        mouseRef.current.y = 0.5
      } else {
        mouseRef.current.x += (mouseRef.current.targetX - mouseRef.current.x) * 0.06
        mouseRef.current.y += (mouseRef.current.targetY - mouseRef.current.y) * 0.06
      }

      const intensityValue =
        effectiveMode === 'silk' ? 1.25 : effectiveMode === 'subtle' ? 0.65 : 0.0
      const palette = paletteRef.current

      gl.uniform1f(timeLoc, elapsed)
      gl.uniform2f(resLoc, canvas.width, canvas.height)
      gl.uniform2f(mouseLoc, mouseRef.current.x, mouseRef.current.y)
      gl.uniform1f(intensityLoc, intensityValue)
      gl.uniform3f(paperLoc, palette.paper[0], palette.paper[1], palette.paper[2])
      gl.uniform3f(silkLoc, palette.silk[0], palette.silk[1], palette.silk[2])
      gl.uniform3f(washLoc, palette.wash[0], palette.wash[1], palette.wash[2])
      gl.uniform3f(inkLoc, palette.ink[0], palette.ink[1], palette.ink[2])

      gl.drawArrays(gl.TRIANGLES, 0, 6)
    }
    redrawRef.current = () => drawFrame(performance.now())

    const handleResize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr))
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr))
      if (!contextLost && !gl.isContextLost()) {
        gl.viewport(0, 0, canvas.width, canvas.height)
        // Always paint immediately after resizing so Still Cotton never clears to a black buffer
        drawFrame(performance.now())
      }
    }

    handleResize()
    window.addEventListener('resize', handleResize)

    const handlePointerMove = (e: PointerEvent) => {
      mouseRef.current.targetX = e.clientX / Math.max(window.innerWidth, 1)
      mouseRef.current.targetY = 1.0 - e.clientY / Math.max(window.innerHeight, 1)
    }
    if (effectiveMode !== 'still') {
      window.addEventListener('pointermove', handlePointerMove, { passive: true })
    }

    const handleContextLost = (event: Event) => {
      event.preventDefault()
      contextLost = true
      cancelAnimationFrame(rafId)
      setWebglUnavailable(true)
    }

    const handleContextRestored = () => {
      contextLost = false
      setWebglUnavailable(false)
      setRestoreCount((count) => count + 1)
    }

    canvas.addEventListener('webglcontextlost', handleContextLost)
    canvas.addEventListener('webglcontextrestored', handleContextRestored)

    const render = (now: number) => {
      drawFrame(now)
      if (effectiveMode !== 'still' && !contextLost) {
        rafId = requestAnimationFrame(render)
      }
    }

    if (effectiveMode === 'still') {
      drawFrame(performance.now())
    } else {
      rafId = requestAnimationFrame(render)
    }

    return () => {
      redrawRef.current = null
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', handleResize)
      if (effectiveMode !== 'still') {
        window.removeEventListener('pointermove', handlePointerMove)
      }
      canvas.removeEventListener('webglcontextlost', handleContextLost)
      canvas.removeEventListener('webglcontextrestored', handleContextRestored)

      if (!gl.isContextLost()) {
        if (posLoc >= 0) {
          gl.disableVertexAttribArray(posLoc)
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, null)
        gl.deleteBuffer(positionBuffer)
        gl.useProgram(null)
        gl.detachShader(program, vs)
        gl.detachShader(program, fs)
        gl.deleteShader(vs)
        gl.deleteShader(fs)
        gl.deleteProgram(program)
      }
    }
  }, [effectiveMode, restoreCount])

  useEffect(() => {
    paletteRef.current = SHADER_PALETTES[resolvedTheme]
    redrawRef.current?.()
  }, [resolvedTheme])

  return (
    <>
      {/* Cotton-paper CSS fallback (prevents any black flash before WebGL paints and on context loss) */}
      <div
        aria-hidden="true"
        data-paper-fallback={webglUnavailable ? 'true' : 'false'}
        className="paper-fallback-canvas pointer-events-none fixed inset-0 z-0 h-full w-full transition-colors duration-300"
      />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        data-fluidity-mode={effectiveMode}
        data-theme-mode={resolvedTheme}
        className={`pointer-events-none fixed inset-0 z-0 h-full w-full transition-opacity duration-200 ${
          webglUnavailable ? 'opacity-0' : 'opacity-100'
        }`}
      />
      {/* SVG Liquid Refraction Filter for Plasmamorphic Portrait Vessels */}
      <svg className="pointer-events-none fixed h-0 w-0" aria-hidden="true">
        <defs>
          <filter id="coral-liquid-refraction" x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.015 0.022"
              numOctaves="2"
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="6"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>
    </>
  )
}

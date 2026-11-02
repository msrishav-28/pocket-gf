'use client'

import React, { useEffect, useRef } from 'react'

interface BlushShaderCanvasProps {
  fluidityMode: 'silk' | 'subtle' | 'still'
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

    // Exact Anna Jóna Blush Paper palette (#fce1e3) & Coral Crimson (#db404f)
    vec3 blushPaper = vec3(0.9882, 0.8824, 0.8902);   // #fce1e3
    vec3 warmSilk   = vec3(0.9960, 0.9255, 0.9310);   // sunlit paper highlight
    vec3 roseWash   = vec3(0.9647, 0.8039, 0.8196);   // deeper blush crease
    vec3 coralInk   = vec3(0.8588, 0.2510, 0.3098);   // #db404f

    vec3 color = mix(blushPaper, warmSilk, smoothstep(-0.6, 0.7, fluid));
    color = mix(color, roseWash, smoothstep(0.15, 0.95, -fluid) * 0.55 * u_intensity);

    // Subtle plasmamorphic coral-ink bloom around cursor and fluid crests
    float inkCrest = smoothstep(0.35, 0.95, fluid + mouseBloom * 0.65);
    color = mix(color, coralInk, inkCrest * 0.075 * u_intensity);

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

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const gl = canvas.getContext('webgl', { alpha: false, antialias: false })
    if (!gl) return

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
    if (!vs || !fs) return

    const program = gl.createProgram()
    if (!program) return
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return

    gl.useProgram(program)

    const positionBuffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    )

    const posLoc = gl.getAttribLocation(program, 'a_position')
    gl.enableVertexAttribArray(posLoc)
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0)

    const timeLoc = gl.getUniformLocation(program, 'u_time')
    const resLoc = gl.getUniformLocation(program, 'u_resolution')
    const mouseLoc = gl.getUniformLocation(program, 'u_mouse')
    const intensityLoc = gl.getUniformLocation(program, 'u_intensity')

    const handleResize = () => {
      if (!canvas) return
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.floor(window.innerWidth * dpr)
      canvas.height = Math.floor(window.innerHeight * dpr)
      gl.viewport(0, 0, canvas.width, canvas.height)
    }

    handleResize()
    window.addEventListener('resize', handleResize)

    const handlePointerMove = (e: PointerEvent) => {
      mouseRef.current.targetX = e.clientX / Math.max(window.innerWidth, 1)
      mouseRef.current.targetY = 1.0 - e.clientY / Math.max(window.innerHeight, 1)
    }
    window.addEventListener('pointermove', handlePointerMove, { passive: true })

    let rafId = 0
    const startTime = performance.now()

    const render = (now: number) => {
      const elapsed = (now - startTime) * 0.001
      mouseRef.current.x += (mouseRef.current.targetX - mouseRef.current.x) * 0.06
      mouseRef.current.y += (mouseRef.current.targetY - mouseRef.current.y) * 0.06

      const intensityValue =
        fluidityMode === 'silk' ? 1.25 : fluidityMode === 'subtle' ? 0.65 : 0.0

      gl.uniform1f(timeLoc, elapsed)
      gl.uniform2f(resLoc, canvas.width, canvas.height)
      gl.uniform2f(mouseLoc, mouseRef.current.x, mouseRef.current.y)
      gl.uniform1f(intensityLoc, intensityValue)

      gl.drawArrays(gl.TRIANGLES, 0, 6)

      if (fluidityMode !== 'still') {
        rafId = requestAnimationFrame(render)
      }
    }

    rafId = requestAnimationFrame(render)

    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('pointermove', handlePointerMove)
    }
  }, [fluidityMode])

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 h-full w-full"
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

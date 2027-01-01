import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'

// Android adaptive DPR governor: targets 30–60 FPS without dropping visual clarity unnecessarily
export default function PerformanceManager({ onContextLost }: { onContextLost: () => void }) {
  const { gl, setDpr } = useThree()
  const frames = useRef(0)
  const spent = useRef(0)
  const curDpr = useRef(Math.min(2, window.devicePixelRatio || 1))

  useEffect(() => {
    const dom = gl.domElement
    const handleLost = (e: Event) => {
      e.preventDefault()
      onContextLost()
    }
    dom.addEventListener('webglcontextlost', handleLost)
    return () => dom.removeEventListener('webglcontextlost', handleLost)
  }, [gl, onContextLost])

  useFrame((_, delta) => {
    if (delta < 0.5) {
      spent.current += delta
      frames.current += 1
    }
    if (frames.current >= 45) {
      const avg = spent.current / frames.current
      if (avg > 0.032 && curDpr.current > 1.0) {
        curDpr.current = Math.max(1.0, Number((curDpr.current - 0.35).toFixed(2)))
        setDpr(curDpr.current)
      }
      frames.current = 0
      spent.current = 0
    }
  })

  return null
}
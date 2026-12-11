import React, { useState, useRef, useCallback, useEffect } from 'react'
import { cn } from '../../lib/utils'

interface ResizablePanelProps {
  direction: 'horizontal' | 'vertical'
  defaultSplit?: number
  minSize?: number
  children: [React.ReactNode, React.ReactNode]
  className?: string
  handleClassName?: string
}

export function ResizablePanel({
  direction,
  defaultSplit = 50,
  minSize = 100,
  children,
  className,
  handleClassName
}: ResizablePanelProps) {
  const [split, setSplit] = useState(defaultSplit)
  const containerRef = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)

  const isHorizontal = direction === 'horizontal'

  const onMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    dragging.current = true
    document.body.style.cursor = isHorizontal ? 'col-resize' : 'row-resize'
    document.body.style.userSelect = 'none'
  }, [isHorizontal])

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!dragging.current || !containerRef.current) return
      const rect = containerRef.current.getBoundingClientRect()
      const total = isHorizontal ? rect.width : rect.height
      const pos = isHorizontal ? e.clientX - rect.left : e.clientY - rect.top
      const minPct = (minSize / total) * 100
      const maxPct = 100 - minPct
      const pct = Math.max(minPct, Math.min(maxPct, (pos / total) * 100))
      setSplit(pct)
    }
    const onMouseUp = () => {
      if (dragging.current) {
        dragging.current = false
        document.body.style.cursor = ''
        document.body.style.userSelect = ''
      }
    }
    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)
    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [isHorizontal, minSize])

  return (
    <div
      ref={containerRef}
      className={cn(
        'flex overflow-hidden',
        isHorizontal ? 'flex-row' : 'flex-col',
        className
      )}
      style={{ height: '100%', width: '100%' }}
    >
      <div
        className="overflow-hidden flex flex-col"
        style={isHorizontal ? { width: `${split}%`, height: '100%' } : { height: `${split}%`, width: '100%' }}
      >
        {children[0]}
      </div>
      <div
        onMouseDown={onMouseDown}
        className={cn(
          'flex-shrink-0 bg-border hover:bg-accent transition-colors z-10',
          isHorizontal
            ? 'w-[3px] cursor-col-resize hover:w-[4px]'
            : 'h-[3px] cursor-row-resize hover:h-[4px]',
          handleClassName
        )}
      />
      <div
        className="overflow-hidden flex-1 flex flex-col"
        style={isHorizontal ? { height: '100%' } : { width: '100%' }}
      >
        {children[1]}
      </div>
    </div>
  )
}

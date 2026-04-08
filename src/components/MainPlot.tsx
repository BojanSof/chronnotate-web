import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import ReactECharts from 'echarts-for-react'
import type { EChartsOption } from 'echarts'
import { useAppStore } from '../store/useAppStore'
import { useChartState } from '../hooks/useChartState'

type ResizeEdge = 'start' | 'end'

interface DrawDraft {
  startX: number
  currentX: number
}

interface SegmentDragDraft {
  segmentId: string
  mode: 'move' | `resize-${ResizeEdge}`
  anchorTime: number
  originalStart: number
  originalEnd: number
}

interface PanDraft {
  startClientX: number
  startClientY: number
  initialRange: [number, number]
  initialYRange: [number, number]
}

const OVERLAY_TOP = 32
const OVERLAY_BOTTOM = 56

const clamp = (value: number, min: number, max: number): number => {
  return Math.min(max, Math.max(min, value))
}

const getRangeFromEvent = (
  eventData: unknown,
  domain: [number, number] | null,
): [number, number] | null => {
  if (!domain || typeof eventData !== 'object' || eventData === null) {
    return null
  }

  const withBatch = eventData as { batch?: Array<Record<string, unknown>> }
  const zoomPayload = withBatch.batch?.[0]
  if (!zoomPayload) {
    return null
  }

  // Ignore y-axis zoom updates; x-axis is the synchronized viewport state.
  if (zoomPayload.xAxisIndex === undefined && zoomPayload.yAxisIndex !== undefined) {
    return null
  }

  if (typeof zoomPayload.startValue === 'number' && typeof zoomPayload.endValue === 'number') {
    return [zoomPayload.startValue, zoomPayload.endValue]
  }

  if (typeof zoomPayload.start === 'number' && typeof zoomPayload.end === 'number') {
    const [domainStart, domainEnd] = domain
    const span = domainEnd - domainStart
    return [
      domainStart + (zoomPayload.start / 100) * span,
      domainStart + (zoomPayload.end / 100) * span,
    ]
  }

  return null
}

const segmentColor = (id: string, categoriesById: Map<string, { color: string }>): string => {
  return categoriesById.get(id)?.color ?? '#64748b'
}

const computeAutoYRange = (
  sensorData: Array<{ timestamp: number; values: Record<string, number | null> }>,
  selectedSignals: string[],
  xRange: [number, number] | null,
): [number, number] => {
  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY

  for (const point of sensorData) {
    if (xRange && (point.timestamp < xRange[0] || point.timestamp > xRange[1])) {
      continue
    }

    for (const signal of selectedSignals) {
      const value = point.values[signal]
      if (value === null || !Number.isFinite(value)) {
        continue
      }
      if (value < min) {
        min = value
      }
      if (value > max) {
        max = value
      }
    }
  }

  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return [-1, 1]
  }

  if (min === max) {
    const delta = Math.max(Math.abs(min) * 0.1, 1)
    return [min - delta, max + delta]
  }

  const pad = (max - min) * 0.08
  return [min - pad, max + pad]
}

export const MainPlot = memo(function MainPlot() {
  const {
    sensorData,
    selectedSignals,
    signalColors,
    labelSegments,
    labelCategories,
    activeCategoryId,
    addLabelSegment,
    updateLabelSegment,
    removeLabelSegment,
    labelMode,
    xRange,
    setXRange,
  } = useAppStore(
    useShallow((state) => ({
      sensorData: state.sensorData,
      selectedSignals: state.selectedSignals,
      signalColors: state.signalColors,
      labelSegments: state.labelSegments,
      labelCategories: state.labelCategories,
      activeCategoryId: state.activeCategoryId,
      addLabelSegment: state.addLabelSegment,
      updateLabelSegment: state.updateLabelSegment,
      removeLabelSegment: state.removeLabelSegment,
      labelMode: state.labelMode,
      xRange: state.xRange,
      setXRange: state.setXRange,
    })),
  )

  const containerRef = useRef<HTMLDivElement | null>(null)
  const { chartRef, timeToPixel, pixelToTime } = useChartState()

  const [drawDraft, setDrawDraft] = useState<DrawDraft | null>(null)
  const [segmentDragDraft, setSegmentDragDraft] = useState<SegmentDragDraft | null>(null)
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(null)
  const [isSpacePressed, setIsSpacePressed] = useState(false)
  const [isShiftPressed, setIsShiftPressed] = useState(false)
  const [panDraft, setPanDraft] = useState<PanDraft | null>(null)
  const [manualYRange, setManualYRange] = useState<[number, number] | null>(null)
  const [, setRenderSyncTick] = useState(0)

  const domain = useMemo<[number, number] | null>(() => {
    const first = sensorData[0]?.timestamp
    const last = sensorData[sensorData.length - 1]?.timestamp
    if (first === undefined || last === undefined) {
      return null
    }
    return [first, last]
  }, [sensorData])

  const categoriesById = useMemo(() => {
    return new Map(labelCategories.map((category) => [category.id, category]))
  }, [labelCategories])

  const autoYRange = useMemo(
    () => computeAutoYRange(sensorData, selectedSignals, xRange),
    [sensorData, selectedSignals, xRange],
  )
  const activeYRange = manualYRange ?? autoYRange

  const chartOption = useMemo(() => {
    if (sensorData.length === 0) {
      return {
        title: {
          text: 'Upload and parse a CSV to start labeling',
          left: 'center',
          top: 'middle',
          textStyle: { color: '#94a3b8', fontSize: 13, fontWeight: 500 },
        },
      } as EChartsOption
    }

    const series = selectedSignals.map((signal) => ({
      name: signal,
      type: 'line' as const,
      showSymbol: false,
      sampling: 'lttb' as const,
      lineStyle: { width: 1.4, color: signalColors[signal] ?? '#22d3ee' },
      data: sensorData.map((point) => [point.timestamp, point.values[signal]]),
    }))

    const markArea = labelSegments.map((segment) => [
      {
        xAxis: segment.start,
        itemStyle: {
          color: `${segmentColor(segment.labelId, categoriesById)}33`,
        },
      },
      {
        xAxis: segment.end,
      },
    ])

    const startPct = domain && xRange ? ((xRange[0] - domain[0]) / (domain[1] - domain[0] || 1)) * 100 : 0
    const endPct = domain && xRange ? ((xRange[1] - domain[0]) / (domain[1] - domain[0] || 1)) * 100 : 100

    return {
      animation: false,
      grid: { left: 48, right: 56, top: 26, bottom: 56 },
      tooltip: { trigger: 'axis' },
      legend: {
        top: 0,
        textStyle: { color: '#cbd5e1', fontSize: 10 },
      },
      xAxis: {
        type: 'value',
        axisLabel: { color: '#94a3b8' },
        axisLine: { lineStyle: { color: '#334155' } },
      },
      yAxis: {
        type: 'value',
        axisLabel: {
          color: '#94a3b8',
          formatter: (value: number) => {
            if (!Number.isFinite(value)) {
              return ''
            }
            const rounded = Math.round(value * 1000) / 1000
            return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(3).replace(/\.?0+$/, '')
          },
        },
        splitLine: { lineStyle: { color: '#1f2937' } },
        min: activeYRange[0],
        max: activeYRange[1],
      },
      dataZoom: [
        {
          type: 'inside',
          xAxisIndex: 0,
          start: startPct,
          end: endPct,
          moveOnMouseMove: true,
          moveOnMouseWheel: false,
          zoomOnMouseWheel: false,
          preventDefaultMouseMove: false,
        },
        {
          type: 'slider',
          xAxisIndex: 0,
          start: startPct,
          end: endPct,
          height: 22,
          bottom: 8,
          borderColor: '#334155',
        },
      ],
      series: series.map((lineSeries, index) => ({
        ...lineSeries,
        markArea: index === 0 ? { data: markArea } : undefined,
      })),
    } as EChartsOption
  }, [activeYRange, categoriesById, domain, labelSegments, selectedSignals, sensorData, signalColors, xRange])

  const overlaySegments = labelSegments
    .map((segment) => {
      const startPixel = timeToPixel(segment.start)
      const endPixel = timeToPixel(segment.end)

      if (startPixel === null || endPixel === null) {
        return null
      }

      return {
        ...segment,
        left: Math.min(startPixel, endPixel),
        width: Math.max(8, Math.abs(endPixel - startPixel)),
        color: segmentColor(segment.labelId, categoriesById),
        name: categoriesById.get(segment.labelId)?.name ?? 'Label',
      }
    })
    .filter(
      (
        segment,
      ): segment is {
        id: string
        labelId: string
        start: number
        end: number
        source: 'user' | 'imported'
        left: number
        width: number
        color: string
        name: string
      } => segment !== null,
    )

  useEffect(() => {
    const onMouseMove = (event: MouseEvent) => {
      if (drawDraft) {
        if (!containerRef.current) {
          return
        }
        const bounds = containerRef.current.getBoundingClientRect()
        setDrawDraft((current) =>
          current
            ? {
                ...current,
                currentX: event.clientX - bounds.left,
              }
            : null,
        )
      }

      if (!segmentDragDraft || !containerRef.current || !domain) {
        if (!panDraft || !containerRef.current || !domain) {
          return
        }

        const width = containerRef.current.clientWidth
        const height = containerRef.current.clientHeight
        if (width <= 0 || height <= 0) {
          return
        }

        const [domainStart, domainEnd] = domain
        const visibleSpan = panDraft.initialRange[1] - panDraft.initialRange[0]
        const dx = event.clientX - panDraft.startClientX
        const dy = event.clientY - panDraft.startClientY
        const deltaTime = (-dx / width) * visibleSpan

        let nextStart = panDraft.initialRange[0] + deltaTime
        let nextEnd = panDraft.initialRange[1] + deltaTime

        if (nextStart < domainStart) {
          nextStart = domainStart
          nextEnd = domainStart + visibleSpan
        }
        if (nextEnd > domainEnd) {
          nextEnd = domainEnd
          nextStart = domainEnd - visibleSpan
        }

        setXRange([nextStart, nextEnd])

        const ySpan = panDraft.initialYRange[1] - panDraft.initialYRange[0]
        const deltaYValue = (dy / height) * ySpan
        setManualYRange([
          panDraft.initialYRange[0] + deltaYValue,
          panDraft.initialYRange[1] + deltaYValue,
        ])
        return
      }

      const bounds = containerRef.current.getBoundingClientRect()
      const relativePixel = event.clientX - bounds.left
      const mappedTime = pixelToTime(relativePixel)
      if (mappedTime === null) {
        return
      }

      const [domainStart, domainEnd] = domain
      const minDuration = Math.max((domainEnd - domainStart) * 0.0005, 1e-9)

      if (segmentDragDraft.mode === 'move') {
        const duration = segmentDragDraft.originalEnd - segmentDragDraft.originalStart
        const delta = mappedTime - segmentDragDraft.anchorTime

        let nextStart = segmentDragDraft.originalStart + delta
        let nextEnd = segmentDragDraft.originalEnd + delta

        if (nextStart < domainStart) {
          nextStart = domainStart
          nextEnd = domainStart + duration
        }

        if (nextEnd > domainEnd) {
          nextEnd = domainEnd
          nextStart = domainEnd - duration
        }

        updateLabelSegment(segmentDragDraft.segmentId, {
          start: nextStart,
          end: nextEnd,
        })
        return
      }

      if (segmentDragDraft.mode === 'resize-start') {
        const nextStart = clamp(mappedTime, domainStart, segmentDragDraft.originalEnd - minDuration)
        updateLabelSegment(segmentDragDraft.segmentId, { start: nextStart })
        return
      }

      const nextEnd = clamp(mappedTime, segmentDragDraft.originalStart + minDuration, domainEnd)
      updateLabelSegment(segmentDragDraft.segmentId, { end: nextEnd })
    }

    const onMouseUp = () => {
      if (drawDraft && containerRef.current && activeCategoryId && domain) {
        const startTime = pixelToTime(drawDraft.startX)
        const endTime = pixelToTime(drawDraft.currentX)

        if (startTime !== null && endTime !== null && Math.abs(drawDraft.currentX - drawDraft.startX) > 5) {
          const [domainStart, domainEnd] = domain
          addLabelSegment({
            labelId: activeCategoryId,
            start: clamp(startTime, domainStart, domainEnd),
            end: clamp(endTime, domainStart, domainEnd),
          })
        }
      }

      setDrawDraft(null)
      setSegmentDragDraft(null)
      setPanDraft(null)
    }

    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)

    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [
    activeCategoryId,
    addLabelSegment,
    domain,
    drawDraft,
    panDraft,
    pixelToTime,
    segmentDragDraft,
    setXRange,
    updateLabelSegment,
  ])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Space') {
        event.preventDefault()
        setIsSpacePressed(true)
        return
      }
      if (event.key === 'Shift') {
        setIsShiftPressed(true)
      }
      if (event.key === 'Delete' && selectedSegmentId) {
        removeLabelSegment(selectedSegmentId)
        setSelectedSegmentId(null)
      }
    }

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') {
        setIsSpacePressed(false)
      }
      if (event.key === 'Shift') {
        setIsShiftPressed(false)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [removeLabelSegment, selectedSegmentId])

  const onOverlayMouseDown = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (!labelMode || isSpacePressed) {
        return
      }
      if (!containerRef.current) {
        return
      }
      const bounds = containerRef.current.getBoundingClientRect()
      const localX = event.clientX - bounds.left

      setSelectedSegmentId(null)
      setDrawDraft({
        startX: localX,
        currentX: localX,
      })
    },
    [isSpacePressed, labelMode],
  )

  const onContainerMouseDown = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (event.button !== 0 || !domain || !xRange) {
        return
      }
      if (labelMode && !isSpacePressed) {
        return
      }
    setPanDraft({
        startClientX: event.clientX,
        startClientY: event.clientY,
        initialRange: [xRange[0], xRange[1]],
        initialYRange: [manualYRange?.[0] ?? autoYRange[0], manualYRange?.[1] ?? autoYRange[1]],
      })
    },
    [autoYRange, domain, isSpacePressed, labelMode, manualYRange, xRange],
  )

  const applyWheelZoom = useCallback(
    (deltaX: number, deltaY: number, shiftKey: boolean) => {
      if (!domain) {
        return
      }
      const chart = chartRef.current?.getEchartsInstance()
      if (!chart) {
        return
      }

      const dominantDelta = Math.abs(deltaY) >= Math.abs(deltaX) ? deltaY : deltaX
      if (dominantDelta === 0) {
        return
      }
      const zoomIn = dominantDelta < 0

      if (shiftKey || isShiftPressed) {
        const [currMin, currMax] = manualYRange ?? autoYRange
        const center = (currMin + currMax) / 2
        const span = currMax - currMin
        const factor = zoomIn ? 0.88 : 1.12
        const nextSpan = Math.max(span * factor, 1e-9)
        setManualYRange([center - nextSpan / 2, center + nextSpan / 2])
        return
      }

      if (!xRange) {
        return
      }
      const [domainStart, domainEnd] = domain
      const [xStart, xEnd] = xRange
      const center = (xStart + xEnd) / 2
      const factor = zoomIn ? 0.88 : 1.12
      const minSpan = Math.max((domainEnd - domainStart) * 0.0005, 1e-9)
      const nextSpan = clamp((xEnd - xStart) * factor, minSpan, domainEnd - domainStart)

      let nextStart = center - nextSpan / 2
      let nextEnd = center + nextSpan / 2

      if (nextStart < domainStart) {
        nextStart = domainStart
        nextEnd = domainStart + nextSpan
      }
      if (nextEnd > domainEnd) {
        nextEnd = domainEnd
        nextStart = domainEnd - nextSpan
      }

      setXRange([nextStart, nextEnd])
    },
    [autoYRange, chartRef, domain, isShiftPressed, manualYRange, xRange, setXRange],
  )

  const onWheelContainer = useCallback(
    (event: React.WheelEvent<HTMLDivElement>) => {
      event.preventDefault()
      applyWheelZoom(event.deltaX, event.deltaY, event.shiftKey)
    },
    [applyWheelZoom],
  )

  useEffect(() => {
    const el = containerRef.current
    if (!el) {
      return
    }

    const onNativeWheel = (event: WheelEvent) => {
      event.preventDefault()
      applyWheelZoom(event.deltaX, event.deltaY, event.shiftKey)
    }

    el.addEventListener('wheel', onNativeWheel, { passive: false, capture: true })
    return () => {
      el.removeEventListener('wheel', onNativeWheel, { capture: true })
    }
  }, [applyWheelZoom])

  const onEvents = useMemo(
    () => ({
      datazoom: (eventData: unknown) => {
        const resolved = getRangeFromEvent(eventData, domain)
        if (resolved) {
          setXRange(resolved)
        }
      },
      rendered: () => {
        setRenderSyncTick((value) => value + 1)
      },
      finished: () => {
        setRenderSyncTick((value) => value + 1)
      },
    }),
    [domain, setXRange],
  )

  const draftLeft = drawDraft ? Math.min(drawDraft.startX, drawDraft.currentX) : 0
  const draftWidth = drawDraft ? Math.abs(drawDraft.currentX - drawDraft.startX) : 0

  return (
    <div
      className="relative h-full overflow-hidden"
      ref={containerRef}
      onMouseDown={onContainerMouseDown}
      onWheelCapture={onWheelContainer}
    >
      <ReactECharts
        ref={chartRef}
        option={chartOption}
        onEvents={onEvents}
        style={{ height: '100%', width: '100%' }}
        notMerge
        lazyUpdate
      />

      <div className="absolute left-3 top-2 z-30">
        <button
          type="button"
          onClick={() => setManualYRange(null)}
          className="rounded border border-border bg-slate-900 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-800"
        >
          Fit Y
        </button>
      </div>

      <div
        className="absolute inset-x-0 z-20 cursor-crosshair"
        onMouseDown={onOverlayMouseDown}
        style={{
          top: OVERLAY_TOP,
          bottom: OVERLAY_BOTTOM,
          pointerEvents: labelMode && !isSpacePressed ? 'auto' : 'none',
        }}
      >
        {overlaySegments.map((segment) => (
          <div key={segment.id} className="absolute top-0 h-full" style={{ left: segment.left, width: segment.width }}>
            <div
              className={`absolute inset-0 rounded border ${
                selectedSegmentId === segment.id ? 'ring-1 ring-cyan-300' : ''
              }`}
              style={{
                backgroundColor: `${segment.color}1f`,
                borderColor: `${segment.color}99`,
              }}
              onMouseDown={(event) => {
                event.stopPropagation()
                if (!containerRef.current) {
                  return
                }
                const bounds = containerRef.current.getBoundingClientRect()
                const mappedTime = pixelToTime(event.clientX - bounds.left)
                if (mappedTime === null) {
                  return
                }

                setSelectedSegmentId(segment.id)
                setSegmentDragDraft({
                  segmentId: segment.id,
                  mode: 'move',
                  anchorTime: mappedTime,
                  originalStart: segment.start,
                  originalEnd: segment.end,
                })
              }}
              onContextMenu={(event) => {
                event.preventDefault()
                event.stopPropagation()
                removeLabelSegment(segment.id)
                if (selectedSegmentId === segment.id) {
                  setSelectedSegmentId(null)
                }
              }}
              title={`${segment.name} | Drag to move | Right click to delete`}
            />

            <button
              type="button"
              className="absolute left-0 top-0 h-full w-2 cursor-ew-resize bg-cyan-200/20"
              onMouseDown={(event) => {
                event.stopPropagation()
                if (!containerRef.current) {
                  return
                }
                const bounds = containerRef.current.getBoundingClientRect()
                const mappedTime = pixelToTime(event.clientX - bounds.left)
                if (mappedTime === null) {
                  return
                }

                setSelectedSegmentId(segment.id)
                setSegmentDragDraft({
                  segmentId: segment.id,
                  mode: 'resize-start',
                  anchorTime: mappedTime,
                  originalStart: segment.start,
                  originalEnd: segment.end,
                })
              }}
            />

            <button
              type="button"
              className="absolute right-0 top-0 h-full w-2 cursor-ew-resize bg-cyan-200/20"
              onMouseDown={(event) => {
                event.stopPropagation()
                if (!containerRef.current) {
                  return
                }
                const bounds = containerRef.current.getBoundingClientRect()
                const mappedTime = pixelToTime(event.clientX - bounds.left)
                if (mappedTime === null) {
                  return
                }

                setSelectedSegmentId(segment.id)
                setSegmentDragDraft({
                  segmentId: segment.id,
                  mode: 'resize-end',
                  anchorTime: mappedTime,
                  originalStart: segment.start,
                  originalEnd: segment.end,
                })
              }}
            />
          </div>
        ))}

        {drawDraft ? (
          // Draft rectangle is drawn in screen-space while dragging; it maps to time on mouse-up.
          <div
            className="absolute top-0 h-full rounded border border-cyan-300 bg-cyan-400/20"
            style={{ left: draftLeft, width: draftWidth }}
          />
        ) : null}
      </div>

      {labelMode ? (
        <div className="pointer-events-none absolute left-3 top-2 z-30 rounded bg-slate-900/70 px-2 py-1 text-[10px] text-slate-300">
          Hold Space to pan/zoom
        </div>
      ) : null}
    </div>
  )
})

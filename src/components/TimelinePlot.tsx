import { memo, useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import ReactECharts from 'echarts-for-react'
import type { EChartsOption } from 'echarts'
import { useAppStore } from '../store/useAppStore'

const getRangeFromEvent = (
  eventData: unknown,
  domain: [number, number] | null,
): [number, number] | null => {
  if (!domain) {
    return null
  }

  if (typeof eventData !== 'object' || eventData === null) {
    return null
  }

  const withBatch = eventData as { batch?: Array<Record<string, unknown>> }
  const zoomPayload = withBatch.batch?.[0]

  if (!zoomPayload) {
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

export const TimelinePlot = memo(function TimelinePlot() {
  const { sensorData, selectedSignals, labelSegments, labelCategories, xRange, setXRange } = useAppStore(useShallow((state) => ({
    sensorData: state.sensorData,
    selectedSignals: state.selectedSignals,
    labelSegments: state.labelSegments,
    labelCategories: state.labelCategories,
    xRange: state.xRange,
    setXRange: state.setXRange,
  })))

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

  const option = useMemo<EChartsOption>(() => {
    if (sensorData.length === 0) {
      return {}
    }

    const signal = selectedSignals[0]
    const startPct = domain && xRange ? ((xRange[0] - domain[0]) / (domain[1] - domain[0] || 1)) * 100 : 0
    const endPct = domain && xRange ? ((xRange[1] - domain[0]) / (domain[1] - domain[0] || 1)) * 100 : 100

    return {
      animation: false,
      grid: { left: 48, right: 20, top: 8, bottom: 30 },
      xAxis: {
        type: 'value',
        axisLabel: { color: '#64748b', fontSize: 10 },
      },
      yAxis: { type: 'value', show: false },
      dataZoom: [
        {
          type: 'slider',
          start: startPct,
          end: endPct,
          height: 16,
          bottom: 6,
          borderColor: '#334155',
          brushSelect: false,
        },
      ],
      series: [
        {
          type: 'line',
          showSymbol: false,
          sampling: 'lttb',
          lineStyle: { width: 1, color: '#38bdf8' },
          areaStyle: { color: 'rgba(56, 189, 248, 0.15)' },
          data: sensorData.map((point) => [point.timestamp, point.values[signal] ?? 0]),
          markArea: {
            data: labelSegments.map((segment) => [
              { xAxis: segment.start, itemStyle: { color: `${categoriesById.get(segment.labelId)?.color ?? '#94a3b8'}33` } },
              { xAxis: segment.end },
            ]),
          },
        },
      ],
    }
  }, [categoriesById, domain, labelSegments, selectedSignals, sensorData, xRange])

  const onEvents = useMemo(
    () => ({
      datazoom: (eventData: unknown) => {
        const nextRange = getRangeFromEvent(eventData, domain)
        if (nextRange) {
          setXRange(nextRange)
        }
      },
    }),
    [domain, setXRange],
  )

  return <ReactECharts option={option} onEvents={onEvents} style={{ height: '100%', width: '100%' }} notMerge lazyUpdate />
})

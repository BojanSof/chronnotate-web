import { create } from 'zustand'
import type { LabelCategory, LabelSegment, ParsedCsvData, SensorData } from '../types'

interface AppState {
  headers: string[]
  sensorData: SensorData[]
  timeColumn: string | null
  xAxisMode: 'index' | 'time'
  labelColumn: string | null
  signalColumns: string[]
  selectedSignals: string[]
  signalColors: Record<string, string>
  labelCategories: LabelCategory[]
  labelSegments: LabelSegment[]
  activeCategoryId: string | null
  labelMode: boolean
  xRange: [number, number] | null
  sourceFileName: string | null
  skipRows: number
  setSkipRows: (value: number) => void
  setSourceFileName: (name: string | null) => void
  setParsedData: (payload: ParsedCsvData) => void
  resetParsedData: () => void
  setColumnMapping: (
    timeColumn: string | null,
    labelColumn: string | null,
    xAxisMode?: 'index' | 'time',
  ) => void
  toggleSignal: (signal: string) => void
  setActiveCategory: (id: string | null) => void
  toggleLabelMode: () => void
  addCategory: (name: string) => void
  renameCategory: (id: string, name: string) => void
  updateCategoryColor: (id: string, color: string) => void
  removeCategory: (id: string) => void
  updateSignalColor: (signal: string, color: string) => void
  addLabelSegment: (segment: Omit<LabelSegment, 'id' | 'source'>) => void
  updateLabelSegment: (id: string, changes: Partial<Pick<LabelSegment, 'start' | 'end' | 'labelId'>>) => void
  removeLabelSegment: (id: string) => void
  setXRange: (range: [number, number] | null) => void
}

const palette = ['#06b6d4', '#fb7185', '#a78bfa', '#34d399', '#f59e0b', '#60a5fa', '#f472b6']

const hslToHex = (h: number, s: number, l: number): string => {
  const sat = s / 100
  const light = l / 100
  const c = (1 - Math.abs(2 * light - 1)) * sat
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = light - c / 2

  let r = 0
  let g = 0
  let b = 0

  if (h < 60) {
    r = c
    g = x
  } else if (h < 120) {
    r = x
    g = c
  } else if (h < 180) {
    g = c
    b = x
  } else if (h < 240) {
    g = x
    b = c
  } else if (h < 300) {
    r = x
    b = c
  } else {
    r = c
    b = x
  }

  const toHex = (value: number): string => Math.round((value + m) * 255).toString(16).padStart(2, '0')
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}

const pickNextCategoryColor = (existingColors: string[]): string => {
  const used = new Set(existingColors.map((color) => color.toLowerCase()))

  for (const candidate of palette) {
    if (!used.has(candidate.toLowerCase())) {
      return candidate
    }
  }

  const goldenAngle = 137.508
  for (let i = 0; i < 720; i += 1) {
    const hue = Math.round((i * goldenAngle) % 360)
    const generated = hslToHex(hue, 78, 58)
    if (!used.has(generated.toLowerCase())) {
      return generated
    }
  }

  return hslToHex(Math.round(Math.random() * 359), 80, 58)
}

export const useAppStore = create<AppState>((set, get) => ({
  headers: [],
  sensorData: [],
  timeColumn: null,
  xAxisMode: 'time',
  labelColumn: null,
  signalColumns: [],
  selectedSignals: [],
  signalColors: {},
  labelCategories: [],
  labelSegments: [],
  activeCategoryId: null,
  labelMode: false,
  xRange: null,
  sourceFileName: null,
  skipRows: 0,

  setSkipRows: (value) => {
    set({ skipRows: Math.max(0, value) })
  },

  setSourceFileName: (name) => {
    set({ sourceFileName: name })
  },

  setParsedData: (payload) => {
    const selectedSignals = payload.signalColumns.slice(0, Math.min(4, payload.signalColumns.length))
    const activeCategoryId = payload.categories[0]?.id ?? null
    const signalColors = payload.signalColumns.reduce<Record<string, string>>((acc, signal, index) => {
      acc[signal] = palette[index % palette.length]
      return acc
    }, {})

    const firstTimestamp = payload.sensorData[0]?.timestamp
    const lastTimestamp = payload.sensorData[payload.sensorData.length - 1]?.timestamp

    set({
      headers: payload.headers,
      sensorData: payload.sensorData,
      timeColumn: payload.timeColumn,
      xAxisMode: payload.xAxisMode,
      labelColumn: payload.labelColumn,
      signalColumns: payload.signalColumns,
      selectedSignals,
      signalColors,
      labelCategories: payload.categories,
      labelSegments: payload.segments,
      activeCategoryId,
      xRange:
        firstTimestamp !== undefined && lastTimestamp !== undefined ? [firstTimestamp, lastTimestamp] : null,
    })
  },

  resetParsedData: () => {
    set({
      headers: [],
      sensorData: [],
      timeColumn: null,
      xAxisMode: 'time',
      labelColumn: null,
      signalColumns: [],
      selectedSignals: [],
      signalColors: {},
      labelCategories: [],
      labelSegments: [],
      activeCategoryId: null,
      xRange: null,
    })
  },

  setColumnMapping: (timeColumn, labelColumn, xAxisMode) => {
    set((state) => ({ timeColumn, labelColumn, xAxisMode: xAxisMode ?? state.xAxisMode }))
  },

  toggleSignal: (signal) => {
    const selected = get().selectedSignals
    const next = selected.includes(signal)
      ? selected.filter((item) => item !== signal)
      : [...selected, signal]

    set({ selectedSignals: next })
  },

  setActiveCategory: (id) => {
    set({ activeCategoryId: id })
  },

  toggleLabelMode: () => {
    set((state) => ({ labelMode: !state.labelMode }))
  },

  addCategory: (name) => {
    const trimmedName = name.trim()
    if (!trimmedName) {
      return
    }

    set((state) => {
      const duplicate = state.labelCategories.some(
        (category) => category.name.toLowerCase() === trimmedName.toLowerCase(),
      )
      if (duplicate) {
        return state
      }

      const category: LabelCategory = {
        id: crypto.randomUUID(),
        name: trimmedName,
        color: pickNextCategoryColor(state.labelCategories.map((item) => item.color)),
      }

      return {
        labelCategories: [...state.labelCategories, category],
        activeCategoryId: category.id,
      }
    })
  },

  updateCategoryColor: (id, color) => {
    set((state) => ({
      labelCategories: state.labelCategories.map((category) =>
        category.id === id ? { ...category, color } : category,
      ),
    }))
  },

  renameCategory: (id, name) => {
    const trimmedName = name.trim()
    if (!trimmedName) {
      return
    }

    set((state) => {
      const duplicate = state.labelCategories.some(
        (category) => category.id !== id && category.name.toLowerCase() === trimmedName.toLowerCase(),
      )
      if (duplicate) {
        return state
      }

      return {
        labelCategories: state.labelCategories.map((category) =>
          category.id === id ? { ...category, name: trimmedName } : category,
        ),
      }
    })
  },

  removeCategory: (id) => {
    set((state) => {
      const nextCategories = state.labelCategories.filter((category) => category.id !== id)
      const nextSegments = state.labelSegments.filter((segment) => segment.labelId !== id)
      const nextActive =
        state.activeCategoryId === id ? (nextCategories.length > 0 ? nextCategories[0].id : null) : state.activeCategoryId

      return {
        labelCategories: nextCategories,
        labelSegments: nextSegments,
        activeCategoryId: nextActive,
      }
    })
  },

  updateSignalColor: (signal, color) => {
    set((state) => ({
      signalColors: {
        ...state.signalColors,
        [signal]: color,
      },
    }))
  },

  addLabelSegment: (segment) => {
    set((state) => {
      const start = Math.min(segment.start, segment.end)
      const end = Math.max(segment.start, segment.end)

      const nextSegment: LabelSegment = {
        id: crypto.randomUUID(),
        labelId: segment.labelId,
        start,
        end,
        source: 'user',
      }

      return {
        labelSegments: [...state.labelSegments, nextSegment].sort((a, b) => a.start - b.start),
      }
    })
  },

  updateLabelSegment: (id, changes) => {
    set((state) => ({
      labelSegments: state.labelSegments
        .map((segment) => {
          if (segment.id !== id) {
            return segment
          }

          const start = changes.start ?? segment.start
          const end = changes.end ?? segment.end

          return {
            ...segment,
            ...changes,
            start: Math.min(start, end),
            end: Math.max(start, end),
          }
        })
        .sort((a, b) => a.start - b.start),
    }))
  },

  removeLabelSegment: (id) => {
    set((state) => ({
      labelSegments: state.labelSegments.filter((segment) => segment.id !== id),
    }))
  },

  setXRange: (range) => {
    set((state) => {
      const current = state.xRange
      if (current === null && range === null) {
        return state
      }
      if (current && range && current[0] === range[0] && current[1] === range[1]) {
        return state
      }
      return { xRange: range }
    })
  },
}))

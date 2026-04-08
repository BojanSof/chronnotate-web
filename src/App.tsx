import { useCallback, useEffect, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { CsvLoaderBar } from './components/CsvLoaderBar'
import { SignalsSidebar } from './components/SignalsSidebar'
import { MainPlot } from './components/MainPlot'
import { BottomPanel } from './components/BottomPanel'
import { useAppStore } from './store/useAppStore'
import { buildMergedCsv } from './utils/csv'

function App() {
  const [rawCsv, setRawCsv] = useState('')

  const {
    headers,
    sensorData,
    labelColumn,
    labelCategories,
    labelSegments,
    sourceFileName,
    labelMode,
    toggleLabelMode,
  } = useAppStore(
    useShallow((state) => ({
      headers: state.headers,
      sensorData: state.sensorData,
      labelColumn: state.labelColumn,
      labelCategories: state.labelCategories,
      labelSegments: state.labelSegments,
      sourceFileName: state.sourceFileName,
      labelMode: state.labelMode,
      toggleLabelMode: state.toggleLabelMode,
    })),
  )

  const exportLabels = useCallback(() => {
    if (sensorData.length === 0) {
      return
    }

    const exportLabelColumn = labelColumn ?? 'Label'
    const csvContent = buildMergedCsv(sensorData, headers, exportLabelColumn, labelCategories, labelSegments)
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${sourceFileName?.replace(/\.csv$/i, '') ?? 'labels'}_labeled.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }, [headers, labelCategories, labelColumn, labelSegments, sensorData, sourceFileName])

  const exportSegmentsJson = useCallback(() => {
    const payload = {
      segments: labelSegments,
      categories: labelCategories,
    }

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${sourceFileName?.replace(/\.csv$/i, '') ?? 'labels'}_segments.json`
    anchor.click()
    URL.revokeObjectURL(url)
  }, [labelCategories, labelSegments, sourceFileName])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'l') {
        return
      }

      const target = event.target
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      ) {
        return
      }

      event.preventDefault()
      toggleLabelMode()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [toggleLabelMode])

  return (
    <div className="flex h-full w-full flex-col text-slate-100">
      <CsvLoaderBar rawCsv={rawCsv} setRawCsv={setRawCsv} />

      <div className="flex items-center justify-end gap-2 border-b border-border bg-slate-950/60 px-3 py-2">
        <button
          type="button"
          onClick={exportLabels}
          className="rounded border border-border bg-slate-900 px-3 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-800"
        >
          Export Labels CSV
        </button>
        <button
          type="button"
          onClick={exportSegmentsJson}
          className="rounded border border-border bg-slate-900 px-3 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-800"
        >
          Export Segments JSON
        </button>
        <span className="mx-1 h-5 w-px bg-border" />
        <button
          type="button"
          onClick={toggleLabelMode}
          className={`rounded px-3 py-1 text-xs font-semibold ${
            labelMode ? 'bg-cyan-500 text-slate-950' : 'border border-border bg-slate-900 text-slate-200'
          }`}
          title="Toggle label mode (L)"
        >
          Label Mode (L)
        </button>
      </div>

      <main className="grid min-h-0 flex-1 grid-cols-[256px_1fr]">
        <SignalsSidebar />

        <section className="grid min-h-0 grid-rows-[1fr_340px] bg-panel/60">
          <div className="min-h-0 border-b border-border p-2">
            <MainPlot />
          </div>
          <div className="min-h-0">
            <BottomPanel />
          </div>
        </section>
      </main>
    </div>
  )
}

export default App

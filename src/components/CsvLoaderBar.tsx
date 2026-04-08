import { memo, useCallback, useMemo, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import {
  detectLikelyHeaderSkipRows,
  getHeadersForSkipRows,
  inferLikelyLabelColumn,
  inferLikelyTimeColumn,
  parseCsvText,
} from '../utils/csv'
import { useAppStore } from '../store/useAppStore'

interface CsvLoaderBarProps {
  rawCsv: string
  setRawCsv: (value: string) => void
}

export const CsvLoaderBar = memo(function CsvLoaderBar({ rawCsv, setRawCsv }: CsvLoaderBarProps) {
  const {
    setParsedData,
    resetParsedData,
    setSourceFileName,
    skipRows,
    setSkipRows,
    timeColumn,
    xAxisMode,
    labelColumn,
    setColumnMapping,
    headers,
  } = useAppStore(useShallow((state) => ({
    setParsedData: state.setParsedData,
    resetParsedData: state.resetParsedData,
    setSourceFileName: state.setSourceFileName,
    skipRows: state.skipRows,
    setSkipRows: state.setSkipRows,
    timeColumn: state.timeColumn,
    xAxisMode: state.xAxisMode,
    labelColumn: state.labelColumn,
    setColumnMapping: state.setColumnMapping,
    headers: state.headers,
  })))

  const [error, setError] = useState<string | null>(null)

  const mapHeaders = useMemo(() => {
    if (!rawCsv.trim()) {
      return headers
    }
    return getHeadersForSkipRows(rawCsv, skipRows)
  }, [headers, rawCsv, skipRows])

  const inferredTimeColumn = useMemo(() => inferLikelyTimeColumn(mapHeaders), [mapHeaders])
  const inferredLabelColumn = useMemo(() => inferLikelyLabelColumn(mapHeaders), [mapHeaders])
  const effectiveTimeColumn = timeColumn ?? inferredTimeColumn ?? ''
  const effectiveLabelColumn = labelColumn ?? inferredLabelColumn ?? ''

  const onFileSelected = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0]
      if (!file) {
        return
      }

      const text = await file.text()
      resetParsedData()
      setRawCsv(text)
      setSourceFileName(file.name)
      const autoSkipRows = detectLikelyHeaderSkipRows(text)
      setSkipRows(autoSkipRows)

      const autoHeaders = getHeadersForSkipRows(text, autoSkipRows)
      const autoTimeColumn = inferLikelyTimeColumn(autoHeaders)
      const autoLabelColumn = inferLikelyLabelColumn(autoHeaders)
      setColumnMapping(autoTimeColumn, autoLabelColumn, 'time')

      try {
        const parsed = parseCsvText(text, autoSkipRows, autoTimeColumn, autoLabelColumn, 'time')
        setParsedData(parsed)
        setError(null)
      } catch (parseError) {
        const message = parseError instanceof Error ? parseError.message : 'Failed to parse CSV.'
        setError(message)
      }
    },
    [resetParsedData, setColumnMapping, setParsedData, setRawCsv, setSkipRows, setSourceFileName],
  )

  const onParse = useCallback(() => {
    if (!rawCsv.trim()) {
      setError('Upload a CSV file first.')
      return
    }

    try {
      const parsed = parseCsvText(
        rawCsv,
        skipRows,
        xAxisMode === 'time' ? effectiveTimeColumn || null : null,
        effectiveLabelColumn || null,
        xAxisMode,
      )
      setParsedData(parsed)
      setError(null)
    } catch (parseError) {
      // If manual skipRows is wrong, auto-detect header row and retry once.
      const autoSkipRows = detectLikelyHeaderSkipRows(rawCsv)
      if (autoSkipRows !== skipRows) {
        try {
          const autoHeaders = getHeadersForSkipRows(rawCsv, autoSkipRows)
          const autoTimeColumn = inferLikelyTimeColumn(autoHeaders)
          const autoLabelColumn = inferLikelyLabelColumn(autoHeaders)
          const reparsed = parseCsvText(rawCsv, autoSkipRows, autoTimeColumn, autoLabelColumn, xAxisMode)
          setSkipRows(autoSkipRows)
          setColumnMapping(autoTimeColumn, autoLabelColumn, xAxisMode)
          setParsedData(reparsed)
          setError(null)
          return
        } catch {
          // Fall through to original error message below.
        }
      }

      const message = parseError instanceof Error ? parseError.message : 'Failed to parse CSV.'
      setError(message)
    }
  }, [
    effectiveLabelColumn,
    effectiveTimeColumn,
    rawCsv,
    setColumnMapping,
    setParsedData,
    setSkipRows,
    skipRows,
    xAxisMode,
  ])

  return (
    <header className="flex items-center gap-3 border-b border-border bg-panelSoft px-3 py-2">
      <input
        type="file"
        accept=".csv,text/csv"
        onChange={onFileSelected}
        className="w-[200px] rounded border border-border bg-slate-900 px-2 py-1 text-xs"
      />

      <label className="flex items-center gap-2 text-xs">
        <span className="text-slate-300">Skip Rows</span>
        <input
          type="number"
          min={0}
          value={skipRows}
          onChange={(event) => setSkipRows(Number(event.target.value))}
          className="w-16 rounded border border-border bg-slate-900 px-2 py-1"
        />
      </label>

      <label className="flex items-center gap-2 text-xs">
        <span className="text-slate-300">X Axis</span>
        <select
          value={xAxisMode}
          onChange={(event) =>
            setColumnMapping(
              event.target.value === 'index' ? null : effectiveTimeColumn || null,
              effectiveLabelColumn || null,
              event.target.value === 'index' ? 'index' : 'time',
            )
          }
          className="rounded border border-border bg-slate-900 px-2 py-1"
        >
          <option value="time">Time Column</option>
          <option value="index">Row Index (0..N-1)</option>
        </select>
      </label>

      <label className="flex items-center gap-2 text-xs">
        <span className="text-slate-300">Time</span>
        <select
          value={effectiveTimeColumn}
          onChange={(event) => setColumnMapping(event.target.value, labelColumn, 'time')}
          disabled={xAxisMode === 'index'}
          className="rounded border border-border bg-slate-900 px-2 py-1"
        >
          {mapHeaders.map((header) => (
            <option key={header} value={header}>
              {header}
            </option>
          ))}
        </select>
      </label>

      <label className="flex items-center gap-2 text-xs">
        <span className="text-slate-300">Label</span>
        <select
          value={effectiveLabelColumn}
          onChange={(event) => {
            const nextValue = event.target.value
            setColumnMapping(
              xAxisMode === 'index' ? null : effectiveTimeColumn || nextValue,
              nextValue || null,
              xAxisMode,
            )
          }}
          className="rounded border border-border bg-slate-900 px-2 py-1"
        >
          <option value="">None</option>
          {mapHeaders.map((header) => (
            <option key={header} value={header}>
              {header}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        onClick={onParse}
        className="rounded bg-cyan-500 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
      >
        Parse CSV
      </button>

      {error ? <span className="text-xs text-rose-400">{error}</span> : null}
    </header>
  )
})

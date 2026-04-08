import { memo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '../store/useAppStore'

export const SignalsSidebar = memo(function SignalsSidebar() {
  const { signalColumns, selectedSignals, signalColors, toggleSignal, updateSignalColor } = useAppStore(useShallow((state) => ({
    signalColumns: state.signalColumns,
    selectedSignals: state.selectedSignals,
    signalColors: state.signalColors,
    toggleSignal: state.toggleSignal,
    updateSignalColor: state.updateSignalColor,
  })))

  return (
    <aside className="flex h-full min-h-0 w-64 flex-col border-r border-border bg-slate-950/80">
      <div className="border-b border-border px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-300">
        Signals
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {signalColumns.map((signal) => {
          const active = selectedSignals.includes(signal)
          const color = signalColors[signal] ?? '#22d3ee'

          return (
            <div
              key={signal}
              className={`mb-1 flex w-full items-center justify-between rounded border px-2 py-1 text-left text-xs ${
                active
                  ? 'border-cyan-500/70 bg-cyan-500/15 text-cyan-200'
                  : 'border-border bg-slate-900/60 text-slate-400 hover:bg-slate-900'
              }`}
            >
              <button type="button" onClick={() => toggleSignal(signal)} className="min-w-0 flex-1 text-left">
                <span className="truncate">{signal}</span>
              </button>
              <div className="ml-2 flex items-center gap-1">
                <span className="h-2 w-6 rounded" style={{ backgroundColor: color }} />
                <input
                  type="color"
                  aria-label={`Signal color ${signal}`}
                  value={color}
                  onChange={(event) => updateSignalColor(signal, event.target.value)}
                  className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                />
              </div>
            </div>
          )
        })}
      </div>
    </aside>
  )
})

interface MetricsPanelProps {
  wpm: number;
  duration: number;
  fillerCount: number;
  pauseCount: number;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function paceColor(wpm: number): string {
  if (wpm === 0) return 'text-gray-500';
  if (wpm < 110 || wpm > 180) return 'text-red-400';
  if (wpm < 120 || wpm > 170) return 'text-yellow-400';
  return 'text-emerald-400';
}

function paceBadge(wpm: number): string {
  if (wpm === 0) return '—';
  if (wpm < 110) return 'Too slow';
  if (wpm > 180) return 'Too fast';
  return 'Good';
}

export default function MetricsPanel({ wpm, duration, fillerCount, pauseCount }: MetricsPanelProps) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
      <div className="bg-gray-900 rounded-xl p-4">
        <div className="text-xs font-medium text-gray-500 mb-1 uppercase tracking-wide">Pace</div>
        <div className={`text-3xl font-bold ${paceColor(wpm)}`}>{wpm || '—'}</div>
        <div className="text-xs text-gray-500">words/min · {paceBadge(wpm)}</div>
      </div>

      <div className="bg-gray-900 rounded-xl p-4">
        <div className="text-xs font-medium text-gray-500 mb-1 uppercase tracking-wide">Duration</div>
        <div className="text-3xl font-bold text-white">{formatDuration(duration)}</div>
        <div className="text-xs text-gray-500">elapsed</div>
      </div>

      <div className="bg-gray-900 rounded-xl p-4">
        <div className="text-xs font-medium text-gray-500 mb-1 uppercase tracking-wide">Fillers</div>
        <div
          className={`text-3xl font-bold ${
            fillerCount > 5 ? 'text-red-400' : fillerCount > 2 ? 'text-yellow-400' : 'text-emerald-400'
          }`}
        >
          {fillerCount}
        </div>
        <div className="text-xs text-gray-500">detected</div>
      </div>

      <div className="bg-gray-900 rounded-xl p-4">
        <div className="text-xs font-medium text-gray-500 mb-1 uppercase tracking-wide">Pauses</div>
        <div className="text-3xl font-bold text-blue-400">{pauseCount}</div>
        <div className="text-xs text-gray-500">≥ 2 s gaps</div>
      </div>
    </div>
  );
}

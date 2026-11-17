import { ORBIT_PRESETS, type LinkBudgetResult, type OrbitMode, type UserProfile } from '../types/satellite';

interface TelemetryRibbonProps {
  user: UserProfile;
  orbitMode: OrbitMode;
  linkResult: LinkBudgetResult | null;
  offline: boolean;
  onSelectOrbit: (mode: OrbitMode) => void;
}

export function TelemetryRibbon({
  user,
  orbitMode,
  linkResult,
  offline,
  onSelectOrbit
}: TelemetryRibbonProps) {
  const status = linkResult?.acm.rainMarginStatus;

  let statusLabel = '● Enlace Nominal';
  let statusColor = 'text-emerald-400';

  if (offline) {
    statusLabel = '✖ Sem Comunicação com Gateway';
    statusColor = 'text-rose-400';
  } else if (status === 'CRÍTICO') {
    statusLabel = '✖ Sem Portadora';
    statusColor = 'text-rose-400';
  } else if (status === 'ATENÇÃO') {
    statusLabel = '▲ Margem Reduzida';
    statusColor = 'text-amber-400';
  }

  const orbital = linkResult?.orbital;
  const orbitSummary = orbital
    ? `${orbital.orbitType} · ${orbital.altitudeKm.toLocaleString('pt-BR')} km · Elevação ${orbital.elevationDeg}°`
    : 'GEO · 35.786 km · Elevação 35°';

  return (
    <section
      className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-800 bg-slate-900 px-4 py-3"
      aria-label="Barra de telemetria e seleção orbital"
    >
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <span className={`font-semibold ${statusColor}`}>{statusLabel}</span>
        <span className="text-slate-600" aria-hidden="true">·</span>
        <span className="font-mono tabular-nums text-slate-200">{orbitSummary}</span>
        <span className="text-slate-600" aria-hidden="true">·</span>
        <span className="font-mono text-slate-400">
          Operador: {user.username} ({user.role.toUpperCase()})
        </span>
      </div>

      <div
        className="flex flex-wrap items-center gap-1 rounded-md border border-slate-800 bg-slate-950 p-1"
        role="group"
        aria-label="Perfis orbitais"
      >
        {(['LEO', 'MEO', 'GEO'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => onSelectOrbit(mode)}
            className={`whitespace-nowrap shrink-0 cursor-pointer rounded px-3 py-1.5 text-xs font-semibold transition-colors duration-150 ${
              orbitMode === mode
                ? 'bg-sky-600 text-white'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            {ORBIT_PRESETS[mode].label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onSelectOrbit('CUSTOM')}
          className={`whitespace-nowrap shrink-0 cursor-pointer rounded px-3 py-1.5 text-xs font-semibold transition-colors duration-150 ${
            orbitMode === 'CUSTOM'
              ? 'bg-sky-600 text-white'
              : 'text-slate-400 hover:text-slate-100'
          }`}
        >
          Personalizado
        </button>
      </div>
    </section>
  );
}

import type { AcmMetrics, OrbitalMetrics } from '../types/satellite';

interface OrbitGeometryDiagramProps {
  orbital: OrbitalMetrics | null;
  acm: AcmMetrics | null;
}

export function OrbitGeometryDiagram({ orbital, acm }: OrbitGeometryDiagramProps) {
  const orbitType = orbital?.orbitType ?? 'GEO';
  const elevationDeg = orbital?.elevationDeg ?? 35;
  const altitudeKm = orbital?.altitudeKm ?? 35786;
  const dopplerKhz = orbital?.dopplerShiftKhz ?? 0;

  const orbitRadiusPx = orbitType === 'LEO' ? 70 : orbitType === 'MEO' ? 115 : 155;
  const gsX = 68;
  const gsY = 185;
  const elevRad = (elevationDeg * Math.PI) / 180;

  const arcR = 34;
  const arcEndX = gsX + Math.cos(elevRad) * arcR;
  const arcEndY = gsY - Math.sin(elevRad) * arcR;

  const beamLen = orbitRadiusPx * 1.15;
  const satX = Math.min(326, gsX + Math.cos(elevRad) * beamLen);
  const satY = Math.max(24, gsY - Math.sin(elevRad) * beamLen);

  const dishTipX = gsX + Math.cos(elevRad) * 14;
  const dishTipY = gsY - 6 - Math.sin(elevRad) * 14;

  const beamColor =
    acm?.rainMarginStatus === 'CRÍTICO'
      ? '#fb7185'
      : acm?.rainMarginStatus === 'ATENÇÃO'
        ? '#fbbf24'
        : '#38bdf8';

  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900 p-5">
      <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <h2 className="text-sm font-semibold text-slate-100">
          Geometria Orbital e Apontamento
        </h2>
        <span className="whitespace-nowrap font-mono text-xs text-slate-400">
          {orbitType} · {elevationDeg}°
        </span>
      </div>

      <div className="flex h-60 w-full items-center justify-center rounded-md border border-slate-800 bg-slate-950">
        <svg
          viewBox="0 0 360 220"
          role="img"
          aria-label="Diagrama vetorial de órbita e elevação da antena"
          className="block h-full w-full"
        >
          <line x1={20} y1={185} x2={340} y2={185} stroke="#1e293b" strokeWidth={1} />
          <path
            d="M 15 215 Q 180 158 345 215"
            fill="rgba(15, 23, 42, 0.9)"
            stroke="#334155"
            strokeWidth={1.5}
          />
          <path
            d={`M 30 ${185 - orbitRadiusPx * 0.45} Q 180 ${185 - orbitRadiusPx} 330 ${185 - orbitRadiusPx * 0.45}`}
            fill="none"
            stroke="#1e293b"
            strokeDasharray="4 4"
            strokeWidth={1.2}
          />
          <path
            d={`M ${gsX + arcR} ${gsY} A ${arcR} ${arcR} 0 0 0 ${arcEndX.toFixed(1)} ${arcEndY.toFixed(1)}`}
            fill="none"
            stroke="#fbbf24"
            strokeWidth={1.5}
          />
          <text
            x={gsX + 38}
            y={gsY - 8}
            fill="#fbbf24"
            fontSize={10}
            fontFamily="ui-monospace, monospace"
          >
            {elevationDeg}°
          </text>
          <line
            x1={gsX}
            y1={gsY - 4}
            x2={satX}
            y2={satY}
            stroke={beamColor}
            strokeWidth={2}
            strokeDasharray="5 3"
          />
          <rect x={gsX - 5} y={gsY - 6} width={10} height={8} fill="#64748b" />
          <line
            x1={gsX}
            y1={gsY - 6}
            x2={dishTipX.toFixed(1)}
            y2={dishTipY.toFixed(1)}
            stroke="#e2e8f0"
            strokeWidth={2.5}
            strokeLinecap="round"
          />
          <rect x={satX - 18} y={satY - 3} width={11} height={6} fill="#0284c7" />
          <rect x={satX + 7} y={satY - 3} width={11} height={6} fill="#0284c7" />
          <rect x={satX - 5} y={satY - 5} width={10} height={10} fill="#f1f5f9" rx={2} />
          <text
            x={Math.min(270, satX + 12)}
            y={Math.max(18, satY - 10)}
            fill="#f1f5f9"
            fontSize={10}
            fontFamily="ui-monospace, monospace"
          >
            {orbitType} · {altitudeKm} km
          </text>
          <text
            x={Math.min(265, satX + 12)}
            y={Math.max(30, satY + 18)}
            fill="#94a3b8"
            fontSize={10}
            fontFamily="ui-monospace, monospace"
          >
            Doppler ±{dopplerKhz} kHz
          </text>
        </svg>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-4 font-mono text-xs tabular-nums text-slate-400">
        <span>{orbital ? `Slant: ${orbital.slantRangeKm} km` : 'Calculando Slant Range'}</span>
        <span aria-hidden="true">·</span>
        <span>{orbital ? orbital.horizonStatus : 'Aguardando cálculo orbital'}</span>
      </div>
    </section>
  );
}

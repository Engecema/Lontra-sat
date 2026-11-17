import type { LinkBudgetResult } from '../types/satellite';

interface KpiStripProps {
  data: LinkBudgetResult | null;
}

export function KpiStrip({ data }: KpiStripProps) {
  const acm = data?.acm;
  const orbital = data?.orbital;

  const snrTone =
    acm?.rainMarginStatus === 'CRÍTICO'
      ? 'text-rose-400'
      : acm?.rainMarginStatus === 'ATENÇÃO'
        ? 'text-amber-400'
        : 'text-emerald-400';

  return (
    <section
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      aria-label="Indicadores principais do enlace"
    >
      <article className="flex flex-col gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-5 py-4">
        <span className="text-xs font-medium text-slate-400">Esquema ACM Ideal (DVB-S2X)</span>
        <strong className="font-mono text-2xl font-bold tabular-nums text-sky-400">
          {acm ? acm.modcod : 'Calculando'}
        </strong>
        <span className="font-mono text-xs tabular-nums text-slate-400">
          {acm ? `Eficiência: ${acm.spectralEfficiency.toFixed(2)} bps/Hz` : 'Aguardando leitura RF'}
        </span>
      </article>

      <article className="flex flex-col gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-5 py-4">
        <span className="text-xs font-medium text-slate-400">Relação Sinal-Ruído (SNR)</span>
        <strong className={`font-mono text-2xl font-bold tabular-nums ${snrTone}`}>
          {data ? (
            <>
              {data.snrDb.toFixed(2)}
              <span className="ml-1.5 text-xs font-normal text-slate-400">dB</span>
            </>
          ) : (
            'Calculando'
          )}
        </strong>
        <span className="font-mono text-xs tabular-nums text-slate-400">
          {acm
            ? `Rain Fade: ${acm.rainFadeDb} dB · Margem ${acm.linkMarginDb} dB`
            : 'Aguardando leitura atmosférica'}
        </span>
      </article>

      <article className="flex flex-col gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-5 py-4">
        <span className="text-xs font-medium text-slate-400">Latência Ida e Volta (RTT)</span>
        <strong className="font-mono text-2xl font-bold tabular-nums text-slate-100">
          {orbital ? (
            <>
              {orbital.rttMs.toFixed(2)}
              <span className="ml-1.5 text-xs font-normal text-slate-400">ms</span>
            </>
          ) : (
            'Calculando'
          )}
        </strong>
        <span className="font-mono text-xs tabular-nums text-slate-400">
          {orbital ? `Doppler: ±${orbital.dopplerShiftKhz.toFixed(2)} kHz` : 'Aguardando órbita'}
        </span>
      </article>

      <article className="flex flex-col gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-5 py-4">
        <span className="text-xs font-medium text-slate-400">Vazão Líquida / Capacidade</span>
        <strong className="font-mono text-2xl font-bold tabular-nums text-slate-100">
          {acm ? (
            <>
              {acm.netThroughputMbps.toFixed(2)}
              <span className="ml-1.5 text-xs font-normal text-slate-400">Mbps</span>
            </>
          ) : (
            'Calculando'
          )}
        </strong>
        <span className="font-mono text-xs tabular-nums text-slate-400">
          {data ? `Limite Shannon: ${data.maxCapacityMbps.toFixed(2)} Mbps` : 'Aguardando canal'}
        </span>
      </article>
    </section>
  );
}

import { MODCOD_CATALOG, type LinkBudgetResult } from '../types/satellite';

interface LinkMetricsGridProps {
  data: LinkBudgetResult | null;
}

export function LinkMetricsGrid({ data }: LinkMetricsGridProps) {
  const orb = data?.orbital;
  const acm = data?.acm;

  return (
    <>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-lg border border-slate-800 bg-slate-900 p-5">
          <div className="mb-3 flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <h2 className="text-sm font-semibold text-slate-100">Orçamento de Enlace RF</h2>
            <span className="whitespace-nowrap font-mono text-xs text-slate-400">
              {data ? `${data.band} (${data.inputs.freqGhz} GHz)` : 'Ku (12.5 GHz)'}
            </span>
          </div>

          <div className="divide-y divide-slate-800/80 text-xs">
            <div className="flex items-center justify-between py-2.5">
              <span className="text-slate-400">Potência Efetiva (EIRP)</span>
              <strong className="font-mono font-semibold tabular-nums text-sky-400">
                {data ? `${data.eirpDbw.toFixed(2)} dBW` : 'Calculando'}
              </strong>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-slate-400">Perda no Espaço Livre (FSPL)</span>
              <strong className="font-mono font-semibold tabular-nums text-slate-100">
                {data ? `${data.fsplDb.toFixed(2)} dB` : 'Calculando'}
              </strong>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-slate-400">Sinal Recebido (RX Power)</span>
              <strong className="font-mono font-semibold tabular-nums text-slate-100">
                {data ? `${data.rxPowerDbw.toFixed(2)} dBW` : 'Calculando'}
              </strong>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-slate-400">Figura de Mérito (G/T)</span>
              <strong className="font-mono font-semibold tabular-nums text-slate-100">
                {data ? `${data.gtRatioDbk.toFixed(2)} dB/K` : 'Calculando'}
              </strong>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-slate-400">Relação Portadora/Ruído (C/N0)</span>
              <strong className="font-mono font-semibold tabular-nums text-slate-100">
                {data ? `${data.cn0Dbhz.toFixed(2)} dB-Hz` : 'Calculando'}
              </strong>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-slate-400">SNR Céu Claro vs. Chuva</span>
              <strong className="font-mono font-semibold tabular-nums text-slate-100">
                {data
                  ? `${data.clearSkySnrDb.toFixed(2)} / ${data.snrDb.toFixed(2)} dB`
                  : 'Calculando'}
              </strong>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-slate-400">Capacidade Máxima (Shannon)</span>
              <strong className="font-mono font-semibold tabular-nums text-sky-400">
                {data ? `${data.maxCapacityMbps.toFixed(2)} Mbps` : 'Calculando'}
              </strong>
            </div>
          </div>
        </section>

        <section className="rounded-lg border border-slate-800 bg-slate-900 p-5">
          <div className="mb-3 flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <h2 className="text-sm font-semibold text-slate-100">
              Rastreamento Orbital e Doppler
            </h2>
            <span className="whitespace-nowrap font-mono text-xs text-slate-400">
              {orb ? orb.orbitLabel : 'GEO'}
            </span>
          </div>

          <div className="divide-y divide-slate-800/80 text-xs">
            <div className="flex items-center justify-between py-2.5">
              <span className="text-slate-400">Altitude Orbital</span>
              <strong className="font-mono font-semibold tabular-nums text-slate-100">
                {orb ? `${orb.altitudeKm.toLocaleString('pt-BR')} km` : 'Calculando'}
              </strong>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-slate-400">Distância Inclinada (Slant Range)</span>
              <strong className="font-mono font-semibold tabular-nums text-slate-100">
                {orb ? `${orb.slantRangeKm.toLocaleString('pt-BR')} km` : 'Calculando'}
              </strong>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-slate-400">Latência Ida e Volta (RTT)</span>
              <strong className="font-mono font-semibold tabular-nums text-sky-400">
                {orb ? `${orb.rttMs.toFixed(2)} ms` : 'Calculando'}
              </strong>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-slate-400">Latência Unidirecional</span>
              <strong className="font-mono font-semibold tabular-nums text-slate-100">
                {orb ? `${orb.oneWayLatencyMs.toFixed(2)} ms` : 'Calculando'}
              </strong>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-slate-400">Desvio Doppler Máximo</span>
              <strong className="font-mono font-semibold tabular-nums text-slate-100">
                {orb ? `±${orb.dopplerShiftKhz.toFixed(2)} kHz` : 'Calculando'}
              </strong>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-slate-400">Velocidade Orbital</span>
              <strong className="font-mono font-semibold tabular-nums text-slate-100">
                {orb ? `${orb.orbitalVelocityKms.toFixed(3)} km/s` : 'Calculando'}
              </strong>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-slate-400">Período Orbital</span>
              <strong className="font-mono font-semibold tabular-nums text-slate-100">
                {orb ? `${orb.orbitalPeriodMin.toFixed(1)} min` : 'Calculando'}
              </strong>
            </div>
          </div>
        </section>
      </div>

      <section id="acm" className="rounded-lg border border-slate-800 bg-slate-900 p-5">
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <h2 className="text-sm font-semibold text-slate-100">
            Modulação e Codificação Adaptativa (ACM / DVB-S2X)
          </h2>
          <span className="whitespace-nowrap font-mono text-xs text-slate-400">
            {acm
              ? `${acm.rainMarginStatus} · Margem MODCOD ${acm.linkMarginDb} dB`
              : 'Aguardando cálculo ACM'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {MODCOD_CATALOG.map((item) => {
            const isActive = acm?.modcod === item.modcod;
            const isReachable = data ? data.snrDb >= item.minSnr : false;

            return (
              <div
                key={item.modcod}
                className={`rounded-md border px-3 py-2.5 transition-colors duration-150 ${
                  isActive
                    ? 'border-sky-400 bg-sky-500/10'
                    : 'border-slate-800 bg-slate-950'
                } ${!isReachable ? 'opacity-45' : ''}`}
              >
                <div className="font-mono text-xs font-bold text-slate-100">{item.modcod}</div>
                <div className="mt-1 font-mono text-[11px] tabular-nums text-slate-400">
                  {item.eff.toFixed(2)} bps/Hz · ≥ {item.minSnr.toFixed(1)} dB
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}

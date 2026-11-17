import { useEffect, useRef, useState } from 'react';
import type { TelemetryPoint } from '../types/satellite';

interface SignalTelemetryChartProps {
  series: TelemetryPoint[];
  lastSampleTime: string;
}

export function SignalTelemetryChart({ series, lastSampleTime }: SignalTelemetryChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoverIndex, setHoverIndex] = useState<number>(-1);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    function draw() {
      const target = canvasRef.current;
      if (!target) return;
      const rect = target.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const width = Math.max(300, Math.floor(rect.width));
      const height = Math.max(200, Math.floor(rect.height));

      if (target.width !== width * dpr || target.height !== height * dpr) {
        target.width = width * dpr;
        target.height = height * dpr;
      }

      const ctx = target.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const pad = { top: 22, right: 54, bottom: 26, left: 46 };
      const plotW = width - pad.left - pad.right;
      const plotH = height - pad.top - pad.bottom;

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const y = pad.top + (plotH * i) / 4;
        ctx.beginPath();
        ctx.moveTo(pad.left, y);
        ctx.lineTo(pad.left + plotW, y);
        ctx.stroke();
      }

      if (series.length === 0) return;

      const snrValues = series.map((p) => p.snr);
      const eirpValues = series.map((p) => p.eirp);

      const snrMin = Math.min(-5, Math.floor(Math.min(...snrValues) - 3));
      const snrMax = Math.max(25, Math.ceil(Math.max(...snrValues) + 3));
      const eirpMin = Math.floor(Math.min(...eirpValues) - 5);
      const eirpMax = Math.ceil(Math.max(...eirpValues) + 5);

      const ySnr = (val: number) => {
        const ratio = (val - snrMin) / Math.max(1, snrMax - snrMin);
        return pad.top + plotH - ratio * plotH;
      };

      const yEirp = (val: number) => {
        const ratio = (val - eirpMin) / Math.max(1, eirpMax - eirpMin);
        return pad.top + plotH - ratio * plotH;
      };

      const xPos = (idx: number) => {
        if (series.length === 1) return pad.left + plotW / 2;
        return pad.left + (idx / (series.length - 1)) * plotW;
      };

      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#38bdf8';
      for (let i = 0; i <= 4; i++) {
        const val = snrMax - ((snrMax - snrMin) * i) / 4;
        const y = pad.top + (plotH * i) / 4 + 4;
        ctx.fillText(`${val.toFixed(0)}dB`, pad.left - 6, y);
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = '#34d399';
      for (let i = 0; i <= 4; i++) {
        const val = eirpMax - ((eirpMax - eirpMin) * i) / 4;
        const y = pad.top + (plotH * i) / 4 + 4;
        ctx.fillText(`${val.toFixed(0)}dBW`, pad.left + plotW + 6, y);
      }

      if (2.5 >= snrMin && 2.5 <= snrMax) {
        const threshY = ySnr(2.5);
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pad.left, threshY);
        ctx.lineTo(pad.left + plotW, threshY);
        ctx.stroke();
        ctx.restore();
      }

      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      series.forEach((pt, idx) => {
        const x = xPos(idx);
        const y = yEirp(pt.eirp);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + plotH);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0.0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      series.forEach((pt, idx) => {
        const x = xPos(idx);
        const y = ySnr(pt.snr);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.lineTo(xPos(series.length - 1), pad.top + plotH);
      ctx.lineTo(xPos(0), pad.top + plotH);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      series.forEach((pt, idx) => {
        const x = xPos(idx);
        const y = ySnr(pt.snr);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      series.forEach((pt, idx) => {
        const x = xPos(idx);
        const yS = ySnr(pt.snr);
        ctx.fillStyle = idx === hoverIndex ? '#f8fafc' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(x, yS, idx === hoverIndex ? 4 : 2.3, 0, Math.PI * 2);
        ctx.fill();
      });

      if (hoverIndex >= 0 && hoverIndex < series.length) {
        const hx = xPos(hoverIndex);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(hx, pad.top);
        ctx.lineTo(hx, pad.top + plotH);
        ctx.stroke();
      }

      ctx.fillStyle = '#64748b';
      ctx.textAlign = 'left';
      ctx.fillText(series[0].time, pad.left, height - 8);
      ctx.textAlign = 'right';
      ctx.fillText(series[series.length - 1].time, pad.left + plotW, height - 8);
    }

    draw();
    window.addEventListener('resize', draw);
    return () => window.removeEventListener('resize', draw);
  }, [series, hoverIndex]);

  const activePoint =
    hoverIndex >= 0 && hoverIndex < series.length
      ? series[hoverIndex]
      : series.length > 0
        ? series[series.length - 1]
        : null;

  const hudText = activePoint
    ? `${hoverIndex >= 0 ? activePoint.time : 'Atual'} · SNR ${activePoint.snr.toFixed(2)} dB · EIRP ${activePoint.eirp.toFixed(2)} dBW`
    : 'Passe o cursor no gráfico para inspecionar';

  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900 p-5">
      <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <h2 className="text-sm font-semibold text-slate-100">
          Telemetria em Tempo Real (SNR e EIRP)
        </h2>
        <span className="whitespace-nowrap font-mono text-xs text-slate-400">
          {lastSampleTime ? `Última amostra: ${lastSampleTime}` : 'Aguardando amostra'}
        </span>
      </div>

      <div className="relative h-60 w-full overflow-hidden rounded-md border border-slate-800 bg-slate-950">
        <canvas
          ref={canvasRef}
          aria-label="Gráfico em tempo real de SNR e EIRP"
          onMouseMove={(e) => {
            if (series.length === 0) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const padLeft = 46;
            const padRight = 54;
            const plotW = Math.max(1, rect.width - padLeft - padRight);
            const relX = e.clientX - rect.left - padLeft;
            const ratio = Math.min(1, Math.max(0, relX / plotW));
            setHoverIndex(Math.round(ratio * (series.length - 1)));
          }}
          onMouseLeave={() => setHoverIndex(-1)}
          className="block h-full w-full cursor-crosshair"
        />
        <div className="pointer-events-none absolute top-2 right-2.5 rounded border border-slate-700 bg-slate-950/90 px-2 py-1 font-mono text-[11px] tabular-nums text-slate-100">
          {hudText}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-3 bg-sky-400" aria-hidden="true" />
          SNR (dB)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-3 bg-emerald-400" aria-hidden="true" />
          EIRP (dBW)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-3 bg-amber-400" aria-hidden="true" />
          Limiar QPSK 1/2 (2.5 dB)
        </span>
      </div>
    </section>
  );
}

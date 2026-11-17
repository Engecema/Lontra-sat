import type {
  DiagnosticCheck,
  GatewayTelemetryResponse,
  HistoryRecord,
  LinkInputs
} from '../types/satellite';

interface GatewayAndHistoryProps {
  telemetry: GatewayTelemetryResponse | null;
  diagnostics: DiagnosticCheck[];
  diagLoading: boolean;
  history: HistoryRecord[];
  onRunDiagnostics: () => void;
  onLoadHistoryItem: (inputs: LinkInputs) => void;
  onClearHistory: () => void;
}

export function GatewayAndHistory({
  telemetry,
  diagnostics,
  diagLoading,
  history,
  onRunDiagnostics,
  onLoadHistoryItem,
  onClearHistory
}: GatewayAndHistoryProps) {
  const gw = telemetry?.gateway;
  const gwOk = gw?.status === 'OPERACIONAL';

  return (
    <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      <section id="gateway" className="rounded-lg border border-slate-800 bg-slate-900 p-5 xl:col-span-5">
        <div className="mb-3 flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <h2 className="text-sm font-semibold text-slate-100">
            Gateway IP e Diagnóstico de Rede
          </h2>
          <button
            type="button"
            onClick={onRunDiagnostics}
            disabled={diagLoading}
            className="whitespace-nowrap shrink-0 cursor-pointer rounded border border-slate-700 px-2.5 py-1 text-xs font-semibold text-sky-400 transition-colors duration-150 hover:border-sky-400 hover:bg-sky-500/10 disabled:opacity-60"
          >
            {diagLoading ? 'Executando...' : 'Executar Diagnóstico'}
          </button>
        </div>

        <div className="divide-y divide-slate-800/80 text-xs">
          <div className="flex items-center justify-between py-2.5">
            <span className="text-slate-400">Estado do Gateway</span>
            <strong className={`font-mono font-semibold ${gwOk ? 'text-emerald-400' : 'text-rose-400'}`}>
              {gw ? gw.status : 'Aguardando leitura'}
            </strong>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-slate-400">Política de QoS</span>
            <strong className="font-mono font-semibold text-slate-100">
              {gw ? gw.qosPolicy : 'Aguardando leitura'}
            </strong>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-slate-400">Jitter Estimado / Perda</span>
            <strong className="font-mono font-semibold tabular-nums text-slate-100">
              {gw ? `${gw.jitterMs} ms / ${gw.packetLossPct}%` : 'Aguardando leitura'}
            </strong>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-slate-400">Uptime / Memória Processo</span>
            <strong className="font-mono font-semibold tabular-nums text-slate-100">
              {telemetry && gw
                ? `${telemetry.uptimeSeconds}s / ${gw.memoryRssMb} MB`
                : 'Aguardando leitura'}
            </strong>
          </div>
        </div>

        <div className="mt-3 space-y-2">
          {diagLoading ? (
            <div className="py-6 text-center text-xs text-slate-400">
              Executando varredura e diagnóstico do Gateway...
            </div>
          ) : diagnostics.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500">
              Execute o diagnóstico para inspecionar os subsistemas locais.
            </div>
          ) : (
            diagnostics.map((chk) => {
              const statusTone =
                chk.status === 'OK'
                  ? 'text-emerald-400'
                  : chk.status === 'ALERTA'
                    ? 'text-amber-400'
                    : 'text-rose-400';

              return (
                <div
                  key={chk.component}
                  className="flex items-start justify-between gap-3 rounded-md border border-slate-800 bg-slate-950 px-3 py-2.5"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-100">{chk.component}</div>
                    <div className="mt-0.5 text-xs text-slate-400">{chk.detail}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className={`text-xs font-bold ${statusTone}`}>{chk.status}</div>
                    <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                      {chk.latencyMs} ms
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      <section id="historico" className="rounded-lg border border-slate-800 bg-slate-900 p-5 xl:col-span-7">
        <div className="mb-3 flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <h2 className="text-sm font-semibold text-slate-100">
            Histórico de Simulações (Servidor JSON)
          </h2>
          <button
            type="button"
            onClick={onClearHistory}
            className="whitespace-nowrap shrink-0 cursor-pointer rounded border border-slate-700 px-2.5 py-1 text-xs font-semibold text-sky-400 transition-colors duration-150 hover:border-sky-400 hover:bg-sky-500/10"
          >
            Limpar Histórico
          </button>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-700 text-left text-slate-400">
                <th className="whitespace-nowrap px-2.5 py-2 font-semibold">Horário</th>
                <th className="whitespace-nowrap px-2.5 py-2 font-semibold">Órbita</th>
                <th className="whitespace-nowrap px-2.5 py-2 font-semibold">Freq</th>
                <th className="whitespace-nowrap px-2.5 py-2 font-semibold">EIRP</th>
                <th className="whitespace-nowrap px-2.5 py-2 font-semibold">SNR</th>
                <th className="whitespace-nowrap px-2.5 py-2 font-semibold">MODCOD</th>
                <th className="whitespace-nowrap px-2.5 py-2 font-semibold">RTT</th>
                <th className="whitespace-nowrap px-2.5 py-2 font-semibold">Vazão</th>
                <th className="whitespace-nowrap px-2.5 py-2 font-semibold">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {history.map((item) => {
                const timeStr = new Date(item.timestamp).toLocaleTimeString('pt-BR', {
                  hour12: false
                });
                return (
                  <tr key={item.id} className="hover:bg-sky-500/5">
                    <td className="whitespace-nowrap px-2.5 py-2 font-mono tabular-nums text-slate-200">
                      {timeStr}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2 font-mono text-slate-200">
                      {item.orbitType}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2 font-mono tabular-nums text-slate-200">
                      {item.inputs.freqGhz} GHz
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2 font-mono tabular-nums text-slate-200">
                      {item.summary.eirpDbw} dBW
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2 font-mono tabular-nums text-slate-200">
                      {item.summary.snrDb} dB
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2 font-mono text-slate-200">
                      {item.summary.modcod}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2 font-mono tabular-nums text-slate-200">
                      {item.summary.rttMs} ms
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2 font-mono tabular-nums text-slate-200">
                      {item.summary.netThroughputMbps} Mbps
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2">
                      <button
                        type="button"
                        onClick={() => onLoadHistoryItem(item.inputs)}
                        className="cursor-pointer rounded border border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-sky-400 transition-colors duration-150 hover:border-sky-400 hover:bg-sky-500/10"
                      >
                        Carregar
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {history.length === 0 && (
            <div className="py-8 text-center text-xs text-slate-500">
              Nenhuma simulação registrada em disco ainda.
            </div>
          )}
        </div>
      </section>
    </section>
  );
}

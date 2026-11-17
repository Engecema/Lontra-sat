import type { LinkInputs, OrbitMode } from '../types/satellite';

interface RfControlsPanelProps {
  inputs: LinkInputs;
  band: string;
  orbitMode: OrbitMode;
  onChangeField: <K extends keyof LinkInputs>(key: K, value: LinkInputs[K], triggerCalc?: boolean) => void;
  onSelectCustomOrbit: () => void;
  onCalculateAndSave: () => void;
  onSimulateRainStorm: () => void;
  onResetDefaults: () => void;
}

export function RfControlsPanel({
  inputs,
  band,
  onChangeField,
  onSelectCustomOrbit,
  onCalculateAndSave,
  onSimulateRainStorm,
  onResetDefaults
}: RfControlsPanelProps) {
  return (
    <aside className="rounded-lg border border-slate-800 bg-slate-900 p-5">
      <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <h2 className="text-sm font-semibold text-slate-100">Parâmetros do Enlace e Órbita</h2>
        <span className="whitespace-nowrap font-mono text-xs text-slate-400">Banda {band}</span>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onCalculateAndSave();
        }}
        className="space-y-4"
      >
        <div>
          <h3 className="mb-2.5 text-xs font-semibold text-sky-400">
            Mecânica Orbital e Rastreamento
          </h3>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="distanceKm" className="mb-1 block text-xs text-slate-400">
                Altitude (km)
              </label>
              <input
                id="distanceKm"
                type="number"
                min={160}
                max={50000}
                step={1}
                value={inputs.distanceKm}
                onChange={(e) => {
                  onSelectCustomOrbit();
                  onChangeField('distanceKm', Number(e.target.value) || 35786, false);
                }}
                onBlur={() => onChangeField('distanceKm', inputs.distanceKm, true)}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-sm tabular-nums text-slate-100 focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="elevationDeg" className="mb-1 block text-xs text-slate-400">
                Elevação (°)
              </label>
              <input
                id="elevationDeg"
                type="number"
                min={5}
                max={90}
                step={1}
                value={inputs.elevationDeg}
                onChange={(e) => {
                  const clamped = Math.min(90, Math.max(5, Number(e.target.value) || 35));
                  onChangeField('elevationDeg', clamped, false);
                }}
                onBlur={() => onChangeField('elevationDeg', inputs.elevationDeg, true)}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-sm tabular-nums text-slate-100 focus:border-sky-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-2.5">
            <label htmlFor="elevationSlider" className="mb-1 flex items-center justify-between text-xs text-slate-400">
              <span>Ajuste Fino de Elevação</span>
              <span className="font-mono tabular-nums text-slate-200">{inputs.elevationDeg}°</span>
            </label>
            <input
              id="elevationSlider"
              type="range"
              min={5}
              max={90}
              step={1}
              value={inputs.elevationDeg}
              onChange={(e) => onChangeField('elevationDeg', Number(e.target.value), true)}
              className="w-full cursor-pointer accent-sky-400"
            />
          </div>
        </div>

        <div>
          <h3 className="mb-2.5 text-xs font-semibold text-sky-400">Subsistema RF e Antenas</h3>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="freqGhz" className="mb-1 block text-xs text-slate-400">
                Frequência (GHz)
              </label>
              <input
                id="freqGhz"
                type="number"
                min={0.3}
                max={100}
                step={0.1}
                value={inputs.freqGhz}
                onChange={(e) => onChangeField('freqGhz', Number(e.target.value) || 12.5, true)}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-sm tabular-nums text-slate-100 focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="txPowerWatts" className="mb-1 block text-xs text-slate-400">
                Potência HPA (W)
              </label>
              <input
                id="txPowerWatts"
                type="number"
                min={0.1}
                max={5000}
                step={0.5}
                value={inputs.txPowerWatts}
                onChange={(e) => onChangeField('txPowerWatts', Number(e.target.value) || 20, true)}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-sm tabular-nums text-slate-100 focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="txDishMeters" className="mb-1 block text-xs text-slate-400">
                Antena TX (m)
              </label>
              <input
                id="txDishMeters"
                type="number"
                min={0.1}
                max={30}
                step={0.1}
                value={inputs.txDishMeters}
                onChange={(e) => onChangeField('txDishMeters', Number(e.target.value) || 1.2, true)}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-sm tabular-nums text-slate-100 focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="rxDishMeters" className="mb-1 block text-xs text-slate-400">
                Antena RX (m)
              </label>
              <input
                id="rxDishMeters"
                type="number"
                min={0.1}
                max={30}
                step={0.1}
                value={inputs.rxDishMeters}
                onChange={(e) => onChangeField('rxDishMeters', Number(e.target.value) || 0.9, true)}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-sm tabular-nums text-slate-100 focus:border-sky-400 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div>
          <h3 className="mb-2.5 text-xs font-semibold text-sky-400">
            Canal Atmosférico e Receptor
          </h3>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="bandwidthMhz" className="mb-1 block text-xs text-slate-400">
                Largura Banda (MHz)
              </label>
              <input
                id="bandwidthMhz"
                type="number"
                min={0.1}
                max={500}
                step={1}
                value={inputs.bandwidthMhz}
                onChange={(e) => onChangeField('bandwidthMhz', Number(e.target.value) || 36, true)}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-sm tabular-nums text-slate-100 focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="rainFadeDb" className="mb-1 block text-xs text-slate-400">
                Rain Fade (dB)
              </label>
              <input
                id="rainFadeDb"
                type="number"
                min={0}
                max={30}
                step={0.5}
                value={inputs.rainFadeDb}
                onChange={(e) => onChangeField('rainFadeDb', Math.max(0, Number(e.target.value) || 0), true)}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-sm tabular-nums text-slate-100 focus:border-sky-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-2.5">
            <label htmlFor="systemTempKelvin" className="mb-1 block text-xs text-slate-400">
              Temperatura de Ruído do Sistema (K)
            </label>
            <input
              id="systemTempKelvin"
              type="number"
              min={20}
              max={1000}
              step={5}
              value={inputs.systemTempKelvin}
              onChange={(e) => onChangeField('systemTempKelvin', Number(e.target.value) || 120, true)}
              className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-sm tabular-nums text-slate-100 focus:border-sky-400 focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-2 pt-2">
          <button
            type="submit"
            className="w-full cursor-pointer rounded-md bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-sky-700"
          >
            Calcular e Registrar Simulação
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onSimulateRainStorm}
              className="whitespace-nowrap cursor-pointer rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-300 transition-colors duration-150 hover:border-sky-400 hover:text-slate-100"
            >
              Simular Chuva (+6 dB)
            </button>
            <button
              type="button"
              onClick={onResetDefaults}
              className="whitespace-nowrap cursor-pointer rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-300 transition-colors duration-150 hover:border-sky-400 hover:text-slate-100"
            >
              Restaurar Padrão
            </button>
          </div>
        </div>
      </form>
    </aside>
  );
}

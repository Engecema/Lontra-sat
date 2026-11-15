const C = 299792458;
const K_BOLTZMANN_DBW = -228.6;

function calcAntennaGainDb(diameterMeters, freqGhz, efficiency = 0.65) {
  const safeDiam = Math.max(0.1, Number(diameterMeters) || 1.2);
  const safeFreq = Math.max(0.3, Number(freqGhz) || 12.5);
  const lambda = C / (safeFreq * 1e9);
  const gainLinear = efficiency * Math.pow((Math.PI * safeDiam) / lambda, 2);
  return 10 * Math.log10(gainLinear);
}

function calcFsplDb(distanceKm, freqGhz) {
  const safeDist = Math.max(100, Number(distanceKm) || 35786);
  const safeFreq = Math.max(0.3, Number(freqGhz) || 12.5);
  return 92.45 + 20 * Math.log10(safeDist) + 20 * Math.log10(safeFreq);
}

function calculateLinkBudget({
  freqGhz = 12.5,
  distanceKm = 35786,
  txPowerWatts = 20,
  txDishMeters = 1.2,
  rxDishMeters = 0.9,
  systemTempKelvin = 120,
  bandwidthMhz = 36,
  rainFadeDb = 2.5
} = {}) {
  const safeWatts = Math.max(0.1, Number(txPowerWatts) || 20);
  const safeTemp = Math.max(20, Number(systemTempKelvin) || 120);
  const safeBw = Math.max(0.1, Number(bandwidthMhz) || 36);
  const safeRain = Math.max(0, Number(rainFadeDb) || 2.5);

  const txPowerDbw = 10 * Math.log10(safeWatts);
  const txGainDb = calcAntennaGainDb(txDishMeters, freqGhz);
  const eirpDbw = txPowerDbw + txGainDb;
  const fsplDb = calcFsplDb(distanceKm, freqGhz);
  const rxGainDb = calcAntennaGainDb(rxDishMeters, freqGhz);
  const rxPowerDbw = eirpDbw - fsplDb - safeRain + rxGainDb;
  const gtRatioDbk = rxGainDb - 10 * Math.log10(safeTemp);
  const cn0Dbhz = eirpDbw - fsplDb - safeRain + gtRatioDbk - K_BOLTZMANN_DBW;
  const snrDb = cn0Dbhz - 10 * Math.log10(safeBw * 1e6);
  const snrLinear = Math.pow(10, snrDb / 10);
  const maxCapacityMbps = safeBw * Math.log2(1 + Math.max(0, snrLinear));

  const band = freqGhz >= 18 ? 'Ka' : freqGhz >= 10.7 ? 'Ku' : freqGhz >= 3.7 ? 'C' : 'L';

  return {
    band,
    eirpDbw: Number(eirpDbw.toFixed(2)),
    fsplDb: Number(fsplDb.toFixed(2)),
    rxPowerDbw: Number(rxPowerDbw.toFixed(2)),
    cn0Dbhz: Number(cn0Dbhz.toFixed(2)),
    snrDb: Number(snrDb.toFixed(2)),
    maxCapacityMbps: Number(maxCapacityMbps.toFixed(2))
  };
}

module.exports = { calculateLinkBudget };

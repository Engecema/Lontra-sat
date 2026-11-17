const C = 299792458; // Velocidade da luz (m/s)
const K_BOLTZMANN_DBW = -228.6; // Constante de Boltzmann em dBW/K/Hz
const EARTH_RADIUS_KM = 6371; // Raio médio da Terra (km)
const EARTH_MU_KM3_S2 = 398600.4418; // Parâmetro gravitacional padrão da Terra (km³/s²)

const ORBIT_PRESETS = {
  LEO: { label: 'LEO (Órbita Baixa)', altitudeKm: 550, defaultElevationDeg: 45 },
  MEO: { label: 'MEO (Órbita Média)', altitudeKm: 8000, defaultElevationDeg: 40 },
  GEO: { label: 'GEO (Geoestacionária)', altitudeKm: 35786, defaultElevationDeg: 35 }
};

const DVBS2X_MODCODS = [
  { modcod: '32APSK 3/4', modulation: '32APSK', codeRate: '3/4', minSnrDb: 17.5, spectralEfficiency: 3.70 },
  { modcod: '16APSK 4/5', modulation: '16APSK', codeRate: '4/5', minSnrDb: 15.0, spectralEfficiency: 3.17 },
  { modcod: '16APSK 2/3', modulation: '16APSK', codeRate: '2/3', minSnrDb: 12.8, spectralEfficiency: 2.64 },
  { modcod: '8PSK 3/4', modulation: '8PSK', codeRate: '3/4', minSnrDb: 10.5, spectralEfficiency: 2.23 },
  { modcod: '8PSK 2/3', modulation: '8PSK', codeRate: '2/3', minSnrDb: 8.0, spectralEfficiency: 1.98 },
  { modcod: 'QPSK 3/4', modulation: 'QPSK', codeRate: '3/4', minSnrDb: 5.5, spectralEfficiency: 1.49 },
  { modcod: 'QPSK 1/2', modulation: 'QPSK', codeRate: '1/2', minSnrDb: 2.5, spectralEfficiency: 0.99 },
  { modcod: 'QPSK 1/4 (VL-SNR)', modulation: 'QPSK', codeRate: '1/4', minSnrDb: -2.0, spectralEfficiency: 0.49 }
];

function clampNumber(value, fallback, min, max) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function calcAntennaGainDb(diameterMeters, freqGhz, efficiency = 0.65) {
  const safeDiam = clampNumber(diameterMeters, 1.2, 0.1, 30);
  const safeFreq = clampNumber(freqGhz, 12.5, 0.3, 100);
  const lambda = C / (safeFreq * 1e9);
  const gainLinear = efficiency * Math.pow((Math.PI * safeDiam) / lambda, 2);
  return 10 * Math.log10(gainLinear);
}

function calcSlantRangeKm(altitudeKm, elevationDeg) {
  const h = clampNumber(altitudeKm, 35786, 160, 50000);
  const elevRad = (clampNumber(elevationDeg, 35, 5, 90) * Math.PI) / 180;
  const rOrbit = EARTH_RADIUS_KM + h;
  const sinElev = Math.sin(elevRad);
  const cosElev = Math.cos(elevRad);
  return Math.sqrt(rOrbit * rOrbit - Math.pow(EARTH_RADIUS_KM * cosElev, 2)) - EARTH_RADIUS_KM * sinElev;
}

function calcFsplDb(distanceKm, freqGhz) {
  const safeDist = clampNumber(distanceKm, 35786, 100, 100000);
  const safeFreq = clampNumber(freqGhz, 12.5, 0.3, 100);
  return 92.45 + 20 * Math.log10(safeDist) + 20 * Math.log10(safeFreq);
}

function inferOrbitType(altitudeKm, requestedType) {
  if (
    typeof requestedType === 'string' &&
    Object.prototype.hasOwnProperty.call(ORBIT_PRESETS, requestedType)
  ) {
    return requestedType;
  }
  if (Math.abs(altitudeKm - 35786) <= 150) return 'GEO';
  if (altitudeKm <= 2000) return 'LEO';
  if (altitudeKm <= 20000) return 'MEO';
  return 'GEO';
}

function calcOrbitalDynamics(altitudeKm, elevationDeg, freqGhz, orbitType) {
  const h = clampNumber(altitudeKm, 35786, 160, 50000);
  const elevDeg = clampNumber(elevationDeg, 35, 5, 90);
  const freqHz = clampNumber(freqGhz, 12.5, 0.3, 100) * 1e9;
  const rOrbit = EARTH_RADIUS_KM + h;

  const slantRangeKm = calcSlantRangeKm(h, elevDeg);
  // Latência de ida e volta (RTT) propagação RF: 2 * d / c
  const rttMs = ((2 * slantRangeKm * 1000) / C) * 1000;
  const oneWayLatencyMs = rttMs / 2;

  const orbitalVelocityKms = Math.sqrt(EARTH_MU_KM3_S2 / rOrbit);
  const orbitalPeriodMin = (2 * Math.PI * Math.sqrt(Math.pow(rOrbit, 3) / EARTH_MU_KM3_S2)) / 60;

  // Satélites GEO são estacionários em relação à estação terrestre (apenas deriva residual mínima)
  const isGeo = orbitType === 'GEO' && Math.abs(h - 35786) <= 150;
  const elevRad = (elevDeg * Math.PI) / 180;
  const radialVelocityKms = isGeo
    ? 0.002
    : orbitalVelocityKms * (EARTH_RADIUS_KM / rOrbit) * Math.cos(elevRad);

  const dopplerShiftKhz = ((radialVelocityKms * 1000) / C) * freqHz / 1000;

  let horizonStatus = 'Visibilidade Nominal';
  if (elevDeg < 10) {
    horizonStatus = 'Elevação Baixa (Risco de Obstrução)';
  } else if (elevDeg < 20) {
    horizonStatus = 'Elevação Moderada';
  }

  return {
    orbitType,
    orbitLabel: ORBIT_PRESETS[orbitType] ? ORBIT_PRESETS[orbitType].label : 'Órbita Personalizada',
    altitudeKm: Number(h.toFixed(1)),
    elevationDeg: Number(elevDeg.toFixed(1)),
    slantRangeKm: Number(slantRangeKm.toFixed(2)),
    oneWayLatencyMs: Number(oneWayLatencyMs.toFixed(2)),
    rttMs: Number(rttMs.toFixed(2)),
    orbitalVelocityKms: Number(orbitalVelocityKms.toFixed(3)),
    orbitalPeriodMin: Number(orbitalPeriodMin.toFixed(1)),
    dopplerShiftKhz: Number(dopplerShiftKhz.toFixed(2)),
    horizonStatus
  };
}

function selectAdaptiveModcod(snrDb, bandwidthMhz, rainFadeDb) {
  let chosen = null;
  for (const candidate of DVBS2X_MODCODS) {
    if (snrDb >= candidate.minSnrDb) {
      chosen = candidate;
      break;
    }
  }

  if (!chosen) {
    const deficit = Number((snrDb - (-2.0)).toFixed(2));
    return {
      modcod: 'SEM SINAL (Link Down)',
      modulation: 'Nenhuma',
      codeRate: '-',
      spectralEfficiency: 0,
      minSnrDb: -2.0,
      netThroughputMbps: 0,
      linkMarginDb: deficit,
      rainFadeDb: Number(rainFadeDb.toFixed(2)),
      rainMarginStatus: 'CRÍTICO'
    };
  }

  // Fator de roll-off e cabeçalho DVB-S2X (~0.92)
  const netThroughputMbps = bandwidthMhz * chosen.spectralEfficiency * 0.92;
  const linkMarginDb = snrDb - chosen.minSnrDb;
  // Margem de chuva disponível acima do limiar mínimo de sincronismo (QPSK 1/4 = -2.0 dB)
  const totalFadeMarginDb = snrDb - (-2.0);

  let rainMarginStatus = 'NOMINAL';
  if (totalFadeMarginDb < 2.0 || linkMarginDb < 1.0) {
    rainMarginStatus = 'ATENÇÃO';
  }
  if (snrDb < -2.0) {
    rainMarginStatus = 'CRÍTICO';
  }

  return {
    modcod: chosen.modcod,
    modulation: chosen.modulation,
    codeRate: chosen.codeRate,
    spectralEfficiency: Number(chosen.spectralEfficiency.toFixed(2)),
    minSnrDb: chosen.minSnrDb,
    netThroughputMbps: Number(netThroughputMbps.toFixed(2)),
    linkMarginDb: Number(linkMarginDb.toFixed(2)),
    totalFadeMarginDb: Number(totalFadeMarginDb.toFixed(2)),
    rainFadeDb: Number(rainFadeDb.toFixed(2)),
    rainMarginStatus
  };
}

function calculateLinkBudget({
  freqGhz = 12.5,
  distanceKm = 35786,
  orbitType,
  elevationDeg = 35,
  txPowerWatts = 20,
  txDishMeters = 1.2,
  rxDishMeters = 0.9,
  systemTempKelvin = 120,
  bandwidthMhz = 36,
  rainFadeDb = 2.5
} = {}) {
  const safeFreq = clampNumber(freqGhz, 12.5, 0.3, 100);
  const safeAltitude = clampNumber(distanceKm, 35786, 160, 50000);
  const resolvedOrbit = inferOrbitType(safeAltitude, orbitType);
  const safeElev = clampNumber(elevationDeg, 35, 5, 90);
  const safeWatts = clampNumber(txPowerWatts, 20, 0.1, 5000);
  const safeTxDish = clampNumber(txDishMeters, 1.2, 0.1, 30);
  const safeRxDish = clampNumber(rxDishMeters, 0.9, 0.1, 30);
  const safeTemp = clampNumber(systemTempKelvin, 120, 20, 1000);
  const safeBw = clampNumber(bandwidthMhz, 36, 0.1, 500);
  const safeRain = clampNumber(rainFadeDb, 2.5, 0, 30);

  const orbital = calcOrbitalDynamics(safeAltitude, safeElev, safeFreq, resolvedOrbit);

  const txPowerDbw = 10 * Math.log10(safeWatts);
  const txGainDb = calcAntennaGainDb(safeTxDish, safeFreq);
  const eirpDbw = txPowerDbw + txGainDb;
  const fsplDb = calcFsplDb(orbital.slantRangeKm, safeFreq);
  const rxGainDb = calcAntennaGainDb(safeRxDish, safeFreq);
  const rxPowerDbw = eirpDbw - fsplDb - safeRain + rxGainDb;
  const gtRatioDbk = rxGainDb - 10 * Math.log10(safeTemp);
  const cn0Dbhz = eirpDbw - fsplDb - safeRain + gtRatioDbk - K_BOLTZMANN_DBW;
  const snrDb = cn0Dbhz - 10 * Math.log10(safeBw * 1e6);
  const clearSkySnrDb = snrDb + safeRain;
  const snrLinear = Math.pow(10, snrDb / 10);
  const maxCapacityMbps = safeBw * Math.log2(1 + Math.max(0, snrLinear));

  const band = safeFreq >= 18 ? 'Ka' : safeFreq >= 10.7 ? 'Ku' : safeFreq >= 3.7 ? 'C' : 'L';
  const acm = selectAdaptiveModcod(snrDb, safeBw, safeRain);

  return {
    band,
    eirpDbw: Number(eirpDbw.toFixed(2)),
    fsplDb: Number(fsplDb.toFixed(2)),
    rxPowerDbw: Number(rxPowerDbw.toFixed(2)),
    gtRatioDbk: Number(gtRatioDbk.toFixed(2)),
    cn0Dbhz: Number(cn0Dbhz.toFixed(2)),
    snrDb: Number(snrDb.toFixed(2)),
    clearSkySnrDb: Number(clearSkySnrDb.toFixed(2)),
    maxCapacityMbps: Number(maxCapacityMbps.toFixed(2)),
    orbital,
    acm,
    inputs: {
      freqGhz: safeFreq,
      distanceKm: safeAltitude,
      orbitType: resolvedOrbit,
      elevationDeg: safeElev,
      txPowerWatts: safeWatts,
      txDishMeters: safeTxDish,
      rxDishMeters: safeRxDish,
      systemTempKelvin: safeTemp,
      bandwidthMhz: safeBw,
      rainFadeDb: safeRain
    }
  };
}

module.exports = { calculateLinkBudget, ORBIT_PRESETS, DVBS2X_MODCODS };

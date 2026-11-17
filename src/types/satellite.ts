export type OrbitMode = 'LEO' | 'MEO' | 'GEO' | 'CUSTOM';

export type RainMarginStatus = 'NOMINAL' | 'ATENÇÃO' | 'CRÍTICO';

export interface UserProfile {
  id: string;
  username: string;
  email: string;
  role: string;
}

export interface AuthStatusResponse {
  ok: boolean;
  hasUsers: boolean;
  hasAdmin: boolean;
  bootstrapRequired: boolean;
}

export interface LinkInputs {
  freqGhz: number;
  distanceKm: number;
  orbitType?: 'LEO' | 'MEO' | 'GEO';
  elevationDeg: number;
  txPowerWatts: number;
  txDishMeters: number;
  rxDishMeters: number;
  bandwidthMhz: number;
  rainFadeDb: number;
  systemTempKelvin: number;
}

export interface OrbitalMetrics {
  orbitType: 'LEO' | 'MEO' | 'GEO';
  orbitLabel: string;
  altitudeKm: number;
  elevationDeg: number;
  slantRangeKm: number;
  oneWayLatencyMs: number;
  rttMs: number;
  orbitalVelocityKms: number;
  orbitalPeriodMin: number;
  dopplerShiftKhz: number;
  horizonStatus: string;
}

export interface AcmMetrics {
  modcod: string;
  modulation: string;
  codeRate: string;
  spectralEfficiency: number;
  minSnrDb: number;
  netThroughputMbps: number;
  linkMarginDb: number;
  totalFadeMarginDb?: number;
  rainFadeDb: number;
  rainMarginStatus: RainMarginStatus;
}

export interface LinkBudgetResult {
  ok?: boolean;
  band: string;
  eirpDbw: number;
  fsplDb: number;
  rxPowerDbw: number;
  gtRatioDbk: number;
  cn0Dbhz: number;
  snrDb: number;
  clearSkySnrDb: number;
  maxCapacityMbps: number;
  orbital: OrbitalMetrics;
  acm: AcmMetrics;
  inputs: LinkInputs;
}

export interface TelemetryPoint {
  time: string;
  snr: number;
  eirp: number;
}

export interface GatewayTelemetryResponse {
  ok: boolean;
  system: string;
  environment: string;
  uptimeSeconds: number;
  timestamp: string;
  gateway: {
    status: string;
    qosPolicy: string;
    activeModcod: string;
    currentSnrDb: number;
    currentEirpDbw: number;
    rttMs: number;
    jitterMs: number;
    packetLossPct: number;
    memoryRssMb: number;
    historyCount: number;
  };
}

export interface DiagnosticCheck {
  component: string;
  status: 'OK' | 'ALERTA' | 'FALHA';
  latencyMs: number;
  detail: string;
}

export interface HistoryRecord {
  id: string;
  timestamp: string;
  createdBy: string;
  orbitType: string;
  band: string;
  inputs: LinkInputs;
  summary: {
    eirpDbw: number;
    fsplDb: number;
    snrDb: number;
    maxCapacityMbps: number;
    rttMs: number;
    dopplerShiftKhz: number;
    slantRangeKm: number;
    modcod: string;
    spectralEfficiency: number;
    netThroughputMbps: number;
    rainMarginStatus: RainMarginStatus;
  };
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  eventType: string;
  username: string;
  ip: string;
  detail: string;
}

export const ORBIT_PRESETS: Record<'LEO' | 'MEO' | 'GEO', { distanceKm: number; elevationDeg: number; label: string }> = {
  LEO: { distanceKm: 550, elevationDeg: 45, label: 'LEO · 550 km' },
  MEO: { distanceKm: 8000, elevationDeg: 40, label: 'MEO · 8.000 km' },
  GEO: { distanceKm: 35786, elevationDeg: 35, label: 'GEO · 35.786 km' }
};

export const MODCOD_CATALOG = [
  { modcod: '32APSK 3/4', minSnr: 17.5, eff: 3.70 },
  { modcod: '16APSK 4/5', minSnr: 15.0, eff: 3.17 },
  { modcod: '16APSK 2/3', minSnr: 12.8, eff: 2.64 },
  { modcod: '8PSK 3/4', minSnr: 10.5, eff: 2.23 },
  { modcod: '8PSK 2/3', minSnr: 8.0, eff: 1.98 },
  { modcod: 'QPSK 3/4', minSnr: 5.5, eff: 1.49 },
  { modcod: 'QPSK 1/2', minSnr: 2.5, eff: 0.99 },
  { modcod: 'QPSK 1/4 (VL-SNR)', minSnr: -2.0, eff: 0.49 }
] as const;

export const DEFAULT_LINK_INPUTS: LinkInputs = {
  freqGhz: 12.5,
  distanceKm: 35786,
  orbitType: 'GEO',
  elevationDeg: 35,
  txPowerWatts: 20,
  txDishMeters: 1.2,
  rxDishMeters: 0.9,
  bandwidthMhz: 36,
  rainFadeDb: 2.5,
  systemTempKelvin: 120
};

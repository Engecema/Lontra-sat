import { useCallback, useEffect, useState } from 'react';
import { AuthView } from './components/AuthView';
import { GatewayAndHistory } from './components/GatewayAndHistory';
import { Header } from './components/Header';
import { KpiStrip } from './components/KpiStrip';
import { LinkMetricsGrid } from './components/LinkMetricsGrid';
import { OrbitGeometryDiagram } from './components/OrbitGeometryDiagram';
import { RfControlsPanel } from './components/RfControlsPanel';
import { SecurityAdminPanel } from './components/SecurityAdminPanel';
import { SignalTelemetryChart } from './components/SignalTelemetryChart';
import { TelemetryRibbon } from './components/TelemetryRibbon';
import { apiFetch, clearAuthTokens, setAuthTokens } from './lib/api';
import {
  DEFAULT_LINK_INPUTS,
  ORBIT_PRESETS,
  type AuditEvent,
  type DiagnosticCheck,
  type GatewayTelemetryResponse,
  type HistoryRecord,
  type LinkBudgetResult,
  type LinkInputs,
  type OrbitMode,
  type TelemetryPoint,
  type UserProfile
} from './types/satellite';

const MAX_SERIES_POINTS = 28;

export function App() {
  const [bootstrapping, setBootstrapping] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);

  const [inputs, setInputs] = useState<LinkInputs>(DEFAULT_LINK_INPUTS);
  const [orbitMode, setOrbitMode] = useState<OrbitMode>('GEO');
  const [linkResult, setLinkResult] = useState<LinkBudgetResult | null>(null);
  const [offline, setOffline] = useState(false);

  const [telemetrySeries, setTelemetrySeries] = useState<TelemetryPoint[]>([]);
  const [lastSampleTime, setLastSampleTime] = useState('');
  const [gatewayTelemetry, setGatewayTelemetry] = useState<GatewayTelemetryResponse | null>(null);

  const [diagnostics, setDiagnostics] = useState<DiagnosticCheck[]>([]);
  const [diagLoading, setDiagLoading] = useState(false);

  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [inviteExpiresAt, setInviteExpiresAt] = useState<string | null>(null);

  const exitToLogin = useCallback(() => {
    clearAuthTokens();
    setUser(null);
    setTelemetrySeries([]);
    setLastSampleTime('');
    setGatewayTelemetry(null);
    setInviteCode(null);
    setInviteExpiresAt(null);
  }, []);

  const pushTelemetryPoint = useCallback((snrDb: number, eirpDbw: number) => {
    const now = new Date().toLocaleTimeString('pt-BR', { hour12: false });
    setLastSampleTime(now);
    setTelemetrySeries((prev) => {
      const next = [...prev, { time: now, snr: Number(snrDb), eirp: Number(eirpDbw) }];
      return next.length > MAX_SERIES_POINTS ? next.slice(next.length - MAX_SERIES_POINTS) : next;
    });
  }, []);

  const loadHistory = useCallback(async () => {
    try {
      const res = await apiFetch('/api/history');
      if (!res.ok) return;
      const data = await res.json();
      setHistory(Array.isArray(data.items) ? data.items : []);
    } catch {
      // Mantém estado atual em erro transitório
    }
  }, []);

  const loadSecurityAudit = useCallback(async () => {
    try {
      const res = await apiFetch('/api/admin/security-audit');
      if (!res.ok) {
        setAuditError('Auditoria disponível apenas para administradores.');
        return;
      }
      const data = await res.json();
      setAuditError(null);
      setAuditEvents(Array.isArray(data.events) ? data.events : []);
    } catch {
      setAuditError('Erro ao ler eventos de auditoria.');
    }
  }, []);

  const runDiagnostics = useCallback(async () => {
    setDiagLoading(true);
    try {
      const res = await apiFetch('/api/network-diagnostics');
      if (res.status === 401) {
        exitToLogin();
        return;
      }
      if (!res.ok) throw new Error('Erro de diagnóstico');
      const data = await res.json();
      setDiagnostics(Array.isArray(data.checks) ? data.checks : []);
    } catch {
      setDiagnostics([]);
    } finally {
      setDiagLoading(false);
    }
  }, [exitToLogin]);

  const calculateLink = useCallback(
    async (nextInputs: LinkInputs, nextOrbit: OrbitMode, recordToHistory: boolean) => {
      try {
        const payload = {
          ...nextInputs,
          orbitType: nextOrbit === 'CUSTOM' ? undefined : nextOrbit,
          record: recordToHistory
        };
        const res = await apiFetch('/api/link-budget', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (res.status === 401) {
          exitToLogin();
          return;
        }
        if (!res.ok) throw new Error('Falha no cálculo RF');
        const data = (await res.json()) as LinkBudgetResult;
        setOffline(false);
        setLinkResult(data);
        pushTelemetryPoint(data.snrDb, data.eirpDbw);
        if (recordToHistory) {
          await loadHistory();
        }
      } catch {
        setOffline(true);
      }
    },
    [exitToLogin, loadHistory, pushTelemetryPoint]
  );

  const refreshGatewayTelemetry = useCallback(async () => {
    try {
      const res = await apiFetch('/api/telemetry');
      if (res.status === 401) {
        exitToLogin();
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as GatewayTelemetryResponse;
      setGatewayTelemetry(data);
      if (data.gateway) {
        pushTelemetryPoint(data.gateway.currentSnrDb, data.gateway.currentEirpDbw);
      }
    } catch {
      setGatewayTelemetry(null);
    }
  }, [exitToLogin, pushTelemetryPoint]);

  useEffect(() => {
    let active = true;
    async function checkSession() {
      try {
        const res = await apiFetch('/api/auth/me');
        if (res.ok && active) {
          const data = await res.json();
          if (data.authenticated && data.user) {
            setAuthTokens(data.csrfToken || null);
            setUser(data.user);
          }
        }
      } catch {
        // Permanece na tela de login
      } finally {
        if (active) setBootstrapping(false);
      }
    }
    void checkSession();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    void calculateLink(DEFAULT_LINK_INPUTS, 'GEO', false);
    void refreshGatewayTelemetry();
    void loadHistory();
    void runDiagnostics();
    void loadSecurityAudit();

    const timer = window.setInterval(() => {
      void refreshGatewayTelemetry();
    }, 3500);

    return () => window.clearInterval(timer);
  }, [user, calculateLink, refreshGatewayTelemetry, loadHistory, runDiagnostics, loadSecurityAudit]);

  async function handleLogout() {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Limpa estado local mesmo em falha de rede
    }
    exitToLogin();
  }

  function handleSelectOrbit(mode: OrbitMode) {
    setOrbitMode(mode);
    if (mode !== 'CUSTOM') {
      const preset = ORBIT_PRESETS[mode];
      const nextInputs: LinkInputs = {
        ...inputs,
        distanceKm: preset.distanceKm,
        elevationDeg: preset.elevationDeg,
        orbitType: mode
      };
      setInputs(nextInputs);
      void calculateLink(nextInputs, mode, false);
    }
  }

  function handleChangeField<K extends keyof LinkInputs>(
    key: K,
    value: LinkInputs[K],
    triggerCalc = false
  ) {
    const nextInputs: LinkInputs = { ...inputs, [key]: value };
    setInputs(nextInputs);
    if (triggerCalc) {
      void calculateLink(nextInputs, orbitMode, false);
    }
  }

  function handleSimulateRainStorm() {
    const nextRain = Number(Math.min(30, (inputs.rainFadeDb || 0) + 6).toFixed(1));
    const nextInputs: LinkInputs = { ...inputs, rainFadeDb: nextRain };
    setInputs(nextInputs);
    void calculateLink(nextInputs, orbitMode, false);
  }

  function handleResetDefaults() {
    setOrbitMode('GEO');
    setInputs(DEFAULT_LINK_INPUTS);
    void calculateLink(DEFAULT_LINK_INPUTS, 'GEO', false);
  }

  function handleLoadHistoryItem(savedInputs: LinkInputs) {
    const nextOrbit: OrbitMode = savedInputs.orbitType || 'CUSTOM';
    setOrbitMode(nextOrbit);
    setInputs(savedInputs);
    void calculateLink(savedInputs, nextOrbit, false);
  }

  async function handleClearHistory() {
    try {
      const res = await apiFetch('/api/history', { method: 'DELETE' });
      if (res.ok) {
        await loadHistory();
        await loadSecurityAudit();
      }
    } catch {
      // Ignora erro silenciosamente
    }
  }

  async function handleGenerateInvite() {
    try {
      const res = await apiFetch('/api/admin/invites', { method: 'POST' });
      if (!res.ok) return;
      const data = await res.json();
      setInviteCode(data.inviteCode);
      setInviteExpiresAt(data.expiresAt);
      await loadSecurityAudit();
    } catch {
      // Ignora erro silenciosamente
    }
  }

  return (
    <div id="topo" className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <Header authenticated={Boolean(user)} onLogout={handleLogout} />

      {bootstrapping ? (
        <main className="flex flex-1 items-center justify-center px-5 py-12">
          <div className="font-mono text-xs text-slate-400">
            Inicializando Estação Terrestre Lontra Sat...
          </div>
        </main>
      ) : !user ? (
        <AuthView onAuthenticated={(loggedUser) => setUser(loggedUser)} />
      ) : (
        <main className="mx-auto flex w-full max-w-[1380px] flex-1 flex-col gap-5 px-4 py-5 sm:px-7">
          <TelemetryRibbon
            user={user}
            orbitMode={orbitMode}
            linkResult={linkResult}
            offline={offline}
            onSelectOrbit={handleSelectOrbit}
          />

          <KpiStrip data={linkResult} />

          <section
            id="simulador"
            className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[360px_minmax(0,1fr)]"
          >
            <RfControlsPanel
              inputs={inputs}
              band={linkResult?.band ?? 'Ku'}
              orbitMode={orbitMode}
              onChangeField={handleChangeField}
              onSelectCustomOrbit={() => setOrbitMode('CUSTOM')}
              onCalculateAndSave={() => void calculateLink(inputs, orbitMode, true)}
              onSimulateRainStorm={handleSimulateRainStorm}
              onResetDefaults={handleResetDefaults}
            />

            <div className="flex flex-col gap-5">
              <div id="telemetria" className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <SignalTelemetryChart
                    series={telemetrySeries}
                    lastSampleTime={lastSampleTime}
                  />
                </div>
                <div className="lg:col-span-5">
                  <OrbitGeometryDiagram
                    orbital={linkResult?.orbital ?? null}
                    acm={linkResult?.acm ?? null}
                  />
                </div>
              </div>

              <LinkMetricsGrid data={linkResult} />
            </div>
          </section>

          <GatewayAndHistory
            telemetry={gatewayTelemetry}
            diagnostics={diagnostics}
            diagLoading={diagLoading}
            history={history}
            onRunDiagnostics={() => void runDiagnostics()}
            onLoadHistoryItem={handleLoadHistoryItem}
            onClearHistory={() => void handleClearHistory()}
          />

          <SecurityAdminPanel
            inviteCode={inviteCode}
            inviteExpiresAt={inviteExpiresAt}
            auditEvents={auditEvents}
            auditError={auditError}
            onGenerateInvite={() => void handleGenerateInvite()}
            onRefreshAudit={() => void loadSecurityAudit()}
          />
        </main>
      )}

      <footer className="border-t border-slate-800 bg-slate-900 px-7 py-4 text-center text-xs text-slate-400">
        Corporação Engecema
      </footer>
    </div>
  );
}
export default App;

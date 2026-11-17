import type { AuditEvent } from '../types/satellite';

interface SecurityAdminPanelProps {
  inviteCode: string | null;
  inviteExpiresAt: string | null;
  auditEvents: AuditEvent[];
  auditError: string | null;
  onGenerateInvite: () => void;
  onRefreshAudit: () => void;
}

export function SecurityAdminPanel({
  inviteCode,
  inviteExpiresAt,
  auditEvents,
  auditError,
  onGenerateInvite,
  onRefreshAudit
}: SecurityAdminPanelProps) {
  return (
    <section
      id="segurancaAdmin"
      className="rounded-lg border border-slate-800 bg-slate-900 p-5"
    >
      <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <h2 className="text-sm font-semibold text-slate-100">
          Central de Segurança e Controle de Acesso Admin
        </h2>
        <span className="whitespace-nowrap font-mono text-xs text-slate-400">
          Hardening Ativo · Auditoria em Disco
        </span>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <p className="text-xs text-slate-400">
            Gere um código de convite de uso único (validade de 15 minutos) para autorizar o cadastro de outro administrador na plataforma.
          </p>

          <button
            type="button"
            onClick={onGenerateInvite}
            className="mt-4 w-full cursor-pointer rounded-md bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-sky-700"
          >
            Gerar Código de Convite Admin
          </button>

          {inviteCode && (
            <div className="mt-4 rounded-md border border-sky-400/70 bg-slate-950 p-4">
              <div className="text-xs font-semibold text-slate-100">
                Convite Admin de Uso Único
              </div>
              <code className="mt-2 block select-all rounded border border-slate-700 bg-slate-900 px-3 py-2 text-center font-mono text-sm font-bold tracking-wider text-sky-400">
                {inviteCode}
              </code>
              {inviteExpiresAt && (
                <span className="mt-2 block text-xs text-slate-400">
                  Expira em:{' '}
                  {new Date(inviteExpiresAt).toLocaleTimeString('pt-BR', { hour12: false })}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-7">
          <div className="mb-3 flex items-center justify-between gap-3 border-b border-slate-800 pb-2.5">
            <h3 className="text-sm font-semibold text-slate-100">
              Auditoria de Eventos de Segurança
            </h3>
            <button
              type="button"
              onClick={onRefreshAudit}
              className="whitespace-nowrap shrink-0 cursor-pointer rounded border border-slate-700 px-2.5 py-1 text-xs font-semibold text-sky-400 transition-colors duration-150 hover:border-sky-400 hover:bg-sky-500/10"
            >
              Atualizar Auditoria
            </button>
          </div>

          <div className="space-y-2">
            {auditError ? (
              <div className="py-6 text-center text-xs text-slate-500">{auditError}</div>
            ) : auditEvents.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                Nenhum evento de auditoria registrado.
              </div>
            ) : (
              auditEvents.slice(0, 8).map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-start justify-between gap-3 rounded-md border border-slate-800 bg-slate-950 px-3 py-2.5"
                >
                  <div>
                    <div className="font-mono text-xs font-semibold text-slate-100">
                      {ev.eventType} · {ev.username}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400">{ev.detail}</div>
                  </div>
                  <div className="shrink-0 font-mono text-[11px] tabular-nums text-slate-500">
                    {new Date(ev.timestamp).toLocaleTimeString('pt-BR', { hour12: false })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

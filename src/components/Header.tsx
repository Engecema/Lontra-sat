interface HeaderProps {
  authenticated: boolean;
  onLogout: () => void;
}

export function Header({ authenticated, onLogout }: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 flex items-center justify-between gap-8 border-b border-slate-800 bg-slate-900/95 px-7 py-3.5 backdrop-blur-sm">
      <a
        href="#topo"
        className="whitespace-nowrap shrink-0 text-base font-bold tracking-wide text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
      >
        Lontra Sat
      </a>

      {authenticated ? (
        <nav className="hidden items-center gap-6 md:flex" aria-label="Navegação principal">
          <a
            href="#simulador"
            className="whitespace-nowrap shrink-0 text-sm font-medium text-slate-400 transition-colors duration-150 hover:text-sky-400 hover:underline hover:underline-offset-4"
          >
            Simulador RF
          </a>
          <a
            href="#telemetria"
            className="whitespace-nowrap shrink-0 text-sm font-medium text-slate-400 transition-colors duration-150 hover:text-sky-400 hover:underline hover:underline-offset-4"
          >
            Telemetria
          </a>
          <a
            href="#acm"
            className="whitespace-nowrap shrink-0 text-sm font-medium text-slate-400 transition-colors duration-150 hover:text-sky-400 hover:underline hover:underline-offset-4"
          >
            ACM DVB-S2X
          </a>
          <a
            href="#gateway"
            className="whitespace-nowrap shrink-0 text-sm font-medium text-slate-400 transition-colors duration-150 hover:text-sky-400 hover:underline hover:underline-offset-4"
          >
            Gateway IP
          </a>
          <a
            href="#segurancaAdmin"
            className="whitespace-nowrap shrink-0 text-sm font-medium text-slate-400 transition-colors duration-150 hover:text-sky-400 hover:underline hover:underline-offset-4"
          >
            Segurança
          </a>
        </nav>
      ) : (
        <div className="hidden md:block" aria-hidden="true" />
      )}

      <div className="flex shrink-0 items-center">
        {authenticated ? (
          <button
            type="button"
            onClick={onLogout}
            className="whitespace-nowrap shrink-0 cursor-pointer rounded-md border border-slate-700 bg-slate-950 px-4 py-2 text-xs font-semibold text-sky-400 transition-colors duration-150 hover:border-sky-400 hover:bg-sky-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            Encerrar Sessão
          </button>
        ) : (
          <a
            href="#acesso"
            className="whitespace-nowrap shrink-0 rounded-md border border-slate-700 bg-slate-950 px-4 py-2 text-xs font-semibold text-slate-200 transition-colors duration-150 hover:border-sky-400 hover:text-sky-400"
          >
            Acesso Corporativo
          </a>
        )}
      </div>
    </header>
  );
}

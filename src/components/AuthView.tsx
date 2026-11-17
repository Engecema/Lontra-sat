import { useEffect, useState, type FormEvent } from 'react';
import { apiFetch, setAuthTokens } from '../lib/api';
import type { AuthStatusResponse, UserProfile } from '../types/satellite';

interface AuthViewProps {
  onAuthenticated: (user: UserProfile) => void;
}

type AuthTab = 'login' | 'register' | 'forgot';

interface NoticeState {
  message: string;
  tone: 'error' | 'success' | 'warn';
}

export function AuthView({ onAuthenticated }: AuthViewProps) {
  const [activeTab, setActiveTab] = useState<AuthTab>('login');
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [bootstrapRequired, setBootstrapRequired] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [recoveryKey, setRecoveryKey] = useState<string | null>(null);
  const [pendingUser, setPendingUser] = useState<UserProfile | null>(null);

  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regInviteCode, setRegInviteCode] = useState('');

  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotRecoveryKey, setForgotRecoveryKey] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [showForgotPassword, setShowForgotPassword] = useState(false);

  useEffect(() => {
    void syncBootstrapStatus();
  }, []);

  async function syncBootstrapStatus() {
    try {
      const res = await apiFetch('/api/auth/status');
      if (!res.ok) return;
      const data = (await res.json()) as AuthStatusResponse;
      setBootstrapRequired(Boolean(data.bootstrapRequired));
    } catch {
      // Ignora falha transitória na verificação inicial
    }
  }

  function handleTabChange(nextTab: AuthTab) {
    setActiveTab(nextTab);
    setNotice(null);
    setRecoveryKey(null);
    setLoginPassword('');
    setRegPassword('');
    setRegInviteCode('');
    setForgotNewPassword('');
    setForgotRecoveryKey('');
    setShowLoginPassword(false);
    setShowRegPassword(false);
    setShowForgotPassword(false);
    if (nextTab === 'register') {
      void syncBootstrapStatus();
    }
  }

  async function handleLoginSubmit(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: loginIdentifier.trim(),
          password: loginPassword
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ message: data.error || 'Falha na autenticação.', tone: 'error' });
        return;
      }
      setAuthTokens(data.csrfToken || null, data.sessionToken || null);
      setLoginPassword('');
      onAuthenticated(data.user);
    } catch {
      setNotice({ message: 'Erro de comunicação com o servidor.', tone: 'error' });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegisterSubmit(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/auth/register-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: regUsername.trim(),
          email: regEmail.trim(),
          password: regPassword,
          inviteCode: regInviteCode.trim()
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ message: data.error || 'Não foi possível cadastrar o administrador.', tone: 'error' });
        return;
      }
      setAuthTokens(data.csrfToken || null, data.sessionToken || null);
      setPendingUser(data.user);
      setRegPassword('');
      setRegInviteCode('');
      setRecoveryKey(data.recoveryKey);
      setNotice({
        message: 'Administrador cadastrado com sucesso. Salve a chave de recuperação abaixo.',
        tone: 'success'
      });
    } catch {
      setNotice({ message: 'Erro ao comunicar com o servidor de registro.', tone: 'error' });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotSubmit(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: forgotIdentifier.trim(),
          recoveryKey: forgotRecoveryKey.trim(),
          newPassword: forgotNewPassword
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ message: data.error || 'Não foi possível redefinir a senha.', tone: 'error' });
        return;
      }
      setForgotRecoveryKey('');
      setForgotNewPassword('');
      setPendingUser(null);
      setRecoveryKey(data.newRecoveryKey);
      setNotice({
        message: `${data.message} Nova chave de recuperação gerada abaixo.`,
        tone: 'success'
      });
    } catch {
      setNotice({ message: 'Erro ao processar recuperação de senha.', tone: 'error' });
    } finally {
      setSubmitting(false);
    }
  }

  function handleConfirmRecoverySaved() {
    setRecoveryKey(null);
    if (pendingUser) {
      const userToEnter = pendingUser;
      setPendingUser(null);
      onAuthenticated(userToEnter);
    } else {
      handleTabChange('login');
    }
  }

  const noticeClass =
    notice?.tone === 'error'
      ? 'border-rose-500/60 text-rose-300 bg-rose-950/30'
      : notice?.tone === 'success'
        ? 'border-emerald-500/60 text-emerald-300 bg-emerald-950/30'
        : 'border-amber-500/60 text-amber-300 bg-amber-950/30';

  return (
    <section
      id="acesso"
      className="flex flex-1 items-center justify-center px-5 py-10"
      aria-label="Autenticação da Estação Terrestre"
    >
      <div className="w-full max-w-md rounded-lg border border-slate-800 bg-slate-900 p-7">
        <div className="mb-5">
          <h1 className="text-xl font-bold text-slate-100 [text-wrap:balance]">
            Acesso à Estação Terrestre
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Autenticação corporativa protegida por criptografia scrypt e sessão isolada XIQI OS.
          </p>
        </div>

        <div
          className="mb-5 grid grid-cols-3 gap-1 rounded-md border border-slate-800 bg-slate-950 p-1"
          role="tablist"
          aria-label="Modos de autenticação"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'login'}
            onClick={() => handleTabChange('login')}
            className={`whitespace-nowrap shrink-0 cursor-pointer rounded px-2 py-2 text-xs font-semibold transition-colors duration-150 ${
              activeTab === 'login' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Login
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'register'}
            onClick={() => handleTabChange('register')}
            className={`whitespace-nowrap shrink-0 cursor-pointer rounded px-2 py-2 text-xs font-semibold transition-colors duration-150 ${
              activeTab === 'register' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Cadastro Admin
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'forgot'}
            onClick={() => handleTabChange('forgot')}
            className={`whitespace-nowrap shrink-0 cursor-pointer rounded px-2 py-2 text-xs font-semibold transition-colors duration-150 ${
              activeTab === 'forgot' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Esqueci Senha
          </button>
        </div>

        {notice && (
          <div className={`mb-4 rounded-md border px-3 py-2.5 text-xs ${noticeClass}`} role="alert">
            {notice.message}
          </div>
        )}

        {recoveryKey ? (
          <div className="rounded-md border border-sky-400/70 bg-slate-950 p-4">
            <div className="text-sm font-semibold text-slate-100">
              Guarde sua Chave de Recuperação Única
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Esta chave é exibida apenas uma vez e é necessária para redefinir a senha em "Esqueci Senha".
            </p>
            <code className="mt-3 block select-all rounded border border-slate-700 bg-slate-900 px-3 py-2.5 text-center font-mono text-sm font-bold tracking-widest text-sky-400">
              {recoveryKey}
            </code>
            <button
              type="button"
              onClick={handleConfirmRecoverySaved}
              className="mt-4 w-full cursor-pointer rounded-md bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-sky-700"
            >
              {pendingUser ? 'Confirmei a guarda e acessar estação' : 'Confirmei a guarda e ir para Login'}
            </button>
          </div>
        ) : activeTab === 'login' ? (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label htmlFor="loginIdentifier" className="mb-1.5 block text-xs font-medium text-slate-300">
                Usuário ou E-mail Corporativo
              </label>
              <input
                id="loginIdentifier"
                type="text"
                autoComplete="username"
                required
                value={loginIdentifier}
                onChange={(e) => setLoginIdentifier(e.target.value)}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
              />
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="loginPassword" className="block text-xs font-medium text-slate-300">
                  Senha
                </label>
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((v) => !v)}
                  className="cursor-pointer text-xs font-medium text-sky-400 hover:underline"
                >
                  {showLoginPassword ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>
              <input
                id="loginPassword"
                type={showLoginPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
              />
            </div>
            <div className="space-y-2 pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="w-full cursor-pointer rounded-md bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? 'Autenticando...' : 'Entrar na Estação Terrestre'}
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleTabChange('forgot')}
                  className="whitespace-nowrap cursor-pointer rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-300 transition-colors duration-150 hover:border-sky-400 hover:text-slate-100"
                >
                  Esqueci minha senha
                </button>
                <button
                  type="button"
                  onClick={() => handleTabChange('register')}
                  className="whitespace-nowrap cursor-pointer rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-300 transition-colors duration-150 hover:border-sky-400 hover:text-slate-100"
                >
                  Cadastrar Admin
                </button>
              </div>
            </div>
          </form>
        ) : activeTab === 'register' ? (
          <form onSubmit={handleRegisterSubmit} className="space-y-4">
            {bootstrapRequired && (
              <div className="rounded-md border border-amber-500/60 bg-amber-950/30 px-3 py-2.5 text-xs text-amber-300">
                Nenhum administrador cadastrado ainda. Crie a primeira conta administrativa do sistema.
              </div>
            )}
            <div>
              <label htmlFor="regUsername" className="mb-1.5 block text-xs font-medium text-slate-300">
                Nome de Usuário Admin
              </label>
              <input
                id="regUsername"
                type="text"
                autoComplete="username"
                required
                value={regUsername}
                onChange={(e) => setRegUsername(e.target.value)}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
              />
              <span className="mt-1 block text-xs text-slate-500">
                De 3 a 32 caracteres (letras, números, ponto, traço ou sublinhado).
              </span>
            </div>
            <div>
              <label htmlFor="regEmail" className="mb-1.5 block text-xs font-medium text-slate-300">
                E-mail Corporativo
              </label>
              <input
                id="regEmail"
                type="email"
                autoComplete="email"
                required
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
              />
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="regPassword" className="block text-xs font-medium text-slate-300">
                  Senha Forte
                </label>
                <button
                  type="button"
                  onClick={() => setShowRegPassword((v) => !v)}
                  className="cursor-pointer text-xs font-medium text-sky-400 hover:underline"
                >
                  {showRegPassword ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>
              <input
                id="regPassword"
                type={showRegPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
              />
              <span className="mt-1 block text-xs text-slate-500">
                Mínimo 8 caracteres com letra maiúscula, minúscula e número.
              </span>
            </div>
            {!bootstrapRequired && (
              <div>
                <label htmlFor="regInviteCode" className="mb-1.5 block text-xs font-medium text-slate-300">
                  Código de Convite Admin
                </label>
                <input
                  id="regInviteCode"
                  type="text"
                  autoComplete="off"
                  required
                  value={regInviteCode}
                  onChange={(e) => setRegInviteCode(e.target.value)}
                  className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
                />
                <span className="mt-1 block text-xs text-slate-500">
                  Já existe administrador ativo; solicite um código de uso único no painel de segurança.
                </span>
              </div>
            )}
            <div className="space-y-2 pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="w-full cursor-pointer rounded-md bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? 'Registrando...' : 'Cadastrar Administrador'}
              </button>
              <button
                type="button"
                onClick={() => handleTabChange('login')}
                className="w-full cursor-pointer rounded-md border border-slate-700 bg-slate-950 px-4 py-2 text-xs font-semibold text-slate-300 transition-colors duration-150 hover:border-sky-400 hover:text-slate-100"
              >
                Voltar para Login
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleForgotSubmit} className="space-y-4">
            <div>
              <label htmlFor="forgotIdentifier" className="mb-1.5 block text-xs font-medium text-slate-300">
                Usuário ou E-mail Cadastrado
              </label>
              <input
                id="forgotIdentifier"
                type="text"
                autoComplete="username"
                required
                value={forgotIdentifier}
                onChange={(e) => setForgotIdentifier(e.target.value)}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="forgotRecoveryKey" className="mb-1.5 block text-xs font-medium text-slate-300">
                Chave de Recuperação
              </label>
              <input
                id="forgotRecoveryKey"
                type="text"
                autoComplete="off"
                required
                value={forgotRecoveryKey}
                onChange={(e) => setForgotRecoveryKey(e.target.value)}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
              />
              <span className="mt-1 block text-xs text-slate-500">
                Chave única gerada no cadastro do administrador.
              </span>
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="forgotNewPassword" className="block text-xs font-medium text-slate-300">
                  Nova Senha Forte
                </label>
                <button
                  type="button"
                  onClick={() => setShowForgotPassword((v) => !v)}
                  className="cursor-pointer text-xs font-medium text-sky-400 hover:underline"
                >
                  {showForgotPassword ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>
              <input
                id="forgotNewPassword"
                type={showForgotPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={forgotNewPassword}
                onChange={(e) => setForgotNewPassword(e.target.value)}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
              />
              <span className="mt-1 block text-xs text-slate-500">
                Mínimo 8 caracteres com letra maiúscula, minúscula e número.
              </span>
            </div>
            <div className="space-y-2 pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="w-full cursor-pointer rounded-md bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? 'Processando...' : 'Redefinir Senha e Rotacionar Chave'}
              </button>
              <button
                type="button"
                onClick={() => handleTabChange('login')}
                className="w-full cursor-pointer rounded-md border border-slate-700 bg-slate-950 px-4 py-2 text-xs font-semibold text-slate-300 transition-colors duration-150 hover:border-sky-400 hover:text-slate-100"
              >
                Voltar para Login
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}

// src/components/AuthPage.tsx
import { useState, useEffect } from 'react';
import { Calculator, ArrowLeft, Eye, EyeOff, Building2, AlertTriangle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { TRIAL_DAYS } from '../lib/subscription';

const PROFILE_TABLE = 'profiles_comptable';

type Mode = 'login' | 'register' | 'reset';

/* ------------------------------------------------------------------ */
/*  Vérification de la config Supabase (affichée uniquement en DEV)    */
/* ------------------------------------------------------------------ */
const SUPABASE_URL: string = (import.meta.env.VITE_SUPABASE_URL as string) ?? '';

// Un identifiant de projet Supabase fait 20 caractères : https://xxxxxxxxxxxxxxxxxxxx.supabase.co
const isSupabaseUrlValid = /^https:\/\/[a-z0-9]{20}\.supabase\.co\/?$/.test(SUPABASE_URL);

/* ------------------------------------------------------------------ */
/*  Champ mot de passe                                                 */
/* ------------------------------------------------------------------ */
function PasswordInput({
  value, onChange, onKeyDown, show, onToggle,
  placeholder = '••••••••',
  autoComplete = 'current-password',
}: {
  value: string;
  onChange: (v: string) => void;
  onKeyDown?: (e: React.KeyboardEvent) => void;
  show: boolean;
  onToggle: () => void;
  placeholder?: string;
  autoComplete?: string;
}) {
  return (
    <div className="relative">
      <input
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className="w-full bg-[#0d1627] text-white rounded-xl px-4 py-3 pr-12 border border-white/10 focus:outline-none focus:border-emerald-500 transition placeholder-white/20"
      />
      <button
        type="button"
        onClick={onToggle}
        tabIndex={-1}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-white transition"
      >
        {show ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
      </button>
    </div>
  );
}

interface AuthPageProps {
  onBack?: () => void;
  onAuthSuccess?: () => void;
}

const getBaseUrl = (): string => {
  if (import.meta.env.VITE_APP_URL) return import.meta.env.VITE_APP_URL.replace(/\/$/, '');
  if (import.meta.env.DEV) return 'http://localhost:5173';
  if (typeof window !== 'undefined') return window.location.origin;
  return '';
};

/* ------------------------------------------------------------------ */
/*  Traduction des erreurs                                             */
/* ------------------------------------------------------------------ */
const isNetworkError = (msg: string): boolean => {
  const m = msg.toLowerCase();
  return (
    m.includes('failed to fetch') ||
    m.includes('networkerror') ||
    m.includes('network request failed') ||
    m.includes('load failed') ||
    m.includes('err_name_not_resolved')
  );
};

const translateError = (msg: string): string => {
  if (!msg) return 'Une erreur est survenue. Réessayez.';

  if (isNetworkError(msg)) {
    return "Impossible de joindre le serveur. Vérifiez votre connexion internet. Si le problème persiste, contactez le support.";
  }
  if (msg.includes('already registered'))
    return 'Cet email est déjà utilisé.';
  if (msg.includes('Invalid login') || msg.includes('invalid_credentials'))
    return 'Email ou mot de passe incorrect.';
  if (msg.includes('Email not confirmed'))
    return 'Email non confirmé. Vérifiez votre boîte mail.';
  if (msg.includes('Password should be at least'))
    return 'Mot de passe trop court (6 caractères min.)';
  if (msg.toLowerCase().includes('rate limit') || msg.includes('over_email_send_rate_limit'))
    return 'Trop de tentatives. Patientez quelques minutes avant de réessayer.';
  if (msg.includes('User already registered'))
    return 'Cet email est déjà utilisé.';

  return msg;
};

/* ------------------------------------------------------------------ */
/*  Page d'authentification                                            */
/* ------------------------------------------------------------------ */
export function AuthPage({ onBack, onAuthSuccess }: AuthPageProps) {
  const [mode, setMode]                       = useState<Mode>('login');
  const [companyName, setCompanyName]         = useState('');
  const [address, setAddress]                 = useState('');
  const [phone, setPhone]                     = useState('');
  const [nif, setNif]                         = useState('');
  const [email, setEmail]                     = useState('');
  const [password, setPassword]               = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd]                 = useState(false);
  const [showConfPwd, setShowConfPwd]         = useState(false);
  const [error, setError]                     = useState('');
  const [loading, setLoading]                 = useState(false);
  const [success, setSuccess]                 = useState('');
  const [isCallback, setIsCallback]           = useState(false);

  // Callback OAuth / lien magique
  useEffect(() => {
    let unsubscribe: (() => void) | undefined;

    const handleCallback = async () => {
      const hash   = window.location.hash;
      const params = new URLSearchParams(window.location.search);
      const code   = params.get('code');

      if (!hash && !code) return;

      setIsCallback(true);
      try {
        const { data: { session } } = await supabase.auth.getSession();

        if (session) {
          window.history.replaceState({}, '', window.location.pathname);
          onAuthSuccess?.();
        } else {
          const { data: { subscription } } = supabase.auth.onAuthStateChange((event, sess) => {
            if (event === 'SIGNED_IN' && sess) {
              subscription.unsubscribe();
              window.history.replaceState({}, '', window.location.pathname);
              onAuthSuccess?.();
            }
          });
          unsubscribe = () => subscription.unsubscribe();
        }
      } catch (e: any) {
        setError(translateError(e?.message ?? ''));
      } finally {
        setIsCallback(false);
      }
    };

    handleCallback();

    return () => {
      unsubscribe?.();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Crée le profil s'il n'existe pas encore.
   * Ne bloque jamais la connexion : une erreur ici est seulement loguée.
   */
  const ensureProfile = async (
    userId: string, cname: string, addr: string,
    ph: string, nifVal: string, emailAddr: string,
  ) => {
    try {
      const { data: existing, error: selectError } = await supabase
        .from(PROFILE_TABLE)
        .select('id')
        .eq('id', userId)
        .maybeSingle();

      if (selectError) {
        console.warn('[AuthPage] Lecture du profil impossible :', selectError.message);
        return;
      }

      if (!existing) {
        const trialEnds = new Date();
        trialEnds.setDate(trialEnds.getDate() + TRIAL_DAYS);
        const now = new Date().toISOString();

        const { error: insertError } = await supabase.from(PROFILE_TABLE).insert({
          id: userId,
          company_name: cname,
          address: addr,
          phone: ph,
          nif: nifVal,
          email: emailAddr,
          is_active: true,
          subscription_status: 'trial',
          trial_ends_at: trialEnds.toISOString(),
          subscription_expires_at: null,
          created_at: now,
          updated_at: now,
        });

        if (insertError) {
          console.warn('[AuthPage] Création du profil impossible :', insertError.message);
        }
      }
    } catch (e) {
      console.warn('[AuthPage] ensureProfile a échoué :', e);
    }
  };

  const handleRegister = async () => {
    const cleanEmail = email.trim().toLowerCase();

    if (!companyName.trim())              return setError("Nom de l'entreprise requis");
    if (!cleanEmail || !cleanEmail.includes('@')) return setError('Email invalide');
    if (!password)                        return setError('Mot de passe requis');
    if (password.length < 6)              return setError('Mot de passe trop court (6 min.)');
    if (password !== confirmPassword)     return setError('Les mots de passe ne correspondent pas');

    setLoading(true);
    setError('');
    try {
      const { data, error: e } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: { company_name: companyName.trim() },
          emailRedirectTo: `${getBaseUrl()}/auth/callback`,
        },
      });

      if (e) { setError(translateError(e.message)); return; }

      if (data.user) {
        await ensureProfile(
          data.user.id, companyName.trim(), address.trim(),
          phone.trim(), nif.trim(), cleanEmail,
        );

        if (data.session) {
          onAuthSuccess?.();
        } else {
          setSuccess(`Email de confirmation envoyé à ${cleanEmail}. Vérifiez votre boîte mail.`);
        }
      }
    } catch (e: any) {
      setError(translateError(e?.message ?? ''));
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async () => {
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !cleanEmail.includes('@')) return setError('Email invalide');
    if (!password) return setError('Mot de passe requis');

    setLoading(true);
    setError('');
    try {
      const { data, error: e } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (e) { setError(translateError(e.message)); return; }

      if (data.user) {
        await ensureProfile(
          data.user.id,
          data.user.user_metadata?.company_name ?? cleanEmail.split('@')[0],
          '', '', '',
          cleanEmail,
        );
        onAuthSuccess?.();
      }
    } catch (e: any) {
      console.error('[AuthPage] Erreur de connexion :', e);
      setError(translateError(e?.message ?? ''));
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return setError('Email requis');

    setLoading(true);
    setError('');
    try {
      const { error: e } = await supabase.auth.resetPasswordForEmail(
        cleanEmail,
        { redirectTo: `${getBaseUrl()}/auth/callback` },
      );
      if (e) setError(translateError(e.message));
      else setSuccess(`Lien de réinitialisation envoyé à ${cleanEmail}.`);
    } catch (e: any) {
      setError(translateError(e?.message ?? ''));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = () => {
    if (loading) return;
    setError('');
    setSuccess('');
    if (mode === 'reset')    return handleReset();
    if (mode === 'register') return handleRegister();
    return handleLogin();
  };

  const switchMode = (m: Mode) => {
    setMode(m);
    setError('');
    setSuccess('');
    setPassword('');
    setConfirmPassword('');
  };

  if (isCallback) {
    return (
      <div className="min-h-screen bg-[#0a0f1e] flex items-center justify-center">
        <div className="text-white text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-500 mx-auto mb-4" />
          <p className="text-white/50">Connexion en cours...</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-[#0a0f1e] flex items-center justify-center px-4 py-12"
      style={{ backgroundImage: `radial-gradient(ellipse at 30% 50%, rgba(16,185,129,0.05) 0%, transparent 60%)` }}
    >
      <div className="w-full max-w-md">
        {onBack && (
          <button
            onClick={onBack}
            className="flex items-center gap-2 text-white/40 hover:text-white transition text-sm mb-8"
          >
            <ArrowLeft className="w-4 h-4" /> Retour
          </button>
        )}

        {/* Alerte config : visible uniquement en développement */}
        {import.meta.env.DEV && !isSupabaseUrlValid && (
          <div className="mb-6 flex gap-3 bg-amber-500/10 border border-amber-500/30 text-amber-300 text-sm rounded-xl px-4 py-3">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold mb-1">Configuration Supabase suspecte</p>
              <p className="text-amber-300/80">
                <code>VITE_SUPABASE_URL</code> ({SUPABASE_URL || 'vide'}) ne ressemble pas à
                une URL de projet valide (https://&lt;20 caractères&gt;.supabase.co).
                Copiez l'URL exacte depuis Supabase → Project Settings → API, puis
                redémarrez le serveur de dev.
              </p>
            </div>
          </div>
        )}

        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-14 h-14 bg-emerald-500 rounded-2xl mb-4 shadow-[0_0_30px_rgba(16,185,129,0.4)]">
            <Calculator className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-white text-3xl font-black tracking-tight">Le Comptable</h1>
          <p className="text-white/30 text-sm mt-1">Gestion comptable · Matériaux de construction</p>
        </div>

        <div className="bg-[#0d1627] border border-white/5 rounded-2xl p-8">
          {mode !== 'reset' && (
            <div className="flex mb-6 bg-[#060d1a] rounded-xl p-1">
              {(['login', 'register'] as Mode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => switchMode(m)}
                  className={`flex-1 py-2.5 rounded-lg text-sm font-bold transition ${
                    mode === m
                      ? 'bg-emerald-500 text-white shadow'
                      : 'text-white/40 hover:text-white'
                  }`}
                >
                  {m === 'login' ? 'Connexion' : 'Créer un compte'}
                </button>
              ))}
            </div>
          )}

          {mode === 'reset' && (
            <div className="mb-6">
              <h2 className="text-white text-xl font-bold mb-1">Mot de passe oublié</h2>
              <p className="text-white/40 text-sm">Entrez votre email pour recevoir un lien de réinitialisation.</p>
            </div>
          )}

          <div className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="text-white/40 text-xs font-bold uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5" /> Nom de l'entreprise *
                  </label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Ex: MAISON DU CARRELAGE"
                    className="w-full bg-[#060d1a] text-white rounded-xl px-4 py-3 border border-white/10 focus:outline-none focus:border-emerald-500 transition placeholder-white/20 font-semibold text-base uppercase"
                  />
                  <p className="text-white/20 text-xs mt-1">Ce nom apparaîtra sur toutes vos factures.</p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-white/40 text-xs font-bold uppercase tracking-wider mb-1.5 block">Téléphone</label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+221 77 000 00 00"
                      className="w-full bg-[#060d1a] text-white rounded-xl px-4 py-3 border border-white/10 focus:outline-none focus:border-emerald-500 transition placeholder-white/20"
                    />
                  </div>
                  <div>
                    <label className="text-white/40 text-xs font-bold uppercase tracking-wider mb-1.5 block">
                      NIF <span className="normal-case font-normal">(optionnel)</span>
                    </label>
                    <input
                      type="text"
                      value={nif}
                      onChange={(e) => setNif(e.target.value)}
                      placeholder="Ex: 12345678"
                      className="w-full bg-[#060d1a] text-white rounded-xl px-4 py-3 border border-white/10 focus:outline-none focus:border-emerald-500 transition placeholder-white/20"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-white/40 text-xs font-bold uppercase tracking-wider mb-1.5 block">Adresse</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Zone Industrielle, Dakar"
                    className="w-full bg-[#060d1a] text-white rounded-xl px-4 py-3 border border-white/10 focus:outline-none focus:border-emerald-500 transition placeholder-white/20"
                  />
                </div>
              </>
            )}

            <div>
              <label className="text-white/40 text-xs font-bold uppercase tracking-wider mb-1.5 block">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
                placeholder="vous@email.com"
                autoComplete="email"
                className="w-full bg-[#060d1a] text-white rounded-xl px-4 py-3 border border-white/10 focus:outline-none focus:border-emerald-500 transition placeholder-white/20"
              />
            </div>

            {mode !== 'reset' && (
              <>
                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="text-white/40 text-xs font-bold uppercase tracking-wider">Mot de passe</label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => switchMode('reset')}
                        className="text-white/30 hover:text-white text-xs transition"
                      >
                        Oublié ?
                      </button>
                    )}
                  </div>
                  <PasswordInput
                    value={password}
                    onChange={setPassword}
                    onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
                    show={showPwd}
                    onToggle={() => setShowPwd((p) => !p)}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  />
                </div>

                {mode === 'register' && (
                  <div>
                    <label className="text-white/40 text-xs font-bold uppercase tracking-wider mb-1.5 block">
                      Confirmer le mot de passe
                    </label>
                    <PasswordInput
                      value={confirmPassword}
                      onChange={setConfirmPassword}
                      onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
                      show={showConfPwd}
                      onToggle={() => setShowConfPwd((p) => !p)}
                      autoComplete="new-password"
                    />
                  </div>
                )}
              </>
            )}

            {error && (
              <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm rounded-xl px-4 py-3">
                {error}
              </div>
            )}
            {success && (
              <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm rounded-xl px-4 py-3">
                {success}
              </div>
            )}

            <button
              onClick={handleSubmit}
              disabled={loading}
              className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-white py-4 rounded-xl font-bold text-base transition hover:shadow-[0_0_20px_rgba(16,185,129,0.4)] mt-2"
            >
              {loading
                ? 'Chargement...'
                : mode === 'login'
                  ? 'Se connecter'
                  : mode === 'register'
                    ? 'Créer mon compte'
                    : 'Envoyer le lien'}
            </button>

            {mode === 'reset' && (
              <button
                onClick={() => switchMode('login')}
                className="w-full text-white/40 hover:text-white text-sm transition py-2"
              >
                ← Retour à la connexion
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
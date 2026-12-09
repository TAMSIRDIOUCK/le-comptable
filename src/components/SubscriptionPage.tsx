import { useState, useEffect } from 'react';
import {
  Calculator,
  Check,
  Lock,
  Clock,
  AlertTriangle,
  ArrowLeft,
  CreditCard,
  Phone,
} from 'lucide-react';

import { supabase } from '../lib/supabase';
import {
  SUBSCRIPTION_PRICE,
  SUBSCRIPTION_CURRENCY,
  getSubscriptionInfo,
  type SubscriptionInfo,
} from '../lib/subscription';

interface SubscriptionPageProps {
  onBack?: () => void;
  onLogout?: () => void;
  onSuccess?: () => void; // <-- Ajout d'une prop pour gérer le retour au dashboard
}

function isValidSenegalPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s().-]/g, '');
  return (
    /^\+2217\d{8}$/.test(cleaned) ||
    /^2217\d{8}$/.test(cleaned) ||
    /^7\d{8}$/.test(cleaned)
  );
}

function normalizeSenegalPhone(phone: string): string {
  const cleaned = phone.replace(/[\s().-]/g, '');
  if (cleaned.startsWith('+221')) return cleaned;
  if (cleaned.startsWith('221')) return `+${cleaned}`;
  return `+221${cleaned}`;
}

function getPaymentErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);

  if (message.toLowerCase().includes('return_url') || message.toLowerCase().includes('domaine')) {
    return 'UnitechPay refuse notre adresse de retour. Vérifiez la configuration de votre compte UnitechPay.';
  }

  return message || 'Une erreur est survenue pendant le paiement.';
}

export function SubscriptionPage({ onBack, onLogout, onSuccess }: SubscriptionPageProps) {
  const [info, setInfo] = useState<SubscriptionInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  
  // État pour gérer l'écran de succès après paiement
  const [paymentSuccess, setPaymentSuccess] = useState(false);

  // =====================================================
  // 1. GESTION DU RETOUR DE PAIEMENT (URL ?paid=1)
  // =====================================================
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    
    if (query.get('paid') === '1') {
      setPaymentSuccess(true);
      setLoading(false); // On cache le loader principal
      
      // Attendre 4 secondes pour que le webhook UnitechPay valide le paiement dans Supabase
      const timer = setTimeout(async () => {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          // Recharger les infos
          const newSub = await getSubscriptionInfo(user.id);
          
          if (newSub?.isActive) {
            // Si on a une fonction onSuccess passée par le parent
            if (onSuccess) {
              onSuccess();
            } else if (onBack) {
              onBack(); // Sinon, on utilise onBack
            } else {
              // Au pire, on recharge la page sans le paramètre ?paid=1
              window.location.href = window.location.pathname;
            }
          } else {
            // Si le webhook n'a pas encore répondu, on attend encore un peu
            setTimeout(() => {
              window.location.href = window.location.pathname;
            }, 3000);
          }
        }
      }, 4000);

      return () => clearTimeout(timer);
    }

    // Chargement normal des données si on n'est pas en retour de paiement
    let mounted = true;

    async function loadSubscription() {
      try {
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!user) {
          if (mounted) {
            setError('Votre session a expiré. Veuillez vous reconnecter.');
            setLoading(false);
          }
          return;
        }

        const subscription = await getSubscriptionInfo(user.id);
        const savedPhone = user.phone ?? user.user_metadata?.phone ?? user.user_metadata?.telephone ?? '';

        if (!mounted) return;

        setEmail(user.email ?? '');
        setPhone(typeof savedPhone === 'string' ? savedPhone : '');
        setInfo(subscription);
        setLoading(false);
      } catch (err) {
        console.error('[Subscription] Erreur de chargement:', err);
        if (mounted) {
          setError('Impossible de charger les informations de votre abonnement.');
          setLoading(false);
        }
      }
    }

    loadSubscription();
    return () => { mounted = false; };
  }, [onBack, onSuccess]);


  // =====================================================
  // 2. PAIEMENT VIA UNITECHPAY
  // =====================================================
  const handlePay = async () => {
    if (paying) return;
    setError('');

    if (!phone.trim()) {
      setError('Veuillez renseigner votre numéro Wave avant de continuer.');
      return;
    }
    if (!isValidSenegalPhone(phone)) {
      setError('Numéro invalide. Exemple : 771234567 ou +221771234567.');
      return;
    }
    if (!email.trim()) {
      setError('Aucune adresse email associée à votre compte.');
      return;
    }

    setPaying(true);

    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) {
        throw new Error('Session expirée. Veuillez vous reconnecter.');
      }

      const customerPhone = normalizeSenegalPhone(phone);

      console.log('[Subscription] Appel Edge Function create-unitech-payment...');

      const { data, error: fnError } = await supabase.functions.invoke('create-unitech-payment', {
        body: {
          amount: SUBSCRIPTION_PRICE,
          customerEmail: user.email ?? email.trim(),
          customerPhone: customerPhone,
        },
      });

      if (fnError) {
        throw new Error(fnError.message);
      }

      if (data?.error) {
        throw new Error(data.error);
      }

      if (!data?.url) {
        throw new Error('UnitechPay n\'a retourné aucune URL de paiement.');
      }

      const paymentUrl = new URL(data.url);
      if (paymentUrl.protocol !== 'https:') {
        throw new Error('URL de paiement non sécurisée.');
      }

      console.log('[Subscription] Redirection vers UnitechPay...');
      window.location.assign(paymentUrl.toString());

    } catch (err) {
      console.error('[Subscription] ERREUR PAIEMENT:', err);
      setError(getPaymentErrorMessage(err));
      setPaying(false);
    }
  };

  // =====================================================
  // 3. AFFICHAGE
  // =====================================================

  // Écran de succès (après retour d'UnitechPay)
  if (paymentSuccess) {
    return (
      <div className="min-h-screen bg-[#0a0f1e] flex items-center justify-center px-4">
        <div className="bg-[#0d1627] border border-white/5 rounded-2xl p-8 max-w-md w-full text-center">
          <div className="w-20 h-20 bg-emerald-500/20 rounded-full flex items-center justify-center mx-auto mb-6">
            <Check className="w-10 h-10 text-emerald-400" />
          </div>
          <h2 className="text-white text-2xl font-black mb-2">Paiement validé !</h2>
          <p className="text-white/50 text-sm mb-6">
            Votre paiement a bien été pris en compte. Redirection vers votre espace...
          </p>
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-500 mx-auto" />
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0f1e] flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-500" />
      </div>
    );
  }

  const isActive = info?.isActive ?? false;
  const isTrial = info?.status === 'trial';

  return (
    <div
      className="min-h-screen bg-[#0a0f1e] flex items-center justify-center px-4 py-12"
      style={{
        backgroundImage: 'radial-gradient(ellipse at 30% 50%, rgba(16,185,129,0.05) 0%, transparent 60%)',
      }}
    >
      <div className="w-full max-w-lg">
        {onBack && (
          <button onClick={onBack} className="flex items-center gap-2 text-white/40 hover:text-white transition text-sm mb-8">
            <ArrowLeft className="w-4 h-4" /> Retour
          </button>
        )}

        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 bg-emerald-500 rounded-2xl mb-4 shadow-[0_0_30px_rgba(16,185,129,0.4)]">
            <Calculator className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-white text-2xl font-black tracking-tight">Abonnement</h1>
          <p className="text-white/30 text-sm mt-1">Le Comptable · Gestion comptable</p>
        </div>

        {isActive && (
          <div className={`mb-6 rounded-2xl p-4 border ${isTrial ? 'bg-amber-500/10 border-amber-500/20' : 'bg-emerald-500/10 border-emerald-500/20'}`}>
            <div className="flex items-center gap-3">
              {isTrial ? <Clock className="w-5 h-5 text-amber-400" /> : <Check className="w-5 h-5 text-emerald-400" />}
              <div>
                <p className={`font-bold ${isTrial ? 'text-amber-400' : 'text-emerald-400'}`}>
                  {isTrial ? "Période d'essai" : 'Abonnement actif'}
                </p>
                <p className="text-white/50 text-sm">
                  {info?.daysLeft ?? 0} jour{(info?.daysLeft ?? 0) > 1 ? 's' : ''} restant{(info?.daysLeft ?? 0) > 1 ? 's' : ''}
                </p>
              </div>
            </div>
          </div>
        )}

        {!isActive && (
          <div className="mb-6 rounded-2xl p-4 border bg-red-500/10 border-red-500/20">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400" />
              <div>
                <p className="font-bold text-red-400">Abonnement expiré</p>
                <p className="text-white/50 text-sm">Renouvelez pour continuer à utiliser l'application.</p>
              </div>
            </div>
          </div>
        )}

        <div className="bg-[#0d1627] border border-white/5 rounded-2xl p-8">
          <div className="text-center mb-6">
            <p className="text-white/40 text-xs font-bold uppercase tracking-wider mb-2">Formule mensuelle</p>
            <div className="flex items-baseline justify-center gap-1">
              <span className="text-white text-4xl font-black">{SUBSCRIPTION_PRICE.toLocaleString('fr-FR')}</span>
              <span className="text-white/40 text-sm font-bold">FCFA / mois</span>
            </div>
          </div>

          <ul className="space-y-3 mb-8">
            {['Factures et devis illimités', 'Gestion du stock', 'Suivi clients et fournisseurs', 'Rapports et statistiques', 'Support prioritaire'].map((feature) => (
              <li key={feature} className="flex items-center gap-3 text-white/70 text-sm">
                <Check className="w-4 h-4 text-emerald-400 shrink-0" /> {feature}
              </li>
            ))}
          </ul>

          <div className="mb-6">
            <label htmlFor="wave-phone" className="block text-white/70 text-sm font-semibold mb-2">
              Numéro Wave à utiliser <span className="text-red-400 ml-1">*</span>
            </label>
            <div className="relative">
              <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-emerald-400" />
              <input
                id="wave-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="Exemple : 771234567"
                value={phone}
                onChange={(e) => { setPhone(e.target.value); setError(''); }}
                disabled={paying}
                className="w-full bg-[#0a0f1e] border border-white/10 focus:border-emerald-500 rounded-xl py-4 pl-12 pr-4 text-white placeholder:text-white/20 outline-none transition disabled:opacity-50"
              />
            </div>
            <p className="text-white/30 text-xs mt-2">Saisissez votre numéro Wave sénégalais. Exemple : 771234567 ou +221771234567.</p>
          </div>

          <div className="mb-6">
            <p className="text-white/40 text-xs font-bold uppercase tracking-wider mb-3">Paiement sécurisé via UnitechPay</p>
            <p className="text-white/30 text-xs">Wave · Orange Money</p>
          </div>

          {error && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm rounded-xl px-4 py-3 mb-4 flex items-start gap-2">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <p>{error}</p>
            </div>
          )}

          <button
            onClick={handlePay}
            disabled={paying || !email}
            className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed text-white py-4 rounded-xl font-bold text-base transition hover:shadow-[0_0_20px_rgba(16,185,129,0.4)] flex items-center justify-center gap-2"
          >
            {paying ? (
              <>
                <span className="animate-spin rounded-full h-5 w-5 border-2 border-white/30 border-t-white" />
                Redirection vers UnitechPay...
              </>
            ) : (
              <>
                <CreditCard className="w-5 h-5" /> Payer {SUBSCRIPTION_PRICE.toLocaleString('fr-FR')} {SUBSCRIPTION_CURRENCY}
              </>
            )}
          </button>

          <p className="text-white/20 text-xs text-center mt-4 flex items-center justify-center gap-1">
            <Lock className="w-3 h-3" /> Paiement sécurisé · Annulable à tout moment
          </p>

          {onLogout && (
            <button onClick={onLogout} className="w-full text-white/30 hover:text-white text-xs transition py-2 mt-2">
              Se déconnecter
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
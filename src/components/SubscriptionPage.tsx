// src/components/SubscriptionPage.tsx
import { useState, useEffect } from 'react';
import { Calculator, Check, Lock, Clock, AlertTriangle, ArrowLeft, CreditCard } from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  SUBSCRIPTION_PRICE, SUBSCRIPTION_CURRENCY,
  getSubscriptionInfo, createPayDunyaInvoice, type SubscriptionInfo,
} from '../lib/subscription';

interface SubscriptionPageProps {
  onBack?: () => void;
  onLogout?: () => void;
}

export function SubscriptionPage({ onBack, onLogout }: SubscriptionPageProps) {
  const [info, setInfo]           = useState<SubscriptionInfo | null>(null);
  const [loading, setLoading]     = useState(true);
  const [paying, setPaying]       = useState(false);
  const [error, setError]         = useState('');
  const [email, setEmail]         = useState('');

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setEmail(user.email ?? '');
      const sub = await getSubscriptionInfo(user.id);
      setInfo(sub);
      setLoading(false);
    })();
  }, []);

  const handlePay = async () => {
    setPaying(true);
    setError('');
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setError('Session expirée'); setPaying(false); return; }

    const returnUrl = `${window.location.origin}/subscription?paid=1`;
    const { url, error: e } = await createPayDunyaInvoice(user.id, email, returnUrl);

    if (e || !url) {
      setError(e ?? 'Impossible de créer le lien de paiement.');
      setPaying(false);
      return;
    }
    window.location.href = url;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0f1e] flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-500" />
      </div>
    );
  }

  const isActive = info?.isActive ?? false;
  const isTrial  = info?.status === 'trial';

  return (
    <div className="min-h-screen bg-[#0a0f1e] flex items-center justify-center px-4 py-12"
         style={{ backgroundImage: `radial-gradient(ellipse at 30% 50%, rgba(16,185,129,0.05) 0%, transparent 60%)` }}>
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
                  {isTrial ? 'Période d\'essai' : 'Abonnement actif'}
                </p>
                <p className="text-white/50 text-sm">
                  {info!.daysLeft} jour{info!.daysLeft > 1 ? 's' : ''} restant{info!.daysLeft > 1 ? 's' : ''}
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
            {[
              'Factures et devis illimités',
              'Gestion du stock',
              'Suivi clients et fournisseurs',
              'Rapports et statistiques',
              'Support prioritaire',
            ].map((f) => (
              <li key={f} className="flex items-center gap-3 text-white/70 text-sm">
                <Check className="w-4 h-4 text-emerald-400 shrink-0" /> {f}
              </li>
            ))}
          </ul>

          <div className="mb-6">
            <p className="text-white/40 text-xs font-bold uppercase tracking-wider mb-3">Paiement sécurisé via PayDunya</p>
            <p className="text-white/30 text-xs">
              Wave · Orange Money · Free Money · Carte bancaire
            </p>
          </div>

          {error && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm rounded-xl px-4 py-3 mb-4">
              {error}
            </div>
          )}

          <button
            onClick={handlePay}
            disabled={paying}
            className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-white py-4 rounded-xl font-bold text-base transition hover:shadow-[0_0_20px_rgba(16,185,129,0.4)] flex items-center justify-center gap-2"
          >
            {paying ? 'Redirection...' : (
              <>
                <CreditCard className="w-5 h-5" />
                Payer {SUBSCRIPTION_PRICE.toLocaleString('fr-FR')} {SUBSCRIPTION_CURRENCY}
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
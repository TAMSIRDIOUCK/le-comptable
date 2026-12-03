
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
  create221PayInvoice,
  type SubscriptionInfo,
} from '../lib/subscription';

interface SubscriptionPageProps {
  onBack?: () => void;
  onLogout?: () => void;
}

// =====================================================
// CONFIGURATION
// =====================================================

// Domaine officiel de LE COMPTABLE
const APP_URL = 'https://le-comptable.vercel.app';

// URL de retour après le paiement
const PAYMENT_RETURN_URL =
  `${APP_URL}/subscription?paid=1`;

// =====================================================
// VALIDATION DU NUMÉRO SÉNÉGALAIS
// =====================================================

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

  if (cleaned.startsWith('+221')) {
    return cleaned;
  }

  if (cleaned.startsWith('221')) {
    return `+${cleaned}`;
  }

  return `+221${cleaned}`;
}

// =====================================================
// COMPOSANT PRINCIPAL
// =====================================================

export function SubscriptionPage({
  onBack,
  onLogout,
}: SubscriptionPageProps) {
  const [info, setInfo] = useState<SubscriptionInfo | null>(null);

  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);

  const [error, setError] = useState('');

  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');

  // ===================================================
  // 1. CHARGEMENT DES INFORMATIONS UTILISATEUR
  // ===================================================

  useEffect(() => {
    let mounted = true;

    async function loadSubscription() {
      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) {
          throw authError;
        }

        if (!user) {
          if (mounted) {
            setError(
              'Votre session a expiré. Veuillez vous reconnecter.'
            );

            setLoading(false);
          }

          return;
        }

        // Récupération de l'abonnement
        const subscription = await getSubscriptionInfo(user.id);

        // Récupération du numéro utilisateur
        const savedPhone =
          user.phone ??
          user.user_metadata?.phone ??
          user.user_metadata?.telephone ??
          '';

        if (!mounted) return;

        setEmail(user.email ?? '');
        setPhone(
          typeof savedPhone === 'string' ? savedPhone : ''
        );

        setInfo(subscription);
        setLoading(false);

      } catch (err) {
        console.error(
          '[Subscription] Erreur de chargement :',
          err
        );

        if (mounted) {
          setError(
            'Impossible de charger les informations de votre abonnement.'
          );

          setLoading(false);
        }
      }
    }

    loadSubscription();

    return () => {
      mounted = false;
    };
  }, []);

  // ===================================================
  // 2. GESTION DU PAIEMENT 221PAY
  // ===================================================

  const handlePay = async () => {
    if (paying) return;

    setError('');

    // Vérifier le numéro Wave
    if (!phone.trim()) {
      setError(
        'Veuillez renseigner votre numéro Wave avant de continuer.'
      );

      return;
    }

    if (!isValidSenegalPhone(phone)) {
      setError(
        'Numéro Wave invalide. Exemple : 771234567 ou +221771234567.'
      );

      return;
    }

    // Vérifier l'adresse email
    if (!email.trim()) {
      setError(
        'Aucune adresse email associée à votre compte.'
      );

      return;
    }

    setPaying(true);

    try {
      // -----------------------------------------------
      // Vérification de la session Supabase
      // -----------------------------------------------

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error(
          'Session expirée. Veuillez vous reconnecter.'
        );
      }

      // -----------------------------------------------
      // Vérification du domaine de retour
      // -----------------------------------------------

      const parsedReturnUrl = new URL(PAYMENT_RETURN_URL);

      if (
        parsedReturnUrl.protocol !== 'https:' ||
        parsedReturnUrl.origin !== APP_URL
      ) {
        throw new Error(
          'Configuration de l’URL de retour invalide.'
        );
      }

      // -----------------------------------------------
      // Normalisation du numéro Wave
      // -----------------------------------------------

      const customerPhone = normalizeSenegalPhone(phone);

      // -----------------------------------------------
      // Création de la facture 221Pay
      // -----------------------------------------------

      console.log('[Subscription] Création de la facture 221Pay');

      const result = await create221PayInvoice(
        user.id,
        user.email ?? email.trim(),
        PAYMENT_RETURN_URL,
        customerPhone
      );

      // -----------------------------------------------
      // Vérification du résultat
      // -----------------------------------------------

      if (result.error || !result.url) {
        throw new Error(
          result.error ||
          'Impossible de créer le lien de paiement.'
        );
      }

      // -----------------------------------------------
      // Vérification du lien de paiement
      // -----------------------------------------------

      let paymentUrl: URL;

      try {
        paymentUrl = new URL(result.url);
      } catch {
        throw new Error(
          '221Pay a retourné une adresse de paiement invalide.'
        );
      }

      const validPaymentDomain =
        paymentUrl.hostname === 'apps.orvlabs.com' ||
        paymentUrl.hostname.endsWith('.orvlabs.com');

      if (
        paymentUrl.protocol !== 'https:' ||
        !validPaymentDomain
      ) {
        throw new Error(
          'Adresse de paiement non sécurisée ou non autorisée.'
        );
      }

      // -----------------------------------------------
      // Redirection vers 221Pay
      // -----------------------------------------------

      console.log(
        '[Subscription] Redirection vers 221Pay'
      );

      window.location.assign(paymentUrl.toString());

    } catch (err) {
      console.error(
        '[Subscription] Erreur paiement :',
        err
      );

      setError(
        err instanceof Error
          ? err.message
          : 'Une erreur est survenue pendant le paiement.'
      );

      setPaying(false);
    }
  };

  // ===================================================
  // 3. ÉCRAN DE CHARGEMENT
  // ===================================================

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0f1e] flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-500" />
      </div>
    );
  }

  // ===================================================
  // 4. ÉTAT DE L'ABONNEMENT
  // ===================================================

  const isActive = info?.isActive ?? false;
  const isTrial = info?.status === 'trial';

  // ===================================================
  // 5. AFFICHAGE
  // ===================================================

  return (
    <div
      className="min-h-screen bg-[#0a0f1e] flex items-center justify-center px-4 py-12"
      style={{
        backgroundImage:
          'radial-gradient(ellipse at 30% 50%, rgba(16,185,129,0.05) 0%, transparent 60%)',
      }}
    >
      <div className="w-full max-w-lg">

        {/* BOUTON RETOUR */}

        {onBack && (
          <button
            onClick={onBack}
            className="flex items-center gap-2 text-white/40 hover:text-white transition text-sm mb-8"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour
          </button>
        )}

        {/* EN-TÊTE */}

        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 bg-emerald-500 rounded-2xl mb-4 shadow-[0_0_30px_rgba(16,185,129,0.4)]">
            <Calculator className="w-7 h-7 text-white" />
          </div>

          <h1 className="text-white text-2xl font-black tracking-tight">
            Abonnement
          </h1>

          <p className="text-white/30 text-sm mt-1">
            Le Comptable · Gestion comptable
          </p>
        </div>

        {/* ABONNEMENT ACTIF OU PÉRIODE D'ESSAI */}

        {isActive && (
          <div
            className={`mb-6 rounded-2xl p-4 border ${
              isTrial
                ? 'bg-amber-500/10 border-amber-500/20'
                : 'bg-emerald-500/10 border-emerald-500/20'
            }`}
          >
            <div className="flex items-center gap-3">
              {isTrial ? (
                <Clock className="w-5 h-5 text-amber-400" />
              ) : (
                <Check className="w-5 h-5 text-emerald-400" />
              )}

              <div>
                <p
                  className={`font-bold ${
                    isTrial
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                  }`}
                >
                  {isTrial
                    ? "Période d'essai"
                    : 'Abonnement actif'}
                </p>

                <p className="text-white/50 text-sm">
                  {info?.daysLeft ?? 0} jour
                  {(info?.daysLeft ?? 0) > 1 ? 's' : ''} restant
                  {(info?.daysLeft ?? 0) > 1 ? 's' : ''}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ABONNEMENT EXPIRÉ */}

        {!isActive && (
          <div className="mb-6 rounded-2xl p-4 border bg-red-500/10 border-red-500/20">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400" />

              <div>
                <p className="font-bold text-red-400">
                  Abonnement expiré
                </p>

                <p className="text-white/50 text-sm">
                  Renouvelez pour continuer à utiliser l'application.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* CARTE ABONNEMENT */}

        <div className="bg-[#0d1627] border border-white/5 rounded-2xl p-8">

          {/* PRIX */}

          <div className="text-center mb-6">
            <p className="text-white/40 text-xs font-bold uppercase tracking-wider mb-2">
              Formule mensuelle
            </p>

            <div className="flex items-baseline justify-center gap-1">
              <span className="text-white text-4xl font-black">
                {SUBSCRIPTION_PRICE.toLocaleString('fr-FR')}
              </span>

              <span className="text-white/40 text-sm font-bold">
                FCFA / mois
              </span>
            </div>
          </div>

          {/* AVANTAGES */}

          <ul className="space-y-3 mb-8">
            {[
              'Factures et devis illimités',
              'Gestion du stock',
              'Suivi clients et fournisseurs',
              'Rapports et statistiques',
              'Support prioritaire',
            ].map((feature) => (
              <li
                key={feature}
                className="flex items-center gap-3 text-white/70 text-sm"
              >
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                {feature}
              </li>
            ))}
          </ul>

          {/* NUMÉRO WAVE */}

          <div className="mb-6">
            <label
              htmlFor="wave-phone"
              className="block text-white/70 text-sm font-semibold mb-2"
            >
              Numéro Wave à utiliser
              <span className="text-red-400 ml-1">*</span>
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
                onChange={(e) => {
                  setPhone(e.target.value);
                  setError('');
                }}
                disabled={paying}
                className="w-full bg-[#0a0f1e] border border-white/10 focus:border-emerald-500 rounded-xl py-4 pl-12 pr-4 text-white placeholder:text-white/20 outline-none transition disabled:opacity-50"
              />
            </div>

            <p className="text-white/30 text-xs mt-2">
              Saisissez votre numéro Wave sénégalais.
              Exemple : 771234567 ou +221771234567.
            </p>
          </div>

          {/* MOYENS DE PAIEMENT */}

          <div className="mb-6">
            <p className="text-white/40 text-xs font-bold uppercase tracking-wider mb-3">
              Paiement sécurisé via 221Pay
            </p>

            <p className="text-white/30 text-xs">
              Wave · Orange Money · Free Money · Carte bancaire
            </p>
          </div>

          {/* ERREUR */}

          {error && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm rounded-xl px-4 py-3 mb-4 flex items-start gap-2">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <p>{error}</p>
            </div>
          )}

          {/* BOUTON PAIEMENT */}

          <button
            onClick={handlePay}
            disabled={paying || !email}
            className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed text-white py-4 rounded-xl font-bold text-base transition hover:shadow-[0_0_20px_rgba(16,185,129,0.4)] flex items-center justify-center gap-2"
          >
            {paying ? (
              <>
                <span className="animate-spin rounded-full h-5 w-5 border-2 border-white/30 border-t-white" />
                Redirection vers 221Pay...
              </>
            ) : (
              <>
                <CreditCard className="w-5 h-5" />
                Payer{' '}
                {SUBSCRIPTION_PRICE.toLocaleString('fr-FR')}{' '}
                {SUBSCRIPTION_CURRENCY}
              </>
            )}
          </button>

          {/* SÉCURITÉ */}

          <p className="text-white/20 text-xs text-center mt-4 flex items-center justify-center gap-1">
            <Lock className="w-3 h-3" />
            Paiement sécurisé · Annulable à tout moment
          </p>

          {/* DÉCONNEXION */}

          {onLogout && (
            <button
              onClick={onLogout}
              className="w-full text-white/30 hover:text-white text-xs transition py-2 mt-2"
            >
              Se déconnecter
            </button>
          )}

        </div>
      </div>
    </div>
  );
}

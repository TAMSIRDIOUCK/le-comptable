// src/lib/subscription.ts
import { supabase } from './supabase';

export const SUBSCRIPTION_PRICE = 10000; // FCFA / mois
export const SUBSCRIPTION_CURRENCY = 'XOF';
export const TRIAL_DAYS = 7;

export type SubscriptionStatus = 'trial' | 'active' | 'expired' | 'pending' | 'cancelled';

export interface SubscriptionInfo {
  status: SubscriptionStatus;
  expiresAt: string | null;
  trialEndsAt: string | null;
  daysLeft: number;
  isActive: boolean;
}

const PROFILE_TABLE = 'profiles_comptable';

function daysBetween(from: Date, to: Date): number {
  return Math.max(0, Math.ceil((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24)));
}

export async function getSubscriptionInfo(userId: string): Promise<SubscriptionInfo> {
  const { data, error } = await supabase
    .from(PROFILE_TABLE)
    .select('subscription_status, subscription_expires_at, trial_ends_at')
    .eq('id', userId)
    .maybeSingle();

  if (error || !data) {
    return { status: 'expired', expiresAt: null, trialEndsAt: null, daysLeft: 0, isActive: false };
  }

  const now = new Date();
  const status = (data.subscription_status ?? 'trial') as SubscriptionStatus;
  const expiresAt = data.subscription_expires_at;
  const trialEndsAt = data.trial_ends_at;

  let isActive = false;
  let daysLeft = 0;

  if (status === 'active' && expiresAt && new Date(expiresAt) > now) {
    isActive = true;
    daysLeft = daysBetween(now, new Date(expiresAt));
  } else if (status === 'trial' && trialEndsAt && new Date(trialEndsAt) > now) {
    isActive = true;
    daysLeft = daysBetween(now, new Date(trialEndsAt));
  }

  return { status, expiresAt, trialEndsAt, daysLeft, isActive };
}

/**
 * Crée une facture PayDunya et retourne l'URL de paiement.
 * Appelé depuis le frontend (la clé PRIVATE reste côté serveur via Edge Function).
 */
export async function createPayDunyaInvoice(
  userId: string,
  email: string,
  returnUrl: string,
): Promise<{ url: string | null; error?: string }> {
  try {
    const res = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-paydunya-invoice`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
        },
        body: JSON.stringify({ userId, email, returnUrl }),
      },
    );

    // ✅ Lecture texte + parsing protégé : évite "Unexpected end of JSON input"
    const raw = await res.text();
    let data: any = {};

    if (raw && raw.trim() !== '') {
      try {
        data = JSON.parse(raw);
      } catch {
        console.error('Réponse non-JSON de create-paydunya-invoice:', {
          status: res.status,
          body: raw.slice(0, 500),
        });
        return {
          url: null,
          error: `Réponse invalide du serveur (HTTP ${res.status})`,
        };
      }
    }

    if (!res.ok) {
      return {
        url: null,
        error: data?.error ?? `Erreur serveur (HTTP ${res.status})`,
      };
    }

    if (!data.url) {
      return { url: null, error: 'Aucune URL de paiement retournée' };
    }

    return { url: data.url };
  } catch (e: any) {
    return { url: null, error: e?.message ?? 'Erreur réseau' };
  }
}
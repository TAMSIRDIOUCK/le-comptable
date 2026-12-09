// src/lib/subscription.ts
import { supabase } from "./supabase";

export const SUBSCRIPTION_PRICE = 500;
export const SUBSCRIPTION_CURRENCY = "XOF";
export const TRIAL_DAYS = 7; // <-- Remis ici pour corriger l'erreur de build

export type SubscriptionStatus = "trial" | "active" | "expired" | "pending";

export interface SubscriptionInfo {
  status: SubscriptionStatus;
  expiresAt: string | null;
  daysLeft: number;
  isActive: boolean;
}

// Calcul du nombre de jours restants
function daysBetween(from: Date, to: Date): number {
  return Math.max(
    0,
    Math.ceil((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24))
  );
}

export async function getSubscriptionInfo(
  userId: string
): Promise<SubscriptionInfo> {
  // On interroge la table 'subscriptions' (remplie par le webhook UnitechPay)
  const { data, error } = await supabase
    .from("subscriptions")
    .select("status, expires_at")
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !data) {
    console.error(
      "[Subscription] Erreur ou données manquantes dans 'subscriptions':",
      error
    );
    return {
      status: "expired",
      expiresAt: null,
      daysLeft: 0,
      isActive: false,
    };
  }

  const now = new Date();
  const status = (data.status ?? "expired") as SubscriptionStatus;
  const expiresAt = data.expires_at;
  let isActive = false;
  let daysLeft = 0;

  if (status === "active" && expiresAt && new Date(expiresAt) > now) {
    isActive = true;
    daysLeft = daysBetween(now, new Date(expiresAt));
  }

  return {
    status,
    expiresAt,
    daysLeft,
    isActive,
  };
}
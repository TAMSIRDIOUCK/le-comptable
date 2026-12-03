
// src/lib/subscription.ts

import { supabase } from "./supabase";

export const SUBSCRIPTION_PRICE = 10000;
export const SUBSCRIPTION_CURRENCY = "XOF";
export const TRIAL_DAYS = 7;

export type SubscriptionStatus =
  | "trial"
  | "active"
  | "expired"
  | "pending"
  | "cancelled";

export interface SubscriptionInfo {
  status: SubscriptionStatus;
  expiresAt: string | null;
  trialEndsAt: string | null;
  daysLeft: number;
  isActive: boolean;
}

const PROFILE_TABLE = "profiles_comptable";
const ALLOWED_RETURN_ORIGIN = "https://barber-lunge.vercel.app";

// Calcul du nombre de jours restants
function daysBetween(from: Date, to: Date): number {
  return Math.max(
    0,
    Math.ceil(
      (to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24),
    ),
  );
}

// Vérification et normalisation du numéro sénégalais
function normalizeSenegalPhone(value: unknown): string | null {
  if (typeof value !== "string") return null;

  const cleaned = value.replace(/[\s().-]/g, "");

  if (/^\+2217\d{8}$/.test(cleaned)) {
    return cleaned;
  }

  if (/^2217\d{8}$/.test(cleaned)) {
    return `+${cleaned}`;
  }

  if (/^7\d{8}$/.test(cleaned)) {
    return `+221${cleaned}`;
  }

  return null;
}

// Récupération des informations d'abonnement
export async function getSubscriptionInfo(
  userId: string,
): Promise<SubscriptionInfo> {
  const { data, error } = await supabase
    .from(PROFILE_TABLE)
    .select(
      "subscription_status, subscription_expires_at, trial_ends_at",
    )
    .eq("id", userId)
    .maybeSingle();

  if (error || !data) {
    console.error(
      "[Subscription] Erreur lecture abonnement :",
      error,
    );

    return {
      status: "expired",
      expiresAt: null,
      trialEndsAt: null,
      daysLeft: 0,
      isActive: false,
    };
  }

  const now = new Date();

  const status = (
    data.subscription_status ?? "trial"
  ) as SubscriptionStatus;

  const expiresAt = data.subscription_expires_at;
  const trialEndsAt = data.trial_ends_at;

  let isActive = false;
  let daysLeft = 0;

  if (
    status === "active" &&
    expiresAt &&
    new Date(expiresAt) > now
  ) {
    isActive = true;
    daysLeft = daysBetween(now, new Date(expiresAt));
  } else if (
    status === "trial" &&
    trialEndsAt &&
    new Date(trialEndsAt) > now
  ) {
    isActive = true;
    daysLeft = daysBetween(now, new Date(trialEndsAt));
  }

  return {
    status,
    expiresAt,
    trialEndsAt,
    daysLeft,
    isActive,
  };
}

/**
 * Crée une demande de paiement Wave via 221Pay.
 *
 * Le montant est fixé côté serveur.
 * La clé privée 221Pay reste dans les secrets Supabase.
 * Le numéro Wave est saisi par l'utilisateur sur la page abonnement.
 */
export async function create221PayInvoice(
  userId: string,
  email: string,
  returnUrl: string,
  customerPhone?: string,
): Promise<{ url: string | null; error?: string }> {
  try {
    // 1. Vérifier l'identifiant utilisateur
    if (!userId) {
      return {
        url: null,
        error: "Utilisateur non identifié. Reconnectez-vous.",
      };
    }

    // 2. Vérifier l'adresse email
    if (!email || !email.includes("@")) {
      return {
        url: null,
        error: "Adresse email invalide.",
      };
    }

    // 3. Vérifier le numéro Wave
    const formattedPhone = normalizeSenegalPhone(customerPhone);

    if (!formattedPhone) {
      return {
        url: null,
        error:
          "Numéro Wave manquant ou invalide. Veuillez saisir un numéro sénégalais valide.",
      };
    }

    // 4. Vérifier l'URL de retour
    let parsedUrl: URL;

    try {
      parsedUrl = new URL(returnUrl);
    } catch {
      return {
        url: null,
        error: "URL de retour invalide.",
      };
    }

    if (
      parsedUrl.protocol !== "https:" ||
      parsedUrl.origin !== ALLOWED_RETURN_ORIGIN
    ) {
      return {
        url: null,
        error: "URL de retour non autorisée.",
      };
    }

    // 5. Vérifier la session Supabase
    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError || !session) {
      return {
        url: null,
        error:
          "Votre session a expiré. Veuillez vous reconnecter.",
      };
    }

    // Vérifier que l'utilisateur connecté correspond à la demande
    if (session.user.id !== userId) {
      return {
        url: null,
        error: "Utilisateur incorrect. Reconnectez-vous.",
      };
    }

    // 6. Vérifier l'email de la session
    const authenticatedEmail = session.user.email;

    if (!authenticatedEmail) {
      return {
        url: null,
        error:
          "Aucune adresse email associée à votre compte.",
      };
    }

    // 7. Appeler la fonction Edge Supabase
    console.log("[221Pay] Création de la demande de paiement", {
      userId: session.user.id,
      amount: SUBSCRIPTION_PRICE,
      currency: SUBSCRIPTION_CURRENCY,
      phone: formattedPhone,
    });

    const { data, error } = await supabase.functions.invoke(
      "create-221pay-invoice",
      {
        body: {
          userId: session.user.id,
          email: authenticatedEmail || email.trim().toLowerCase(),
          returnUrl: parsedUrl.toString(),
          customer_phone: formattedPhone,
        },
      },
    );

    // 8. Gérer les erreurs de la fonction Supabase
    if (error) {
      let details =
        error.message ||
        "Erreur de communication avec Supabase.";

      try {
        const context = (error as any).context;

        if (context instanceof Response) {
          const responseText = await context.clone().text();

          if (responseText) {
            try {
              const responseData = JSON.parse(responseText);

              details =
                responseData.error ||
                responseData.message ||
                details;
            } catch {
              details = responseText;
            }
          }
        }
      } catch (parseError) {
        console.error(
          "[221Pay] Impossible de lire le détail de l'erreur :",
          parseError,
        );
      }

      console.error("[221Pay] Erreur Edge Function :", {
        message: error.message,
        details,
      });

      return {
        url: null,
        error: details,
      };
    }

    // 9. Vérifier la réponse de 221Pay
    if (!data || data.success !== true) {
      console.error(
        "[221Pay] Réponse de paiement invalide :",
        data,
      );

      return {
        url: null,
        error:
          data?.error ||
          data?.message ||
          "221Pay n'a pas pu créer le paiement.",
      };
    }

    // 10. Récupérer le lien de paiement
    const paymentUrl =
      data.checkout_url ||
      data.url;

    if (
      typeof paymentUrl !== "string" ||
      !paymentUrl.startsWith("https://")
    ) {
      console.error(
        "[221Pay] URL de paiement absente :",
        data,
      );

      return {
        url: null,
        error:
          "Aucun lien de paiement valide reçu de 221Pay.",
      };
    }

    // 11. Retourner le lien de paiement
    console.log("[221Pay] Lien de paiement reçu", {
      reference: data.merchant_reference,
      paymentId: data.payment_id,
      status: data.status,
    });

    return {
      url: paymentUrl,
    };

  } catch (error) {
    console.error(
      "[221Pay] Erreur inattendue :",
      error,
    );

    return {
      url: null,
      error:
        error instanceof Error
          ? error.message
          : "Une erreur inattendue est survenue.",
    };
  }
}

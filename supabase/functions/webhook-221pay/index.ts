import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const API_221_PAY = Deno.env.get("API_221_PAY") ?? "";
const WEBHOOK_SECRET = Deno.env.get("WEBHOOK_SECRET") ?? "";

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;

  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

async function verifySignature(
  rawBody: string,
  timestamp: string,
  signatureHeader: string,
): Promise<boolean> {
  if (!WEBHOOK_SECRET || !timestamp || !signatureHeader) return false;

  const timestampNumber = Number(timestamp);
  if (!Number.isFinite(timestampNumber)) return false;

  // Refuse les signatures datant de plus de 5 minutes.
  if (Math.abs(Date.now() / 1000 - timestampNumber) > 300) {
    return false;
  }

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(WEBHOOK_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const message = `${timestamp}.${rawBody}`;
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(message),
  );

  const hex = Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

  const received = signatureHeader.startsWith("v1=")
    ? signatureHeader.slice(3)
    : signatureHeader;

  return safeEqual(hex.toLowerCase(), received.toLowerCase());
}

serve(async (req) => {
  if (req.method !== "POST") {
    return json({ error: "Méthode non autorisée" }, 405);
  }

  if (!SUPABASE_URL || !SERVICE_ROLE_KEY || !API_221_PAY || !WEBHOOK_SECRET) {
    console.error("Un ou plusieurs secrets sont manquants.");
    return json({ error: "Configuration serveur incomplète" }, 500);
  }

  try {
    // Lire le corps brut avant toute conversion JSON.
    const rawBody = await req.text();

    const timestamp = req.headers.get("X-221-Timestamp") ?? "";
    const signature = req.headers.get("X-221-Signature") ?? "";

    const valid = await verifySignature(rawBody, timestamp, signature);

    if (!valid) {
      console.error("Signature 221Pay invalide.");
      return json({ error: "Signature invalide" }, 401);
    }

    const event = JSON.parse(rawBody);

    const eventId =
      req.headers.get("X-221-Event-Id") ??
      event.id ??
      "";

    const eventType = event.type ?? "";

    if (!eventId || !eventType) {
      return json({ error: "Identifiant ou type d'événement manquant" }, 400);
    }

    // Événement de test envoyé depuis le tableau de bord 221Pay.
    if (eventType === "test.ping") {
      return json({ received: true, message: "Webhook de test reçu" });
    }

    // Réserver l'événement pour éviter un double traitement.
    const { error: insertError } = await supabase
      .from("payment_webhook_events")
      .insert({
        event_id: eventId,
        event_type: eventType,
        processed: false,
      });

    if (insertError) {
      if (insertError.code === "23505") {
        return json({ received: true, message: "Événement déjà reçu" });
      }

      console.error("Erreur enregistrement événement :", insertError);
      return json({ error: "Impossible d'enregistrer l'événement" }, 500);
    }

    // Les autres événements ne doivent jamais activer un abonnement.
    if (eventType !== "payment.succeeded") {
      await supabase
        .from("payment_webhook_events")
        .update({ processed: true })
        .eq("event_id", eventId);

      return json({ received: true, message: "Événement ignoré" });
    }

    const paymentId = event.object_id;

    if (!paymentId) {
      await supabase
        .from("payment_webhook_events")
        .delete()
        .eq("event_id", eventId);

      return json({ error: "Identifiant du paiement manquant" }, 400);
    }

    // Vérifier le paiement directement auprès de 221Pay.
    const paymentResponse = await fetch(
      `https://apps.orvlabs.com/v1/payments/${encodeURIComponent(paymentId)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${API_221_PAY}`,
          "Content-Type": "application/json",
        },
      },
    );

    const paymentText = await paymentResponse.text();
    let paymentData: any;

    try {
      paymentData = JSON.parse(paymentText);
    } catch {
      throw new Error("Réponse de vérification 221Pay invalide.");
    }

    if (!paymentResponse.ok) {
      throw new Error(
        `Vérification 221Pay impossible : HTTP ${paymentResponse.status}`,
      );
    }

    const payment =
      paymentData.payment ??
      paymentData.data ??
      paymentData;

    if (payment.status !== "confirmed") {
      throw new Error(`Paiement non confirmé : ${payment.status}`);
    }

    if (
      String(payment.amount) !== "10000" ||
      payment.currency !== "XOF"
    ) {
      throw new Error("Montant ou devise du paiement incorrect.");
    }

    // La référence créée par la fonction de facture doit être :
    // user_UUID_TIMESTAMP
    const merchantReference = payment.merchant_reference ?? "";
    const referenceMatch = merchantReference.match(
      /^user_([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})_\d+$/i,
    );

    if (!referenceMatch) {
      throw new Error("Référence marchand invalide.");
    }

    const userId = referenceMatch[1];

    // Récupérer l'abonnement actuel du compte.
    const { data: profile, error: profileError } = await supabase
      .from("profiles_comptable")
      .select("subscription_expires_at")
      .eq("id", userId)
      .maybeSingle();

    if (profileError) {
      throw new Error(`Erreur lecture profil : ${profileError.message}`);
    }

    if (!profile) {
      throw new Error("Profil utilisateur introuvable.");
    }

    const now = new Date();
    const currentExpiry = profile.subscription_expires_at
      ? new Date(profile.subscription_expires_at)
      : now;

    const startDate = currentExpiry > now ? currentExpiry : now;
    const newExpiry = new Date(startDate);
    newExpiry.setDate(newExpiry.getDate() + 30);

    // Activer ou prolonger l'abonnement de 30 jours.
    const { error: updateError } = await supabase
      .from("profiles_comptable")
      .update({
        subscription_status: "active",
        subscription_expires_at: newExpiry.toISOString(),
      })
      .eq("id", userId);

    if (updateError) {
      throw new Error(`Erreur activation abonnement : ${updateError.message}`);
    }

    await supabase
      .from("payment_webhook_events")
      .update({ processed: true })
      .eq("event_id", eventId);

    return json({
      received: true,
      subscription_activated: true,
      user_id: userId,
      expires_at: newExpiry.toISOString(),
    });
  } catch (error) {
    console.error("Erreur webhook 221Pay :", error);

    return json({
      error: error instanceof Error ? error.message : "Erreur interne",
    }, 500);
  }
});

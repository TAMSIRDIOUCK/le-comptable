import { serve } from "https://deno.land/std@0.177.0/http/server.ts"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { userId, email, returnUrl } = await req.json()

    if (!userId || !email || !returnUrl) {
      throw new Error('Paramètres manquants : userId, email ou returnUrl')
    }

    const apiKey = Deno.env.get('API_221_PAY')
    if (!apiKey) {
      throw new Error('Clé API 221Pay non configurée dans les secrets Supabase')
    }

    const idempotencyKey = `sub-${userId}-${Date.now()}`
    const merchantReference = `user_${userId}_${Date.now()}`

    const response221 = await fetch('https://apps.orvlabs.com/v1/payments', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        amount: "10000",
        currency: "XOF",
        rail: "sn_wave",
        merchant_reference: merchantReference,
        return_url: returnUrl,
      }),
    })

    const responseText = await response221.text()
    let data: any = {}

    try {
      data = JSON.parse(responseText)
    } catch {
      return new Response(
        JSON.stringify({ error: `Réponse invalide de 221Pay (HTTP ${response221.status})` }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (!response221.ok) {
      return new Response(
        JSON.stringify({ error: data?.message || data?.error || `Erreur 221Pay (HTTP ${response221.status})` }),
        { status: response221.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const paymentUrl = data.url || data.payment_url || data.checkout_url
    if (!paymentUrl) {
      return new Response(
        JSON.stringify({ error: 'Aucune URL de paiement retournée par 221Pay' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    return new Response(
      JSON.stringify({ url: paymentUrl }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

    } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur interne du serveur'
    return new Response(
      JSON.stringify({ error: message }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})

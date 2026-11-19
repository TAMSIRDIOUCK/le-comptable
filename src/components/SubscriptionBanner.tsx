// src/components/SubscriptionBanner.tsx
import { AlertTriangle, ArrowRight } from 'lucide-react';

interface SubscriptionBannerProps {
  daysLeft: number;
  onNavigateToSubscription: () => void;
}

export function SubscriptionBanner({ daysLeft, onNavigateToSubscription }: SubscriptionBannerProps) {
  // On affiche l'alerte uniquement s'il reste 5 jours ou moins
  if (daysLeft > 5) return null;

  return (
    <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-3 sm:px-6 lg:px-8">
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 max-w-7xl mx-auto">
        <div className="flex items-center gap-3 text-amber-400">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <p className="text-sm font-medium">
            {daysLeft === 0 
              ? "Votre abonnement a expiré. Renouvelez pour continuer." 
              : `Attention : votre abonnement expire dans ${daysLeft} jour${daysLeft > 1 ? 's' : ''}.`}
          </p>
        </div>
        <button
          onClick={onNavigateToSubscription}
          className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold px-4 py-2 rounded-lg transition shrink-0"
        >
          Renouveler maintenant <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
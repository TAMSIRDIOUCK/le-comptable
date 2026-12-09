// src/App.tsx
import { useState, useEffect } from 'react';
import { ClientApp, type AuthUser } from './components/Clientapp';
import DashboardPage from './components/Dashboardpage';
import ProduitsPage from "./components/produits/ProduitsPage";
import NouvelleVentePage from './components/Nouvelleventepage';
import FacturesPage from './components/Facturespage';
import ClientsPage from './components/Clientspage';
import ParametresPage from './components/Parametrespage';
import { getSubscriptionInfo, type SubscriptionInfo } from './lib/subscription';
import { Calculator, LayoutDashboard, Package, FileText, Plus, Users, Settings, Menu, X, LogOut, AlertTriangle, ArrowRight } from 'lucide-react';
import type { Profile, Client } from './types';

// Assurez-vous d'importer la page d'abonnement si ce n'est pas déjà fait
import { SubscriptionPage } from './components/SubscriptionPage'; // <-- À AJUSTER SELON VOTRE CHEMIN

type Tab = 'dashboard' | 'produits' | 'nouvelle-vente' | 'factures' | 'clients' | 'parametres';

interface AppShellProps {
  authUser: AuthUser;
  onLogout: () => void;
  refreshSubscription: () => Promise<void>;
  forceSubscription: () => void;
  showSubscription: boolean; // <-- Ajout d'une prop pour afficher la page d'abonnement
  onBackFromSubscription: () => void;
}

function AppShell({ 
  authUser, 
  onLogout, 
  refreshSubscription, 
  forceSubscription,
  showSubscription,
  onBackFromSubscription
}: AppShellProps) {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [profile, setProfile] = useState<Profile>(authUser.profile);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openFactureId, setOpenFactureId] = useState<string | null>(null);
  const [preselectedClient, setPreselectedClient] = useState<Client | null>(null);
  
  const [subInfo, setSubInfo] = useState<SubscriptionInfo | null>(null);

  // Charger les infos d'abonnement au montage
  useEffect(() => {
    getSubscriptionInfo(authUser.id).then(setSubInfo);
  }, [authUser.id]);

  const navItems: { key: Tab; label: string; icon: any; primary?: boolean }[] = [
    { key: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
    { key: 'nouvelle-vente', label: 'Nouvelle vente', icon: Plus, primary: true },
    { key: 'factures', label: 'Factures', icon: FileText },
    { key: 'produits', label: 'Produits', icon: Package },
    { key: 'clients', label: 'Clients', icon: Users },
    { key: 'parametres', label: 'Paramètres', icon: Settings },
  ];

  const navigate = (t: Tab, factureId?: string, client?: Client | null) => {
    setTab(t);
    if (factureId) setOpenFactureId(factureId);
    else setOpenFactureId(null);
    
    if (client) {
      setPreselectedClient(client);
    } else if (t !== 'nouvelle-vente') {
      setPreselectedClient(null);
    }
    
    setMenuOpen(false);
  };

  const handleFactureCreee = (factureId: string) => {
    navigate('factures', factureId);
    setPreselectedClient(null);
  };

  const handleCreerFactureFromClient = (client: Client) => {
    navigate('nouvelle-vente', undefined, client);
  };

  // Si on doit afficher la page d'abonnement (par exemple en cas d'expiration ou de renouvellement)
  if (showSubscription) {
    return (
      <SubscriptionPage 
        onBack={onBackFromSubscription}
        onLogout={onLogout}
        onSuccess={async () => {
          // 1. On rafraîchit l'abonnement global dans ClientApp
          await refreshSubscription();
          // 2. On force la mise à jour locale
          const updatedSub = await getSubscriptionInfo(authUser.id);
          setSubInfo(updatedSub);
          // 3. On retourne au dashboard
          onBackFromSubscription();
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#060d1a] font-['DM_Sans',_system-ui,_sans-serif]">
      
      {/* Sidebar desktop (Gauche) */}
      <aside className="fixed left-0 top-0 bottom-0 w-60 bg-[#0a0f1e] border-r border-white/5 flex flex-col z-50 hidden lg:flex">
        <div className="p-6 border-b border-white/5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-emerald-500 rounded-xl flex items-center justify-center shadow-[0_0_15px_rgba(16,185,129,0.4)]">
              <Calculator className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="text-white font-black text-sm tracking-wider uppercase">Le Comptable</div>
              <div className="text-white/30 text-xs truncate max-w-[140px]">{profile.company_name}</div>
            </div>
          </div>
        </div>
        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {navItems.map(item => (
            <button
              key={item.key}
              onClick={() => navigate(item.key)}
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${
                tab === item.key
                  ? item.primary
                    ? 'bg-emerald-500 text-white shadow-[0_0_15px_rgba(16,185,129,0.3)]'
                    : 'bg-white/10 text-white'
                  : item.primary
                    ? 'bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20'
                    : 'text-white/40 hover:text-white hover:bg-white/5'
              }`}
            >
              <item.icon className="w-4 h-4 shrink-0" />
              {item.label}
            </button>
          ))}
        </nav>
        <div className="p-4 border-t border-white/5">
          <button
            onClick={onLogout}
            className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium text-white/30 hover:text-white hover:bg-white/5 transition"
          >
            <LogOut className="w-4 h-4" /> Se déconnecter
          </button>
        </div>
      </aside>

      {/* Header mobile (Haut) */}
      <header className="lg:hidden fixed top-0 left-0 right-0 z-50 bg-[#0a0f1e]/95 backdrop-blur border-b border-white/5 h-14 flex items-center justify-between px-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 bg-emerald-500 rounded-lg flex items-center justify-center">
            <Calculator className="w-4 h-4 text-white" />
          </div>
          <span className="text-white font-black text-sm uppercase tracking-wider">Le Comptable</span>
        </div>
        <button onClick={() => setMenuOpen(m => !m)} className="text-white/60 hover:text-white transition p-1">
          {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {/* Menu mobile overlay */}
      {menuOpen && (
        <div className="lg:hidden fixed inset-0 z-40 bg-black/60 backdrop-blur-sm" onClick={() => setMenuOpen(false)}>
          <div className="absolute left-0 top-14 bottom-0 w-64 bg-[#0a0f1e] border-r border-white/5 p-4 space-y-1 overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="px-4 py-2 mb-2">
              <div className="text-white/40 text-xs uppercase tracking-wide">Entreprise</div>
              <div className="text-white font-bold text-sm truncate">{profile.company_name}</div>
            </div>
            {navItems.map(item => (
              <button key={item.key} onClick={() => navigate(item.key)} className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition ${tab === item.key ? (item.primary ? 'bg-emerald-500 text-white' : 'bg-white/10 text-white') : (item.primary ? 'bg-emerald-500/10 text-emerald-400' : 'text-white/40 hover:text-white hover:bg-white/5')}`}>
                <item.icon className="w-4 h-4" /> {item.label}
              </button>
            ))}
            <button onClick={onLogout} className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-white/30 hover:text-white hover:bg-white/5 transition mt-4">
              <LogOut className="w-4 h-4" /> Se déconnecter
            </button>
          </div>
        </div>
      )}

      {/* Zone de contenu principal (Droite) */}
      <main className="lg:pl-60 pt-14 lg:pt-0 pb-16 lg:pb-0 flex flex-col min-h-screen">
        
        {/* Bandeau d'alerte (Prend toute la largeur du contenu) */}
        {subInfo && subInfo.daysLeft <= 5 && (
          <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-3 sm:px-6 lg:px-8 shrink-0">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 max-w-7xl mx-auto">
              <div className="flex items-center gap-3 text-amber-400 w-full sm:w-auto text-center sm:text-left">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <p className="text-sm font-medium">
                  {subInfo.daysLeft === 0 
                    ? "Votre abonnement a expiré. Renouvelez pour continuer." 
                    : `Attention : votre abonnement expire dans ${subInfo.daysLeft} jour${subInfo.daysLeft > 1 ? 's' : ''}.`}
                </p>
              </div>
              <button
                onClick={() => forceSubscription()}
                className="flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold px-4 py-2 rounded-lg transition shrink-0 w-full sm:w-auto mt-2 sm:mt-0"
              >
                Renouveler maintenant <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Contenu des pages */}
        <div className="flex-1 p-4 sm:p-6 lg:p-8">
          {tab === 'dashboard' && <DashboardPage userId={authUser.id} profile={profile} onGoTo={t => navigate(t as Tab)} />}
          {tab === 'produits' && <ProduitsPage userId={authUser.id} />}
          {tab === 'nouvelle-vente' && (
            <NouvelleVentePage 
              userId={authUser.id} 
              onFactureCreee={handleFactureCreee} 
              preselectedClient={preselectedClient} 
            />
          )}
          {tab === 'factures' && <FacturesPage userId={authUser.id} profile={profile} onNouvelleFacture={() => navigate('nouvelle-vente')} openFactureId={openFactureId} />}
          {tab === 'clients' && (
            <ClientsPage 
              userId={authUser.id} 
              onCreerFacture={handleCreerFactureFromClient} 
            />
          )}
          {tab === 'parametres' && <ParametresPage profile={profile} onProfileUpdated={setProfile} onLogout={onLogout} />}
        </div>
      </main>

      {/* Bottom nav mobile */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-[#0a0f1e]/95 backdrop-blur border-t border-white/5 grid grid-cols-5 h-16">
        {[
          { key: 'dashboard' as Tab, icon: LayoutDashboard, label: 'Accueil' },
          { key: 'produits' as Tab, icon: Package, label: 'Stock' },
          { key: 'nouvelle-vente' as Tab, icon: Plus, label: 'Vente', primary: true },
          { key: 'factures' as Tab, icon: FileText, label: 'Factures' },
          { key: 'clients' as Tab, icon: Users, label: 'Clients' },
        ].map(item => (
          <button
            key={item.key}
            onClick={() => navigate(item.key)}
            className={`flex flex-col items-center justify-center gap-1 transition ${tab === item.key ? (item.primary ? 'text-emerald-400' : 'text-white') : 'text-white/30 hover:text-white'}`}
          >
            {item.primary ? (
              <div className="w-10 h-10 rounded-xl bg-emerald-500 flex items-center justify-center shadow-[0_0_15px_rgba(16,185,129,0.4)] -mt-3">
                <item.icon className="w-5 h-5 text-white" />
              </div>
            ) : (
              <item.icon className="w-5 h-5" />
            )}
            {!item.primary && <span className="text-[9px] font-medium">{item.label}</span>}
          </button>
        ))}
      </nav>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700;800;900&display=swap');
      `}</style>
    </div>
  );
}

export default function App() {
  // L'état pour gérer l'affichage de la page d'abonnement
  const [showSubscriptionPage, setShowSubscriptionPage] = useState(false);

  return (
    <ClientApp>
      {(authUser: AuthUser, onLogout, refreshSubscription, forceSubscription) => (
        <AppShell 
          authUser={authUser} 
          onLogout={onLogout} 
          refreshSubscription={refreshSubscription}
          forceSubscription={forceSubscription}
          showSubscription={showSubscriptionPage || window.location.search.includes('paid=1')} 
          onBackFromSubscription={() => {
            setShowSubscriptionPage(false);
            // Supprime le paramètre ?paid=1 de l'URL
            window.history.replaceState({}, document.title, window.location.pathname);
          }}
        />
      )}
    </ClientApp>
  );
}
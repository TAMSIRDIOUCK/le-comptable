// src/components/FacturesPage.tsx
import { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import { 
  FileText, Eye, Trash2, Search, CheckCircle, Clock, AlertCircle, 
  XCircle, Plus, Edit, Filter, X, Package, Users 
} from 'lucide-react';
import type { Facture, Profile } from '../types';
import FactureView from './Factureview';
import ModifierFacture from './ModifierFacture';

interface FacturesPageProps {
  userId: string;
  profile: Profile;
  onNouvelleFacture: () => void;
  openFactureId?: string | null;
}

const STATUTS = ['Toutes', 'brouillon', 'emise', 'payee', 'annulee'];
const STATUT_CONFIG = {
  brouillon: { label: 'Brouillon', color: 'text-white/40 bg-white/5 border-white/10', icon: Clock },
  emise: { label: 'Émise', color: 'text-blue-400 bg-blue-500/10 border-blue-500/20', icon: AlertCircle },
  payee: { label: 'Payée', color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20', icon: CheckCircle },
  annulee: { label: 'Annulée', color: 'text-red-400 bg-red-500/10 border-red-500/20', icon: XCircle },
};

const fmt = (v: number) => new Intl.NumberFormat('fr-FR').format(Math.round(v));
const fmtDate = (d: string) =>
  new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });

export default function FacturesPage({ userId, profile, onNouvelleFacture, openFactureId }: FacturesPageProps) {
  const [factures, setFactures] = useState<Facture[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQ, setSearchQ] = useState('');
  const [statutFilter, setStatutFilter] = useState('Toutes');
  const [viewId, setViewId] = useState<string | null>(openFactureId ?? null);
  const [editId, setEditId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [factureLignes, setFactureLignes] = useState<Record<string, any[]>>({});
  const [loadingLignes, setLoadingLignes] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  // Détecter la taille de l'écran
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('factures_comptable')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Erreur chargement factures:', error);
        setFactures([]);
        return;
      }

      setFactures(data || []);
      
      // Charger les lignes pour la recherche par produit
      if (searchQ && searchQ.length > 1 && data && data.length > 0) {
        setLoadingLignes(true);
        const factureIds = data.map(f => f.id);
        const { data: lignes } = await supabase
          .from('facture_lignes_comptable')
          .select('*')
          .in('facture_id', factureIds);
        
        if (lignes) {
          const lignesMap: Record<string, any[]> = {};
          lignes.forEach(l => {
            if (!lignesMap[l.facture_id]) lignesMap[l.facture_id] = [];
            lignesMap[l.facture_id].push(l);
          });
          setFactureLignes(lignesMap);
        }
        setLoadingLignes(false);
      } else {
        setFactureLignes({});
      }
    } catch (err) {
      console.error('Exception chargement:', err);
      setFactures([]);
    } finally {
      setLoading(false);
    }
  }, [userId, searchQ]);

  useEffect(() => { 
    load(); 
  }, [load]);

  useEffect(() => { if (openFactureId) setViewId(openFactureId); }, [openFactureId]);

  const handleDelete = async (id: string, numero: string) => {
    if (!confirm(`Supprimer la facture ${numero} ? Cette action est irréversible.`)) return;

    setDeleting(id);
    setDeleteError(null);
    
    try {
      const { error: linesError } = await supabase
        .from('facture_lignes_comptable')
        .delete()
        .eq('facture_id', id);

      if (linesError) {
        console.error('❌ Erreur suppression lignes:', linesError);
        setDeleteError(`Erreur suppression lignes: ${linesError.message}`);
        setDeleting(null);
        return;
      }

      const { error: factureError } = await supabase
        .from('factures_comptable')
        .delete()
        .eq('id', id);

      if (factureError) {
        console.error('❌ Erreur suppression facture:', factureError);
        setDeleteError(`Erreur suppression facture: ${factureError.message}`);
        setDeleting(null);
        return;
      }

      setFactures(prev => prev.filter(f => f.id !== id));
      console.log('✅ Facture supprimée');

    } catch (err: any) {
      console.error('❌ Erreur suppression:', err);
      setDeleteError(err.message || 'Une erreur est survenue lors de la suppression');
    } finally {
      setDeleting(null);
    }
  };

  // Fonction de recherche qui combine client ET produit
  const filtered = useMemo(() => {
    let result = factures;

    // Filtrer par statut
    if (statutFilter !== 'Toutes') {
      result = result.filter(f => f.statut === statutFilter);
    }

    // Recherche par texte (client OU produit)
    if (searchQ && searchQ.length > 0) {
      const q = searchQ.toLowerCase().trim();
      
      result = result.filter(f => {
        // Vérifier si la recherche correspond au client
        const matchClient = 
          f.numero.toLowerCase().includes(q) || 
          f.client_nom.toLowerCase().includes(q) ||
          (f.client_phone && f.client_phone.toLowerCase().includes(q));
        
        // Vérifier si la recherche correspond à un produit dans la facture
        const lignes = factureLignes[f.id] || [];
        const matchProduit = lignes.some(l => 
          (l.designation && l.designation.toLowerCase().includes(q)) ||
          (l.reference && l.reference.toLowerCase().includes(q)) ||
          (l.couleur && l.couleur.toLowerCase().includes(q)) ||
          (l.format && l.format.toLowerCase().includes(q))
        );
        
        // Retourne vrai si la recherche correspond au client OU au produit
        return matchClient || matchProduit;
      });
    }

    return result;
  }, [factures, searchQ, statutFilter, factureLignes]);

  // Fonction pour trouver les produits correspondants dans une facture
  const getMatchingProducts = (factureId: string): any[] => {
    if (!searchQ || searchQ.length === 0) return [];
    const q = searchQ.toLowerCase().trim();
    const lignes = factureLignes[factureId] || [];
    return lignes.filter(l => 
      (l.designation && l.designation.toLowerCase().includes(q)) ||
      (l.reference && l.reference.toLowerCase().includes(q)) ||
      (l.couleur && l.couleur.toLowerCase().includes(q)) ||
      (l.format && l.format.toLowerCase().includes(q))
    );
  };

  // Vérifier si une facture correspond à la recherche par produit
  const hasProductMatch = (factureId: string): boolean => {
    if (!searchQ || searchQ.length === 0) return false;
    return getMatchingProducts(factureId).length > 0;
  };

  const totaux = {
    totalEmis: factures.filter(f => f.statut === 'emise').reduce((s, f) => s + f.total_ttc, 0),
    totalPaye: factures.filter(f => f.statut === 'payee').reduce((s, f) => s + f.total_ttc, 0),
    nbEnAttente: factures.filter(f => f.statut === 'emise').length,
  };

  // Vue modification
  if (editId) {
    return (
      <ModifierFacture
        factureId={editId}
        userId={userId}
        onBack={() => { setEditId(null); load(); }}
        onFactureModifiee={() => { setEditId(null); load(); }}
      />
    );
  }

  // Vue détail
  if (viewId) return (
    <FactureView
      factureId={viewId}
      profile={profile}
      onBack={() => { setViewId(null); load(); }}
      onEdit={() => { setViewId(null); setEditId(viewId); }}
    />
  );

  return (
    <div className="space-y-4 md:space-y-6 max-w-full px-2 sm:px-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 md:gap-4">
        <div>
          <h2 className="text-white text-xl sm:text-2xl font-black tracking-tight">Factures</h2>
          <p className="text-white/40 text-xs sm:text-sm mt-0.5">
            {factures.length} facture{factures.length > 1 ? 's' : ''} au total
          </p>
        </div>
        <button
          onClick={onNouvelleFacture}
          className="inline-flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-white font-bold px-4 sm:px-5 py-2 sm:py-2.5 rounded-xl transition hover:shadow-[0_0_15px_rgba(16,185,129,0.4)] text-sm sm:text-base w-full sm:w-auto"
        >
          <Plus className="w-4 h-4" /> Nouvelle facture
        </button>
      </div>

      {deleteError && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-3 md:p-4">
          <p className="text-red-400 text-sm">{deleteError}</p>
          <button 
            onClick={() => setDeleteError(null)} 
            className="text-red-400/60 hover:text-red-400 text-xs mt-1"
          >
            Fermer
          </button>
        </div>
      )}

      {/* Mini stats */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <div className="bg-[#0d1627] border border-white/5 rounded-lg sm:rounded-xl p-3 sm:p-4">
          <p className="text-white/40 text-[10px] sm:text-xs mb-0.5 sm:mb-1">En attente ({totaux.nbEnAttente})</p>
          <p className="text-blue-400 font-black text-sm sm:text-lg">{fmt(totaux.totalEmis)} F</p>
        </div>
        <div className="bg-[#0d1627] border border-white/5 rounded-lg sm:rounded-xl p-3 sm:p-4">
          <p className="text-white/40 text-[10px] sm:text-xs mb-0.5 sm:mb-1">Encaissé</p>
          <p className="text-emerald-400 font-black text-sm sm:text-lg">{fmt(totaux.totalPaye)} F</p>
        </div>
        <div className="bg-[#0d1627] border border-white/5 rounded-lg sm:rounded-xl p-3 sm:p-4">
          <p className="text-white/40 text-[10px] sm:text-xs mb-0.5 sm:mb-1">Total</p>
          <p className="text-white font-black text-sm sm:text-lg">{factures.length}</p>
        </div>
      </div>

      {/* Barre de recherche et filtres */}
      <div className="flex flex-col gap-3">
        {/* Barre de recherche - recherche client ET produit */}
        <div className="relative">
          <div className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30">
            <Search className="w-4 h-4" />
          </div>
          <input
            value={searchQ}
            onChange={e => setSearchQ(e.target.value)}
            placeholder="Rechercher par client, téléphone, numéro, produit, référence, couleur, format..."
            className="w-full bg-[#0d1627] text-white rounded-xl pl-9 pr-9 py-2 sm:py-2.5 border border-white/10 focus:outline-none focus:border-emerald-500 transition placeholder-white/20 text-sm"
          />
          {searchQ && (
            <button
              onClick={() => setSearchQ('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-white transition"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Filtres statut */}
        <div className="overflow-x-auto -mx-2 px-2 pb-1 sm:pb-0 scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent">
          <div className="flex gap-1.5 sm:gap-2 min-w-max">
            {STATUTS.map(s => (
              <button
                key={s}
                onClick={() => setStatutFilter(s)}
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[10px] sm:text-xs font-medium transition whitespace-nowrap ${
                  statutFilter === s
                    ? 'bg-emerald-500 text-white'
                    : 'bg-[#0d1627] text-white/40 hover:text-white border border-white/10'
                }`}
              >
                {s === 'Toutes' ? 'Toutes' : STATUT_CONFIG[s as keyof typeof STATUT_CONFIG]?.label ?? s}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Compteur de résultats avec détails */}
      {searchQ && (
        <div className="flex flex-wrap items-center gap-2 text-white/40 text-xs sm:text-sm">
          <span>
            {filtered.length} résultat{filtered.length > 1 ? 's' : ''} trouvé{filtered.length > 1 ? 's' : ''}
          </span>
          <span className="text-white/20">•</span>
          <span className="text-emerald-400/60">
            "{searchQ}"
          </span>
          {loadingLignes && (
            <span className="text-white/30 animate-pulse ml-2">
              <span className="inline-block w-3 h-3 border-2 border-emerald-400/30 border-t-emerald-400 rounded-full animate-spin mr-1" />
              recherche...
            </span>
          )}
        </div>
      )}

      {/* Liste des factures */}
      {loading ? (
        <div className="text-center py-16 text-white/30 animate-pulse">Chargement...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 sm:py-20 bg-[#0d1627] border border-white/5 rounded-2xl px-4">
          <FileText className="w-10 h-10 sm:w-12 sm:h-12 text-white/10 mx-auto mb-3" />
          <p className="text-white/30 text-sm sm:text-base">
            {searchQ 
              ? `Aucune facture trouvée pour "${searchQ}"` 
              : 'Aucune facture'}
          </p>
          {searchQ ? (
            <button 
              onClick={() => setSearchQ('')} 
              className="mt-4 text-emerald-400 hover:text-emerald-300 text-sm flex items-center justify-center gap-1"
            >
              <X className="w-3.5 h-3.5" /> Effacer la recherche
            </button>
          ) : (
            <button onClick={onNouvelleFacture} className="mt-4 text-emerald-400 hover:text-emerald-300 text-sm">
              Créer une première facture →
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map(f => {
            const cfg = STATUT_CONFIG[f.statut];
            const Icon = cfg.icon;
            const montantAvance = (f as any).montant_avance || 0;
            const reste = montantAvance > 0 ? f.total_ttc - montantAvance : 0;
            const aReste = reste > 0 && f.statut !== 'payee' && f.statut !== 'annulee';
            const isDeleting = deleting === f.id;
            
            // Vérifier si la recherche correspond à un produit
            const produitsMatch = getMatchingProducts(f.id);
            const matchProduit = produitsMatch.length > 0;
            const matchClient = searchQ ? (
              f.numero.toLowerCase().includes(searchQ.toLowerCase()) || 
              f.client_nom.toLowerCase().includes(searchQ.toLowerCase()) ||
              (f.client_phone && f.client_phone.toLowerCase().includes(searchQ.toLowerCase()))
            ) : false;
            
            return (
              <div
                key={f.id}
                className="bg-[#0d1627] border border-white/5 hover:border-white/10 transition rounded-lg sm:rounded-xl"
              >
                <div
                  onClick={() => setViewId(f.id)}
                  className="px-3 sm:px-5 py-3 sm:py-4 flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4 cursor-pointer"
                >
                  {/* Info principale */}
                  <div className="flex-1 min-w-0 w-full">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5 mb-0.5 sm:mb-1">
                      <span className="text-emerald-400 font-bold text-xs sm:text-sm">{f.numero}</span>
                      <span className={`inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-full border text-[9px] sm:text-xs font-medium ${cfg.color}`}>
                        <Icon className="w-2.5 h-2.5 sm:w-3 sm:h-3" /> {cfg.label}
                      </span>
                      {montantAvance > 0 && (
                        <span className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-full border border-amber-500/30 text-amber-400 bg-amber-500/10 text-[9px] sm:text-xs font-medium">
                          Avance
                        </span>
                      )}
                      {aReste && (
                        <span className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-full border border-red-500/30 text-red-400 bg-red-500/10 text-[9px] sm:text-xs font-medium">
                          Reste
                        </span>
                      )}
                      {searchQ && matchProduit && (
                        <span className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-full border border-emerald-500/30 text-emerald-400 bg-emerald-500/10 text-[9px] sm:text-xs font-medium">
                          <Package className="w-2.5 h-2.5" />
                          {produitsMatch.length} produit{produitsMatch.length > 1 ? 's' : ''}
                        </span>
                      )}
                      {searchQ && matchClient && !matchProduit && (
                        <span className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-full border border-blue-500/30 text-blue-400 bg-blue-500/10 text-[9px] sm:text-xs font-medium">
                          <Users className="w-2.5 h-2.5" />
                          Client
                        </span>
                      )}
                    </div>
                    <div className="text-white font-semibold text-sm sm:text-base truncate">{f.client_nom}</div>
                    {f.client_phone && !isMobile && <div className="text-white/30 text-xs">{f.client_phone}</div>}
                    
                    {/* Produits trouvés sur mobile */}
                    {isMobile && searchQ && matchProduit && (
                      <div className="mt-1 text-xs text-emerald-400/70 truncate">
                        {produitsMatch.slice(0, 2).map(p => p.designation).join(', ')}
                        {produitsMatch.length > 2 && ` +${produitsMatch.length - 2}`}
                      </div>
                    )}
                  </div>

                  {/* Date */}
                  <div className="hidden sm:block text-white/40 text-xs text-right shrink-0">
                    {fmtDate(f.date_facture)}
                  </div>

                  {/* Montant */}
                  <div className="text-right shrink-0 ml-0 sm:ml-2 w-full sm:w-auto flex sm:block justify-between items-center">
                    <span className="text-white/40 text-xs sm:hidden">Total:</span>
                    <div className="text-white font-black text-sm sm:text-base">
                      {fmt(f.total_ttc)} F
                    </div>
                    {montantAvance > 0 && !isMobile && (
                      <div className="text-[10px] sm:text-xs">
                        <span className="text-amber-400">Av: {fmt(montantAvance)} F</span>
                        {aReste && (
                          <span className="text-red-400 ml-1 sm:ml-2 font-bold">Reste: {fmt(reste)} F</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Produits correspondants - visible sur desktop */}
                {!isMobile && searchQ && matchProduit && (
                  <div className="px-3 sm:px-5 pb-3 sm:pb-4 pt-0 border-t border-white/[0.03]">
                    <div className="flex flex-wrap gap-1">
                      {produitsMatch.slice(0, 4).map((p, idx) => (
                        <span 
                          key={idx}
                          className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-500/10 border border-emerald-500/20 rounded-full text-emerald-400/80 text-[10px]"
                        >
                          <Package className="w-2.5 h-2.5" />
                          {p.designation}
                          {p.reference && ` (${p.reference})`}
                        </span>
                      ))}
                      {produitsMatch.length > 4 && (
                        <span className="text-white/30 text-[10px] px-2 py-0.5">
                          +{produitsMatch.length - 4} autres
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Actions */}
                <div 
                  className="px-3 sm:px-5 pb-3 sm:pb-4 pt-0 flex justify-end gap-1.5 sm:gap-2 border-t border-white/[0.03]"
                  onClick={e => e.stopPropagation()}
                >
                  <button
                    onClick={() => setViewId(f.id)}
                    className="text-white/30 hover:text-white transition p-1.5 rounded-lg hover:bg-white/5"
                    title="Voir la facture"
                  >
                    <Eye className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>
                  <button
                    onClick={() => setEditId(f.id)}
                    className="text-white/30 hover:text-blue-400 transition p-1.5 rounded-lg hover:bg-blue-500/5"
                    title="Modifier la facture"
                  >
                    <Edit className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(f.id, f.numero)}
                    disabled={isDeleting}
                    className="text-white/30 hover:text-red-400 transition p-1.5 rounded-lg hover:bg-red-500/5 disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Supprimer"
                  >
                    {isDeleting ? (
                      <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 border-2 border-red-400 border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
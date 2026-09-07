// src/components/ModifierFacture.tsx
import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import {
  Plus, Trash2, Save, ArrowLeft, UserCheck, Search, X, ChevronDown
} from 'lucide-react';
import type { Client, Facture, LigneFacture, Profile } from '../types';

interface ModifierFactureProps {
  factureId: string;
  userId: string;
  onBack: () => void;
  onFactureModifiee: () => void;
}

interface Produit {
  id: string;
  nom: string;
  reference: string;
  couleur: string;
  format: string;
  prix_unitaire: number;
  stock_m2: number;
}

interface Ligne {
  id: string;
  designation: string;
  reference: string;
  couleur: string;
  format: string;
  quantite_m2: number;
  prix_unitaire: number;
  remise_pct: number;
  total_ligne: number;
  produit_id?: string;
  facture_id?: string;
}

const uid = () => Math.random().toString(36).slice(2);
const fmt = (v: number) => new Intl.NumberFormat('fr-FR').format(Math.round(v));
const noSpinnerClass = "[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none";

function makeLigne(): Ligne {
  return {
    id: uid(),
    designation: '',
    reference: '',
    couleur: '',
    format: '',
    quantite_m2: 1,
    prix_unitaire: 0,
    remise_pct: 0,
    total_ligne: 0,
    produit_id: undefined,
  };
}

function computeLigne(l: Ligne): Ligne {
  const brut = (l.quantite_m2 || 0) * (l.prix_unitaire || 0);
  const remise = brut * ((l.remise_pct || 0) / 100);
  return { ...l, total_ligne: Math.max(0, brut - remise) };
}

export default function ModifierFacture({ factureId, userId, onBack, onFactureModifiee }: ModifierFactureProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Données de la facture
  const [facture, setFacture] = useState<Facture | null>(null);
  const [lignes, setLignes] = useState<Ligne[]>([]);
  
  // Clients
  const [clients, setClients] = useState<Client[]>([]);
  const [clientSearch, setClientSearch] = useState('');
  const [showClientDrop, setShowClientDrop] = useState(false);
  
  // Produits
  const [produits, setProduits] = useState<Produit[]>([]);
  
  // Champs de la facture
  const [clientNom, setClientNom] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientAdresse, setClientAdresse] = useState('');
  const [remiseMontant, setRemiseMontant] = useState(0);
  const [tvaPct, setTvaPct] = useState(0);
  const [notes, setNotes] = useState('');
  const [montantAvance, setMontantAvance] = useState(0);
  const [statut, setStatut] = useState<Facture['statut']>('brouillon');

  // Chargement des données
  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      try {
        // Charger la facture
        const { data: f, error: fError } = await supabase
          .from('factures_comptable')
          .select('*')
          .eq('id', factureId)
          .single();

        if (fError) throw fError;
        setFacture(f);
        setClientNom(f.client_nom || '');
        setClientPhone(f.client_phone || '');
        setClientEmail(f.client_email || '');
        setClientAdresse(f.client_adresse || '');
        setRemiseMontant(f.remise_montant || 0);
        setTvaPct(f.tva_pct || 0);
        setNotes(f.notes || '');
        setMontantAvance(f.montant_avance || 0);
        setStatut(f.statut);

        // Charger les lignes
        const { data: l, error: lError } = await supabase
          .from('facture_lignes_comptable')
          .select('*')
          .eq('facture_id', factureId)
          .order('ordre');

        if (lError) throw lError;
        setLignes(l.map((line: any) => ({
          id: line.id || uid(),
          designation: line.designation || '',
          reference: line.reference || '',
          couleur: line.couleur || '',
          format: line.format || '',
          quantite_m2: line.quantite_m2 || 0,
          prix_unitaire: line.prix_unitaire || 0,
          remise_pct: line.remise_pct || 0,
          total_ligne: line.total_ligne || 0,
          produit_id: undefined,
          facture_id: line.facture_id,
        })));

        // Charger clients et produits
        const [clientsRes, produitsRes] = await Promise.all([
          supabase.from('clients_comptable').select('*').eq('user_id', userId).order('nom'),
          supabase.from('produits_comptable').select('*').eq('user_id', userId).eq('actif', true).order('nom'),
        ]);

        if (clientsRes.data) setClients(clientsRes.data);
        if (produitsRes.data) setProduits(produitsRes.data);

      } catch (err: any) {
        console.error('Erreur chargement:', err);
        setError(err.message || 'Erreur lors du chargement de la facture');
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [factureId, userId]);

  const updateLigne = (id: string, patch: Partial<Ligne>) => {
    setLignes(prev => prev.map(l => l.id === id ? computeLigne({ ...l, ...patch }) : l));
  };

  const addLigne = () => setLignes(prev => [...prev, makeLigne()]);
  const removeLigne = (id: string) => setLignes(prev => prev.filter(l => l.id !== id));

  const sousTotal = lignes.reduce((s, l) => s + (l.total_ligne || 0), 0);
  const apresRemise = Math.max(0, sousTotal - (remiseMontant || 0));
  const tvaMontant = apresRemise * ((tvaPct || 0) / 100);
  const totalTTC = apresRemise + tvaMontant;
  const reste = totalTTC - (montantAvance || 0);
  const aReste = reste > 0;

  const handleSelectClient = (c: Client) => {
    setClientNom(c.nom || '');
    setClientPhone(c.phone || '');
    setClientEmail(c.email || '');
    setClientAdresse(c.adresse || '');
    setShowClientDrop(false);
    setClientSearch('');
  };

  const filteredClients = clients.filter(c => {
    const q = clientSearch.toLowerCase();
    return !q || (c.nom || '').toLowerCase().includes(q) || (c.phone || '').toLowerCase().includes(q);
  });

  const handleSave = async () => {
    if (!clientNom || !clientNom.trim()) {
      setError('Veuillez saisir le nom du client.');
      return;
    }

    if (lignes.every(l => !l.designation || !l.designation.trim())) {
      setError('Veuillez ajouter au moins un produit.');
      return;
    }

    setError(null);
    setSaving(true);

    try {
      console.log('🔄 DÉBUT DE LA MODIFICATION DE LA FACTURE', factureId);

      // ÉTAPE 1: Récupérer les informations de la facture
      console.log('📥 Récupération des infos de la facture...');
      const { data: currentFacture, error: getError } = await supabase
        .from('factures_comptable')
        .select('*')
        .eq('id', factureId)
        .single();

      if (getError) {
        console.error('❌ Erreur récupération facture:', getError);
        throw getError;
      }
      console.log('✅ Facture récupérée:', currentFacture.numero);

      // ÉTAPE 2: SUPPRIMER TOUTES les lignes existantes de la facture
      console.log(`🗑️ SUPPRESSION des anciennes lignes pour la facture ${factureId}...`);
      
      // Compter les lignes avant suppression
      const { count: countBefore, error: countError } = await supabase
        .from('facture_lignes_comptable')
        .select('id', { count: 'exact', head: true })
        .eq('facture_id', factureId);
      
      console.log(`📊 Nombre de lignes avant suppression: ${countBefore || 0}`);

      // Supprimer toutes les lignes
      const { error: deleteError } = await supabase
        .from('facture_lignes_comptable')
        .delete()
        .eq('facture_id', factureId);

      if (deleteError) {
        console.error('❌ Erreur suppression lignes:', deleteError);
        throw deleteError;
      }
      console.log(`✅ ${countBefore || 0} ancienne(s) ligne(s) supprimée(s)`);

      // Vérifier que les lignes sont bien supprimées
      const { count: countAfter, error: verifyDeleteError } = await supabase
        .from('facture_lignes_comptable')
        .select('id', { count: 'exact', head: true })
        .eq('facture_id', factureId);
      
      const afterCount = countAfter || 0;
      console.log(`📊 Nombre de lignes après suppression: ${afterCount}`);

      if (afterCount > 0) {
        console.warn('⚠️ Des lignes persistent après suppression, tentative de suppression forcée...');
        // Suppression forcée
        const { error: forceDeleteError } = await supabase
          .from('facture_lignes_comptable')
          .delete()
          .eq('facture_id', factureId);
        
        if (forceDeleteError) {
          console.error('❌ Erreur suppression forcée:', forceDeleteError);
        }
        
        // Vérifier à nouveau
        const { count: finalCount, error: finalCheckError } = await supabase
          .from('facture_lignes_comptable')
          .select('id', { count: 'exact', head: true })
          .eq('facture_id', factureId);
        
        console.log(`📊 Nombre de lignes après suppression forcée: ${finalCount || 0}`);
      }

      // ÉTAPE 3: METTRE À JOUR la facture
      console.log(`📝 Mise à jour de la facture ${factureId}...`);
      const factureData = {
        client_nom: clientNom.trim(),
        client_phone: clientPhone?.trim() || null,
        client_email: clientEmail?.trim() || null,
        client_adresse: clientAdresse?.trim() || null,
        sous_total: sousTotal,
        remise_montant: remiseMontant || 0,
        tva_pct: tvaPct || 0,
        tva_montant: tvaMontant,
        total_ttc: totalTTC,
        montant_avance: montantAvance || 0,
        notes: notes?.trim() || null,
        updated_at: new Date().toISOString(),
        // Conserver le numéro et la date d'origine
        numero: currentFacture.numero,
        date_facture: currentFacture.date_facture,
        statut: statut,
      };

      const { error: updateError } = await supabase
        .from('factures_comptable')
        .update(factureData)
        .eq('id', factureId);

      if (updateError) {
        console.error('❌ Erreur mise à jour facture:', updateError);
        throw updateError;
      }
      console.log('✅ Facture mise à jour');

      // ÉTAPE 4: INSÉRER les NOUVELLES lignes
      const lignesValides = lignes.filter(l => l.designation && l.designation.trim());
      if (lignesValides.length > 0) {
        console.log(`📥 Insertion de ${lignesValides.length} nouvelle(s) ligne(s)...`);
        
        const lignesInsert = lignesValides.map((l, i) => ({
          facture_id: factureId,
          ordre: i + 1,
          designation: l.designation.trim(),
          reference: l.reference?.trim() || null,
          couleur: l.couleur?.trim() || null,
          format: l.format?.trim() || null,
          quantite_m2: l.quantite_m2 || 0,
          prix_unitaire: l.prix_unitaire || 0,
          remise_pct: l.remise_pct || 0,
          total_ligne: l.total_ligne || 0,
        }));

        const { error: insertError } = await supabase
          .from('facture_lignes_comptable')
          .insert(lignesInsert);

        if (insertError) {
          console.error('❌ Erreur insertion lignes:', insertError);
          throw insertError;
        }
        console.log(`✅ ${lignesInsert.length} nouvelle(s) ligne(s) insérée(s)`);
      } else {
        console.log('⚠️ Aucune ligne valide à insérer');
      }

      // ÉTAPE 5: VÉRIFIER le résultat final
      const { data: finalLignes, error: finalVerifyError } = await supabase
        .from('facture_lignes_comptable')
        .select('id', { count: 'exact' })
        .eq('facture_id', factureId);
      
      if (finalVerifyError) {
        console.warn('⚠️ Erreur vérification finale:', finalVerifyError);
      } else {
        console.log(`📊 Nombre final de lignes: ${finalLignes?.length || 0}`);
      }

      console.log(`✅ Facture ${factureId} modifiée avec succès`);
      
      // Appeler le callback de succès
      onFactureModifiee();
    } catch (err: any) {
      console.error('❌ Erreur sauvegarde:', err);
      setError(err.message || 'Erreur lors de la modification de la facture');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="text-center py-20 text-white/30 animate-pulse">Chargement de la facture…</div>;
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <button onClick={onBack} className="flex items-center gap-2 text-white/40 hover:text-white transition text-sm mb-2">
            <ArrowLeft className="w-4 h-4" /> Retour aux factures
          </button>
          <h2 className="text-white text-2xl font-black tracking-tight">
            Modifier la facture {facture?.numero}
          </h2>
          <p className="text-white/40 text-sm mt-0.5">Modifiez les informations ci-dessous</p>
        </div>
        <div className={`px-3 py-1.5 rounded-full text-xs font-bold border ${
          statut === 'payee' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
          statut === 'emise' ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' :
          statut === 'annulee' ? 'bg-red-500/10 text-red-400 border-red-500/20' :
          'bg-white/5 text-white/40 border-white/10'
        }`}>
          {statut === 'brouillon' ? 'Brouillon' :
           statut === 'emise' ? 'Émise' :
           statut === 'payee' ? 'Payée' : 'Annulée'}
        </div>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4">
          <p className="text-red-400 text-sm whitespace-pre-wrap">{error}</p>
        </div>
      )}

      {/* Section client */}
      <div className="bg-[#0d1627] border border-white/5 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-white font-bold text-sm uppercase tracking-wider">Client</h3>
          <div className="relative">
            <button
              onClick={() => setShowClientDrop(v => !v)}
              className="inline-flex items-center gap-2 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/10 text-xs font-bold px-3 py-1.5 rounded-lg transition"
            >
              <UserCheck className="w-3.5 h-3.5" />
              Choisir un client
              <ChevronDown className="w-3 h-3" />
            </button>
            {showClientDrop && (
              <div className="absolute right-0 top-9 z-40 w-72 bg-[#0a0f1e] border border-white/10 rounded-xl shadow-2xl overflow-hidden">
                <div className="p-2 border-b border-white/5">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/30" />
                    <input
                      autoFocus
                      value={clientSearch}
                      onChange={e => setClientSearch(e.target.value)}
                      placeholder="Rechercher..."
                      className="w-full bg-[#060d1a] text-white text-sm rounded-lg pl-8 pr-3 py-2 border border-white/10 focus:outline-none focus:border-emerald-500 placeholder-white/20"
                    />
                  </div>
                </div>
                <div className="max-h-56 overflow-y-auto">
                  {filteredClients.length === 0 ? (
                    <div className="py-6 text-center text-white/30 text-sm">Aucun client trouvé</div>
                  ) : (
                    filteredClients.map(c => (
                      <button
                        key={c.id}
                        onClick={() => handleSelectClient(c)}
                        className="w-full text-left px-4 py-3 hover:bg-white/5 transition border-b border-white/[0.03] last:border-0"
                      >
                        <div className="text-white text-sm font-semibold">{c.nom || 'Sans nom'}</div>
                        {c.phone && <div className="text-white/40 text-xs mt-0.5">{c.phone}</div>}
                      </button>
                    ))
                  )}
                </div>
                <div className="p-2 border-t border-white/5">
                  <button
                    onClick={() => setShowClientDrop(false)}
                    className="w-full text-white/30 hover:text-white text-xs py-1.5 flex items-center justify-center gap-1"
                  >
                    <X className="w-3 h-3" /> Fermer
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="text-white/40 text-xs font-bold uppercase tracking-wider mb-1.5 block">Nom du client *</label>
            <input
              value={clientNom || ''}
              onChange={e => setClientNom(e.target.value)}
              placeholder="M. Abdou Diallo"
              className="w-full bg-[#060d1a] text-white rounded-xl px-4 py-3 border border-white/10 focus:outline-none focus:border-emerald-500 transition placeholder-white/20 text-sm"
            />
          </div>
          <div>
            <label className="text-white/40 text-xs font-bold uppercase tracking-wider mb-1.5 block">Téléphone</label>
            <input
              value={clientPhone || ''}
              onChange={e => setClientPhone(e.target.value)}
              placeholder="+221 77 000 00 00"
              className="w-full bg-[#060d1a] text-white rounded-xl px-4 py-3 border border-white/10 focus:outline-none focus:border-emerald-500 transition placeholder-white/20 text-sm"
            />
          </div>
          <div>
            <label className="text-white/40 text-xs font-bold uppercase tracking-wider mb-1.5 block">Email</label>
            <input
              value={clientEmail || ''}
              onChange={e => setClientEmail(e.target.value)}
              placeholder="client@example.com"
              className="w-full bg-[#060d1a] text-white rounded-xl px-4 py-3 border border-white/10 focus:outline-none focus:border-emerald-500 transition placeholder-white/20 text-sm"
            />
          </div>
          <div>
            <label className="text-white/40 text-xs font-bold uppercase tracking-wider mb-1.5 block">Adresse</label>
            <input
              value={clientAdresse || ''}
              onChange={e => setClientAdresse(e.target.value)}
              placeholder="Cité Keur Gorgui, Dakar"
              className="w-full bg-[#060d1a] text-white rounded-xl px-4 py-3 border border-white/10 focus:outline-none focus:border-emerald-500 transition placeholder-white/20 text-sm"
            />
          </div>
        </div>
      </div>

      {/* Tableau des lignes */}
      <div className="bg-[#0d1627] border border-white/5 rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-white/5">
          <h3 className="text-white font-bold text-sm uppercase tracking-wider">Lignes de facturation</h3>
          <p className="text-white/30 text-xs mt-1">{lignes.filter(l => l.designation && l.designation.trim()).length} produit(s)</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/5 bg-[#060d1a]">
                <th className="px-3 py-3 text-left text-xs font-bold uppercase tracking-wider text-white/30">Désignation</th>
                <th className="px-3 py-3 text-left text-xs font-bold uppercase tracking-wider text-white/30">Référence</th>
                <th className="px-3 py-3 text-left text-xs font-bold uppercase tracking-wider text-white/30">Couleur</th>
                <th className="px-3 py-3 text-left text-xs font-bold uppercase tracking-wider text-white/30">Format</th>
                <th className="px-3 py-3 text-right text-xs font-bold uppercase tracking-wider text-white/30">Qté (m²)</th>
                <th className="px-3 py-3 text-right text-xs font-bold uppercase tracking-wider text-white/30">Prix/m²</th>
                <th className="px-3 py-3 text-right text-xs font-bold uppercase tracking-wider text-white/30">Remise %</th>
                <th className="px-3 py-3 text-right text-xs font-bold uppercase tracking-wider text-white/30">Total</th>
                <th className="px-3 py-3 w-10"></th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((l, i) => (
                <tr key={l.id} className={`border-b border-white/[0.03] ${i % 2 ? 'bg-white/[0.01]' : ''}`}>
                  <td className="px-3 py-2">
                    <div className="flex gap-1">
                      <select
                        onChange={(e) => {
                          if (e.target.value) {
                            const p = produits.find(x => x.id === e.target.value);
                            if (p) {
                              updateLigne(l.id, {
                                produit_id: p.id,
                                designation: p.nom || '',
                                reference: p.reference || l.reference,
                                couleur: p.couleur || l.couleur,
                                format: p.format || l.format,
                                prix_unitaire: p.prix_unitaire || l.prix_unitaire,
                              });
                            }
                            e.target.value = '';
                          }
                        }}
                        className="flex-1 bg-[#060d1a] text-white text-xs rounded-lg px-1.5 py-1 border border-white/10 focus:outline-none focus:border-emerald-500 transition"
                      >
                        <option value="">← Sélectionner produit</option>
                        {produits.map(p => (
                          <option key={p.id} value={p.id}>{p.nom}</option>
                        ))}
                      </select>
                      <input 
                        value={l.designation || ''} 
                        onChange={e => updateLigne(l.id, { designation: e.target.value, produit_id: undefined })}
                        placeholder="Ex: Carrelage sol"
                        className="flex-1 bg-transparent text-white placeholder-white/20 focus:outline-none focus:bg-[#060d1a] rounded-lg px-2 py-1.5 border border-transparent focus:border-white/20 transition" 
                      />
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <input 
                      value={l.reference || ''} 
                      onChange={e => updateLigne(l.id, { reference: e.target.value })}
                      placeholder="Réf."
                      className="w-full bg-transparent text-white/70 placeholder-white/20 focus:outline-none focus:bg-[#060d1a] rounded-lg px-2 py-1.5 border border-transparent focus:border-white/20 transition text-xs" 
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input 
                      value={l.couleur || ''} 
                      onChange={e => updateLigne(l.id, { couleur: e.target.value })}
                      placeholder="Beige"
                      className="w-full bg-transparent text-white/70 placeholder-white/20 focus:outline-none focus:bg-[#060d1a] rounded-lg px-2 py-1.5 border border-transparent focus:border-white/20 transition text-xs" 
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input 
                      value={l.format || ''} 
                      onChange={e => updateLigne(l.id, { format: e.target.value })}
                      placeholder="60x60"
                      className="w-full bg-transparent text-white/70 placeholder-white/20 focus:outline-none focus:bg-[#060d1a] rounded-lg px-2 py-1.5 border border-transparent focus:border-white/20 transition text-xs" 
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input 
                      type="number"
                      value={l.quantite_m2 || 0}
                      onChange={e => updateLigne(l.id, { quantite_m2: parseFloat(e.target.value) || 0 })}
                      className={`w-full bg-transparent text-white text-right placeholder-white/20 focus:outline-none focus:bg-[#060d1a] rounded-lg px-2 py-1.5 border border-transparent focus:border-white/20 transition ${noSpinnerClass}`}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input 
                      type="number"
                      value={l.prix_unitaire || 0}
                      onChange={e => updateLigne(l.id, { prix_unitaire: parseFloat(e.target.value) || 0 })}
                      className={`w-full bg-transparent text-white text-right placeholder-white/20 focus:outline-none focus:bg-[#060d1a] rounded-lg px-2 py-1.5 border border-transparent focus:border-white/20 transition ${noSpinnerClass}`}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <div className="relative">
                      <input
                        type="number"
                        value={l.remise_pct || 0}
                        onChange={e => updateLigne(l.id, { remise_pct: Math.min(100, Math.max(0, parseFloat(e.target.value) || 0)) })}
                        className={`w-full bg-transparent text-amber-400 text-right placeholder-white/20 focus:outline-none focus:bg-[#060d1a] rounded-lg px-2 py-1.5 border border-transparent focus:border-amber-500/30 transition pr-5 ${noSpinnerClass}`}
                      />
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-white/30 text-xs pointer-events-none">%</span>
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <span className={`font-bold ${(l.remise_pct || 0) > 0 ? 'text-emerald-400' : 'text-white'}`}>
                      {fmt(l.total_ligne || 0)} F
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    {lignes.length > 1 && (
                      <button onClick={() => removeLigne(l.id)}
                        className="text-white/20 hover:text-red-400 transition p-1 rounded">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="p-4 border-t border-white/5">
          <button onClick={addLigne}
            className="inline-flex items-center gap-2 text-emerald-400 hover:text-emerald-300 text-sm font-medium transition">
            <Plus className="w-4 h-4" /> Ajouter une ligne
          </button>
        </div>
      </div>

      {/* Totaux */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#0d1627] border border-white/5 rounded-2xl p-5 space-y-4">
          <label className="text-white/40 text-xs font-bold uppercase tracking-wider mb-2 block">Notes / Conditions</label>
          <textarea 
            value={notes || ''} 
            onChange={e => setNotes(e.target.value)}
            rows={3} 
            placeholder="Conditions de paiement, délais de livraison…"
            className="w-full bg-[#060d1a] text-white rounded-xl px-4 py-3 border border-white/10 focus:outline-none focus:border-emerald-500 transition placeholder-white/20 text-sm resize-none" 
          />
          
          {/* Avance */}
          <div>
            <label className="text-white/40 text-xs font-bold uppercase tracking-wider mb-1.5 block">Montant de l'avance</label>
            <div className="relative">
              <input 
                type="number"
                value={montantAvance || 0}
                onChange={e => setMontantAvance(Math.max(0, parseFloat(e.target.value) || 0))}
                className={`w-full bg-[#060d1a] text-amber-400 rounded-xl px-4 py-3 border border-white/10 focus:outline-none focus:border-amber-500/40 transition pr-12 text-sm ${noSpinnerClass}`}
                placeholder="0"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-white/30 text-sm">F</span>
            </div>
            {montantAvance > 0 && (
              <div className="mt-2">
                {aReste ? (
                  <div className="flex items-center gap-2 text-red-400 font-bold">
                    <span>Reste à payer : {fmt(reste)} F</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-emerald-400 font-bold">
                    <span>✅ Entièrement payé</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
        
        <div className="bg-[#0d1627] border border-white/5 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <label className="text-white/40 text-xs font-bold uppercase tracking-wider">Remise à déduire</label>
            <div className="relative w-32">
              <input 
                type="number"
                value={remiseMontant || 0}
                onChange={e => setRemiseMontant(Math.max(0, parseFloat(e.target.value) || 0))}
                className={`w-full bg-[#060d1a] text-amber-400 text-right rounded-lg px-3 py-2 border border-white/10 focus:outline-none focus:border-amber-500/40 transition pr-7 text-sm ${noSpinnerClass}`}
              />
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/30 text-xs">F</span>
            </div>
          </div>
          <div className="flex items-center justify-between gap-4">
            <label className="text-white/40 text-xs font-bold uppercase tracking-wider">TVA</label>
            <div className="relative w-28">
              <input 
                type="number"
                value={tvaPct || 0}
                onChange={e => setTvaPct(Math.min(100, Math.max(0, parseFloat(e.target.value) || 0)))}
                className={`w-full bg-[#060d1a] text-white text-right rounded-lg px-3 py-2 border border-white/10 focus:outline-none focus:border-emerald-500 transition pr-7 text-sm ${noSpinnerClass}`}
              />
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/30 text-xs">%</span>
            </div>
          </div>
          <div className="border-t border-white/5 pt-4 space-y-2">
            <div className="flex justify-between text-sm text-white/50">
              <span>Sous-total HT</span>
              <span>{fmt(sousTotal)} F</span>
            </div>
            {remiseMontant > 0 && (
              <div className="flex justify-between text-sm text-amber-400">
                <span>Remise à déduire</span>
                <span>- {fmt(remiseMontant)} F</span>
              </div>
            )}
            {tvaPct > 0 && (
              <div className="flex justify-between text-sm text-white/50">
                <span>TVA ({tvaPct}%)</span>
                <span>{fmt(tvaMontant)} F</span>
              </div>
            )}
            <div className="flex justify-between font-black text-lg text-white border-t border-white/10 pt-3 mt-1">
              <span>TOTAL TTC</span>
              <span className="text-emerald-400">{fmt(totalTTC)} F CFA</span>
            </div>
            {montantAvance > 0 && (
              <div className="flex justify-between font-bold text-sm border-t border-white/5 pt-2 mt-1">
                <span className={aReste ? 'text-red-400' : 'text-emerald-400'}>
                  {aReste ? 'Reste à payer' : 'Soldé'}
                </span>
                <span className={aReste ? 'text-red-400' : 'text-emerald-400'}>
                  {aReste ? fmt(reste) : '0'} F
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Boutons */}
      <div className="flex flex-col sm:flex-row gap-3 justify-end pb-8">
        <button
          onClick={onBack}
          className="inline-flex items-center justify-center gap-2 border border-white/10 text-white/60 hover:text-white hover:border-white/20 font-bold px-6 py-3 rounded-xl transition text-sm"
        >
          Annuler
        </button>
        <button
          onClick={handleSave}
          disabled={saving || !clientNom || !clientNom.trim() || lignes.every(l => !l.designation || !l.designation.trim())}
          className="inline-flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-white font-bold px-8 py-3 rounded-xl transition text-sm shadow-[0_0_20px_rgba(16,185,129,0.3)] hover:shadow-[0_0_25px_rgba(16,185,129,0.4)]"
        >
          {saving ? 'Enregistrement…' : <><Save className="w-4 h-4" /> Enregistrer les modifications</>}
        </button>
      </div>
    </div>
  );
}
// src/components/produits/ProduitsPage.tsx
import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../../lib/supabase';
import { 
  Plus, Trash2, Edit, Search, Package, 
  CheckCircle, XCircle, AlertCircle, Save, X 
} from 'lucide-react';
import type { Produit } from '../../types';

interface ProduitsPageProps {
  userId: string;
}

export default function ProduitsPage({ userId }: ProduitsPageProps) {
  const [produits, setProduits] = useState<Produit[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQ, setSearchQ] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Formulaire
  const [form, setForm] = useState({
    nom: '',
    reference: '',
    couleur: '',
    format: '',
    prix_unitaire: 0,
    stock_m2: 0,
    actif: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('produits_comptable')
        .select('*')
        .eq('user_id', userId)
        .order('nom');

      if (error) throw error;
      setProduits(data || []);
    } catch (err) {
      console.error('Erreur chargement produits:', err);
      setError('Erreur lors du chargement des produits');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  const resetForm = () => {
    setForm({
      nom: '',
      reference: '',
      couleur: '',
      format: '',
      prix_unitaire: 0,
      stock_m2: 0,
      actif: true,
    });
    setEditingId(null);
    setShowForm(false);
    setError(null);
  };

  const handleEdit = (produit: Produit) => {
    setForm({
      nom: produit.nom,
      reference: produit.reference || '',
      couleur: produit.couleur || '',
      format: produit.format || '',
      prix_unitaire: produit.prix_unitaire,
      stock_m2: produit.stock_m2 || 0,
      actif: produit.actif,
    });
    setEditingId(produit.id);
    setShowForm(true);
    setError(null);
  };

  const handleSave = async () => {
    if (!form.nom.trim()) {
      setError('Le nom du produit est requis');
      return;
    }

    if (form.prix_unitaire <= 0) {
      setError('Le prix unitaire doit être supérieur à 0');
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const data = {
        user_id: userId,
        nom: form.nom.trim(),
        reference: form.reference.trim() || null,
        couleur: form.couleur.trim() || null,
        format: form.format.trim() || null,
        prix_unitaire: form.prix_unitaire,
        stock_m2: form.stock_m2 || 0,
        actif: form.actif,
        updated_at: new Date().toISOString(),
      };

      if (editingId) {
        // Mise à jour
        const { error } = await supabase
          .from('produits_comptable')
          .update(data)
          .eq('id', editingId);

        if (error) throw error;
      } else {
        // Création
        const { error } = await supabase
          .from('produits_comptable')
          .insert({
            ...data,
            created_at: new Date().toISOString(),
          });

        if (error) throw error;
      }

      await load();
      resetForm();
    } catch (err: any) {
      console.error('Erreur sauvegarde:', err);
      setError(err.message || 'Erreur lors de la sauvegarde');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActif = async (id: string, actif: boolean) => {
    try {
      const { error } = await supabase
        .from('produits_comptable')
        .update({ 
          actif: !actif,
          updated_at: new Date().toISOString()
        })
        .eq('id', id);

      if (error) throw error;
      await load();
    } catch (err) {
      console.error('Erreur mise à jour statut:', err);
      setError('Erreur lors de la mise à jour du statut');
    }
  };

  const handleDelete = async (id: string, nom: string) => {
    if (!confirm(`Supprimer le produit "${nom}" ? Cette action est irréversible.`)) return;

    try {
      const { error } = await supabase
        .from('produits_comptable')
        .delete()
        .eq('id', id);

      if (error) throw error;
      await load();
    } catch (err) {
      console.error('Erreur suppression:', err);
      setError('Erreur lors de la suppression du produit');
    }
  };

  const filtered = produits.filter(p => {
    const q = searchQ.toLowerCase();
    return !q || 
      p.nom.toLowerCase().includes(q) || 
      (p.reference && p.reference.toLowerCase().includes(q)) ||
      (p.couleur && p.couleur.toLowerCase().includes(q));
  });

  const inputCls = "w-full bg-[#060d1a] text-white rounded-xl px-4 py-2.5 border border-white/10 focus:outline-none focus:border-emerald-500 transition placeholder-white/20 text-sm";
  const labelCls = "text-white/40 text-xs font-bold uppercase tracking-wider mb-1 block";

  return (
    <div className="space-y-4 md:space-y-6 max-w-full px-2 sm:px-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 md:gap-4">
        <div>
          <h2 className="text-white text-xl sm:text-2xl font-black tracking-tight">Produits</h2>
          <p className="text-white/40 text-xs sm:text-sm mt-0.5">
            {produits.length} produit{produits.length > 1 ? 's' : ''} au total
          </p>
        </div>
        <button
          onClick={() => { resetForm(); setShowForm(true); }}
          className="inline-flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-white font-bold px-4 sm:px-5 py-2 sm:py-2.5 rounded-xl transition hover:shadow-[0_0_15px_rgba(16,185,129,0.4)] text-sm sm:text-base w-full sm:w-auto"
        >
          <Plus className="w-4 h-4" /> Nouveau produit
        </button>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-3 md:p-4">
          <p className="text-red-400 text-sm">{error}</p>
          <button 
            onClick={() => setError(null)} 
            className="text-red-400/60 hover:text-red-400 text-xs mt-1"
          >
            Fermer
          </button>
        </div>
      )}

      {/* Formulaire d'ajout/modification */}
      {showForm && (
        <div className="bg-[#0d1627] border border-white/5 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-white font-bold text-sm uppercase tracking-wider">
              {editingId ? 'Modifier le produit' : 'Nouveau produit'}
            </h3>
            <button
              onClick={resetForm}
              className="text-white/30 hover:text-white transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className={labelCls}>Nom du produit *</label>
              <input
                value={form.nom}
                onChange={e => setForm({ ...form, nom: e.target.value })}
                placeholder="Carrelage sol"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Référence</label>
              <input
                value={form.reference}
                onChange={e => setForm({ ...form, reference: e.target.value })}
                placeholder="REF-001"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Couleur</label>
              <input
                value={form.couleur}
                onChange={e => setForm({ ...form, couleur: e.target.value })}
                placeholder="Beige"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Format</label>
              <input
                value={form.format}
                onChange={e => setForm({ ...form, format: e.target.value })}
                placeholder="60x60"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Prix unitaire (F) *</label>
              <input
                type="number"
                value={form.prix_unitaire}
                onChange={e => setForm({ ...form, prix_unitaire: parseFloat(e.target.value) || 0 })}
                placeholder="5000"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Stock (m²)</label>
              <input
                type="number"
                value={form.stock_m2}
                onChange={e => setForm({ ...form, stock_m2: parseFloat(e.target.value) || 0 })}
                placeholder="100"
                className={inputCls}
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-1">
              <label className={labelCls}>Statut</label>
              <div className="flex items-center gap-4 pt-2">
                <button
                  onClick={() => setForm({ ...form, actif: true })}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                    form.actif
                      ? 'bg-emerald-500 text-white'
                      : 'bg-[#060d1a] text-white/40 border border-white/10 hover:text-white'
                  }`}
                >
                  <CheckCircle className="w-4 h-4 inline mr-1" /> Actif
                </button>
                <button
                  onClick={() => setForm({ ...form, actif: false })}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                    !form.actif
                      ? 'bg-red-500 text-white'
                      : 'bg-[#060d1a] text-white/40 border border-white/10 hover:text-white'
                  }`}
                >
                  <XCircle className="w-4 h-4 inline mr-1" /> Inactif
                </button>
              </div>
            </div>
          </div>

          <div className="flex gap-3 justify-end pt-2">
            <button
              onClick={resetForm}
              className="px-6 py-2 border border-white/10 text-white/60 hover:text-white rounded-xl text-sm transition"
            >
              Annuler
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-white font-bold px-6 py-2 rounded-xl transition text-sm"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Enregistrement...' : editingId ? 'Modifier' : 'Ajouter'}
            </button>
          </div>
        </div>
      )}

      {/* Barre de recherche */}
      <div className="relative">
        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30">
          <Search className="w-4 h-4" />
        </div>
        <input
          value={searchQ}
          onChange={e => setSearchQ(e.target.value)}
          placeholder="Rechercher par nom, référence, couleur..."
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

      {/* Liste des produits */}
      {loading ? (
        <div className="text-center py-16 text-white/30 animate-pulse">Chargement...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 sm:py-20 bg-[#0d1627] border border-white/5 rounded-2xl px-4">
          <Package className="w-10 h-10 sm:w-12 sm:h-12 text-white/10 mx-auto mb-3" />
          <p className="text-white/30 text-sm sm:text-base">
            {searchQ ? 'Aucun produit trouvé' : 'Aucun produit'}
          </p>
          {!searchQ && (
            <button 
              onClick={() => { resetForm(); setShowForm(true); }}
              className="mt-4 text-emerald-400 hover:text-emerald-300 text-sm"
            >
              Ajouter un premier produit →
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {filtered.map(p => (
            <div
              key={p.id}
              className={`bg-[#0d1627] border rounded-xl p-4 transition ${
                p.actif 
                  ? 'border-white/5 hover:border-white/10' 
                  : 'border-red-500/20 opacity-60'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <Package className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                    <span className="text-white font-semibold text-sm truncate">{p.nom}</span>
                  </div>
                  {p.reference && (
                    <div className="text-white/30 text-xs mt-0.5">Réf: {p.reference}</div>
                  )}
                  <div className="flex flex-wrap gap-1 mt-1">
                    {p.couleur && (
                      <span className="inline-block px-2 py-0.5 bg-white/5 rounded-full text-white/40 text-[10px]">
                        {p.couleur}
                      </span>
                    )}
                    {p.format && (
                      <span className="inline-block px-2 py-0.5 bg-white/5 rounded-full text-white/40 text-[10px]">
                        {p.format}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 ml-2">
                  <button
                    onClick={() => handleToggleActif(p.id, p.actif)}
                    className={`p-1 rounded-lg transition ${
                      p.actif 
                        ? 'text-emerald-400 hover:bg-emerald-500/10' 
                        : 'text-red-400 hover:bg-red-500/10'
                    }`}
                    title={p.actif ? 'Désactiver' : 'Activer'}
                  >
                    {p.actif ? (
                      <CheckCircle className="w-4 h-4" />
                    ) : (
                      <XCircle className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    onClick={() => handleEdit(p)}
                    className="text-white/30 hover:text-blue-400 transition p-1 rounded-lg hover:bg-blue-500/5"
                    title="Modifier"
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(p.id, p.nom)}
                    className="text-white/30 hover:text-red-400 transition p-1 rounded-lg hover:bg-red-500/5"
                    title="Supprimer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-white/5 flex justify-between text-xs">
                <div>
                  <span className="text-white/30">Prix: </span>
                  <span className="text-emerald-400 font-bold">
                    {new Intl.NumberFormat('fr-FR').format(p.prix_unitaire)} F
                  </span>
                </div>
                <div>
                  <span className="text-white/30">Stock: </span>
                  <span className={`font-bold ${p.stock_m2 > 0 ? 'text-white' : 'text-red-400'}`}>
                    {p.stock_m2} m²
                  </span>
                </div>
                <div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] ${
                    p.actif 
                      ? 'bg-emerald-500/10 text-emerald-400' 
                      : 'bg-red-500/10 text-red-400'
                  }`}>
                    {p.actif ? 'Actif' : 'Inactif'}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
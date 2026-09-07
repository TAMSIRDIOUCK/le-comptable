// src/components/ParametresPage.tsx
import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { Save, Building2, Plus, Trash2, Upload, X, Image as ImageIcon } from 'lucide-react';
import type { Profile } from '../types';

interface ParametresPageProps {
  profile: Profile;
  onProfileUpdated: (p: Profile) => void;
  onLogout: () => void;
}

export default function ParametresPage({ profile, onProfileUpdated, onLogout }: ParametresPageProps) {
  const [form, setForm] = useState({
    company_name: profile.company_name || '',
    tagline:      (profile as any).tagline || '',
    address:      profile.address || '',
    email:        profile.email || '',
    website:      (profile as any).website || '',
    nif:          profile.nif || '',
    rc:           profile.rc || '',
    logo_url:     (profile as any).logo_url || '',
  });

  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(form.logo_url || null);
  const [uploading, setUploading] = useState(false);

  const initPhones = (): string[] => {
    const raw = (profile as any).phones;
    if (!raw) return [profile.phone || ''];
    try { 
      const p = JSON.parse(raw); 
      if (Array.isArray(p) && p.length > 0) return p; 
    } catch {}
    return [raw];
  };
  const [phones, setPhones] = useState<string[]>(initPhones);

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }));

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      setError('Le logo ne doit pas dépasser 2MB');
      return;
    }

    if (!file.type.startsWith('image/')) {
      setError('Veuillez sélectionner une image');
      return;
    }

    setLogoFile(file);
    const reader = new FileReader();
    reader.onload = (event) => {
      setLogoPreview(event.target?.result as string);
    };
    reader.readAsDataURL(file);
    setError(null);
  };

  const removeLogo = () => {
    setLogoFile(null);
    setLogoPreview(null);
    setForm(f => ({ ...f, logo_url: '' }));
  };

  const uploadLogo = async (): Promise<string | null> => {
    if (!logoFile) return form.logo_url || null;

    setUploading(true);
    try {
      const fileExt = logoFile.name.split('.').pop();
      const fileName = `${profile.id}-${Date.now()}.${fileExt}`;
      const filePath = `logos/${fileName}`;

      // Supprimer l'ancien logo s'il existe
      if (form.logo_url) {
        try {
          const oldPath = form.logo_url.split('/').pop();
          if (oldPath) {
            await supabase.storage
              .from('company-logos')
              .remove([`logos/${oldPath}`]);
          }
        } catch (err) {
          console.log('Erreur suppression ancien logo:', err);
        }
      }

      const { error: uploadError } = await supabase.storage
        .from('company-logos')
        .upload(filePath, logoFile, {
          cacheControl: '3600',
          upsert: true,
        });

      if (uploadError) {
        console.error('Erreur upload:', uploadError);
        setError('Erreur lors du téléchargement du logo');
        return null;
      }

      const { data: { publicUrl } } = supabase.storage
        .from('company-logos')
        .getPublicUrl(filePath);

      return publicUrl;
    } catch (err: any) {
      console.error('Erreur upload logo:', err);
      setError(err.message || 'Erreur lors du téléchargement du logo');
      return null;
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    if (!form.company_name || !form.company_name.trim()) {
      setError('Le nom de l\'entreprise est requis');
      return;
    }
    
    setError(null);
    setSaving(true);

    try {
      let logoUrl = form.logo_url;
      if (logoFile) {
        const uploadedUrl = await uploadLogo();
        if (uploadedUrl) {
          logoUrl = uploadedUrl;
        } else if (!logoUrl) {
          setSaving(false);
          return;
        }
      }

      const updates: any = {
        company_name: form.company_name.trim().toUpperCase(),
        tagline: form.tagline?.trim() || null,
        address: form.address?.trim() || null,
        email: form.email?.trim() || null,
        website: form.website?.trim() || null,
        nif: form.nif?.trim() || null,
        rc: form.rc?.trim() || null,
        phones: JSON.stringify(phones.filter(p => p && p.trim())),
        updated_at: new Date().toISOString(),
      };

      if (logoUrl) {
        updates.logo_url = logoUrl;
      }

      const { data, error: updateError } = await supabase
        .from('profiles_comptable')
        .update(updates)
        .eq('id', profile.id)
        .select()
        .single();

      if (updateError) {
        console.error('Erreur mise à jour:', updateError);
        throw updateError;
      }
      
      if (data) {
        onProfileUpdated(data);
        setForm(f => ({ ...f, logo_url: logoUrl || '' }));
        setLogoPreview(logoUrl || null);
        setLogoFile(null);
      }
      
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err: any) {
      console.error('Erreur sauvegarde:', err);
      setError(err.message || 'Erreur lors de la sauvegarde');
    } finally {
      setSaving(false);
    }
  };

  const inputCls = "w-full bg-[#060d1a] text-white rounded-xl px-4 py-3 border border-white/10 focus:outline-none focus:border-emerald-500 transition placeholder-white/20";
  const labelCls = "text-white/40 text-xs font-bold uppercase tracking-wider mb-1.5 block";

  const validPhones = phones.filter(p => p && p.trim());

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="text-white text-2xl font-black tracking-tight">Paramètres</h2>
        <p className="text-white/40 text-sm mt-0.5">Informations de votre entreprise — apparaissent sur toutes vos factures</p>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4">
          <p className="text-red-400 text-sm whitespace-pre-wrap">{error}</p>
        </div>
      )}

      <div className="bg-[#0d1627] border border-white/5 rounded-2xl p-6 space-y-5">
        <h3 className="text-white font-bold text-base flex items-center gap-2">
          <Building2 className="w-4 h-4 text-emerald-400" /> Informations entreprise
        </h3>

        {/* Logo */}
        <div>
          <label className={labelCls}>Logo de l'entreprise</label>
          <div className="flex items-center gap-4">
            <div className="relative w-24 h-24 bg-[#060d1a] border border-white/10 rounded-xl overflow-hidden flex items-center justify-center">
              {logoPreview ? (
                <>
                  <img src={logoPreview} alt="Logo" className="w-full h-full object-contain p-2" />
                  <button
                    onClick={removeLogo}
                    className="absolute top-1 right-1 bg-red-500/80 hover:bg-red-500 text-white rounded-full p-0.5 transition"
                    title="Supprimer le logo"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </>
              ) : (
                <ImageIcon className="w-8 h-8 text-white/20" />
              )}
            </div>
            <div className="flex-1">
              <label className="cursor-pointer inline-flex items-center gap-2 bg-[#060d1a] hover:bg-white/5 border border-white/10 text-white px-4 py-2 rounded-lg transition text-sm">
                <Upload className="w-4 h-4" />
                {logoFile ? 'Changer le logo' : 'Télécharger un logo'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleLogoChange}
                  className="hidden"
                />
              </label>
              <p className="text-white/20 text-xs mt-1">Formats: JPG, PNG, GIF, WEBP (max 2MB)</p>
              {logoFile && (
                <p className="text-emerald-400 text-xs mt-1">
                  Fichier sélectionné: {logoFile.name}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Nom */}
        <div>
          <label className={labelCls}>Nom de l'entreprise *</label>
          <input 
            value={form.company_name} 
            onChange={set('company_name')} 
            placeholder="MAISON DU CARRELAGE" 
            className={inputCls} 
          />
          <p className="text-white/20 text-xs mt-1">Affiché en grand sur toutes les factures</p>
        </div>

        {/* Slogan */}
        <div>
          <label className={labelCls}>Activité / Slogan</label>
          <input 
            value={form.tagline} 
            onChange={set('tagline')} 
            placeholder="Vente et pose de carrelage, faïence et marbre" 
            className={inputCls} 
          />
        </div>

        {/* Téléphones multiples */}
        <div>
          <label className={labelCls}>Téléphone(s)</label>
          <div className="space-y-2">
            {phones.map((p, i) => (
              <div key={i} className="flex gap-2">
                <input
                  type="tel"
                  value={p || ''}
                  onChange={e => setPhones(prev => prev.map((v, idx) => idx === i ? e.target.value : v))}
                  placeholder="+221 77 000 00 00"
                  className="flex-1 bg-[#060d1a] text-white rounded-xl px-4 py-3 border border-white/10 focus:outline-none focus:border-emerald-500 transition placeholder-white/20"
                />
                {phones.length > 1 && (
                  <button 
                    onClick={() => setPhones(prev => prev.filter((_, idx) => idx !== i))}
                    className="p-3 text-red-400 hover:bg-red-500/10 rounded-xl transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <button 
            onClick={() => setPhones(prev => [...prev, ''])}
            className="mt-2 flex items-center gap-1 text-emerald-400 hover:text-emerald-300 text-sm font-medium transition"
          >
            <Plus className="w-3.5 h-3.5" /> Ajouter un numéro
          </button>
        </div>

        {/* Email + Site */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Email</label>
            <input 
              value={form.email} 
              onChange={set('email')} 
              placeholder="contact@votreentreprise.sn" 
              className={inputCls} 
            />
          </div>
          <div>
            <label className={labelCls}>Site web</label>
            <input 
              value={form.website} 
              onChange={set('website')} 
              placeholder="www.votreentreprise.sn" 
              className={inputCls} 
            />
          </div>
        </div>

        {/* Adresse */}
        <div>
          <label className={labelCls}>Adresse</label>
          <input 
            value={form.address} 
            onChange={set('address')} 
            placeholder="Zone Industrielle, Lot 42, Dakar" 
            className={inputCls} 
          />
        </div>

        {/* NIF + RC */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>NIF (Numéro Identif. Fiscal)</label>
            <input 
              value={form.nif} 
              onChange={set('nif')} 
              placeholder="00000000" 
              className={inputCls} 
            />
          </div>
          <div>
            <label className={labelCls}>RC (Registre de Commerce)</label>
            <input 
              value={form.rc} 
              onChange={set('rc')} 
              placeholder="SN-DKR-2024-XXX" 
              className={inputCls} 
            />
          </div>
        </div>

        <button 
          onClick={handleSave} 
          disabled={saving || uploading}
          className="flex items-center gap-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-white font-bold px-6 py-3 rounded-xl transition hover:shadow-[0_0_15px_rgba(16,185,129,0.4)]"
        >
          <Save className="w-4 h-4" />
          {saving || uploading ? 'Sauvegarde...' : saved ? '✓ Sauvegardé !' : 'Sauvegarder'}
        </button>
      </div>

      {/* Aperçu en-tête facture */}
      <div className="bg-[#0d1627] border border-white/5 rounded-2xl p-6">
        <h3 className="text-white/40 text-xs font-bold uppercase tracking-wider mb-4">Aperçu en-tête facture</h3>
        <div className="bg-white rounded-xl p-6 font-sans" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', paddingBottom: '16px', borderBottom: '3px solid #10b981' }}>
            <div>
              {logoPreview && (
                <img 
                  src={logoPreview} 
                  alt="Logo" 
                  style={{ maxHeight: '50px', maxWidth: '150px', objectFit: 'contain', marginBottom: '8px', display: 'block' }} 
                />
              )}
              <div style={{ fontSize: '20px', fontWeight: '900', textTransform: 'uppercase', color: '#0a0f1e', letterSpacing: '0.05em' }}>
                {form.company_name || 'NOM ENTREPRISE'}
              </div>
              {form.tagline && (
                <div style={{ fontSize: '11px', color: '#10b981', fontStyle: 'italic', marginTop: '2px' }}>
                  {form.tagline}
                </div>
              )}
              <div style={{ fontSize: '11px', color: '#6b7280', marginTop: '5px', lineHeight: '1.7' }}>
                {form.address && <div>{form.address}</div>}
                {validPhones.length > 0 && <div>Tél: {validPhones.join(' / ')}</div>}
                {form.email && <div>{form.email}</div>}
                {form.website && <div>{form.website}</div>}
              </div>
              {(form.nif || form.rc) && (
                <div style={{ fontSize: '10px', color: '#9ca3af', marginTop: '3px' }}>
                  {form.nif && <span>NIF: {form.nif}  </span>}
                  {form.rc && <span>RC: {form.rc}</span>}
                </div>
              )}
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '12px', color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Facture</div>
              <div style={{ fontSize: '20px', fontWeight: '900', color: '#10b981' }}>FAC-2026-0001</div>
              <div style={{ fontSize: '11px', color: '#6b7280', marginTop: '2px' }}>Date: 20 avril 2026</div>
            </div>
          </div>
        </div>
      </div>

      {/* Déconnexion */}
      <div className="bg-[#0d1627] border border-red-500/10 rounded-2xl p-6">
        <h3 className="text-white font-bold text-base mb-3">Déconnexion</h3>
        <p className="text-white/40 text-sm mb-4">Vous serez redirigé vers la page d'accueil.</p>
        <button 
          onClick={onLogout}
          className="border border-red-500/30 text-red-400 hover:bg-red-500/10 font-medium px-5 py-2.5 rounded-xl text-sm transition"
        >
          Se déconnecter
        </button>
      </div>
    </div>
  );
}
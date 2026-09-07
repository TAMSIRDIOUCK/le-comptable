// src/components/Factureview.tsx
import { useEffect, useState, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { Printer, ArrowLeft, CheckCircle, XCircle, Clock, AlertCircle, Download, Edit } from 'lucide-react';
import html2pdf from 'html2pdf.js';
import { updateStockForPaidInvoice, restoreStockForCancelledInvoice } from './Nouvelleventepage';
import type { Facture, LigneFacture, Profile } from '../types';

interface FactureViewProps {
  factureId: string;
  profile: Profile;
  onBack: () => void;
  onEdit?: () => void;
}

const fmt = (v: number) => new Intl.NumberFormat('fr-FR').format(Math.round(v));
const fmtDate = (d: string) => new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });

const STATUT_CONFIG = {
  brouillon: { label: 'Brouillon', color: 'text-white/40 bg-white/5 border-white/10', icon: Clock },
  emise: { label: 'Émise', color: 'text-blue-400 bg-blue-500/10 border-blue-500/20', icon: AlertCircle },
  payee: { label: 'Payée', color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20', icon: CheckCircle },
  annulee: { label: 'Annulée', color: 'text-red-400 bg-red-500/10 border-red-500/20', icon: XCircle },
};

function getPhoneNumbers(profile: Profile): string[] {
  if ((profile as any).phones) {
    try {
      const parsed = JSON.parse((profile as any).phones);
      if (Array.isArray(parsed) && parsed.length) return parsed.filter(Boolean);
    } catch { }
  }
  return [profile.phone, (profile as any).phone2, (profile as any).phone3].filter(Boolean) as string[];
}

const PRINT_CSS = `
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { 
    font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; 
    color: #000000;
    background: #ffffff; 
    -webkit-print-color-adjust: exact; 
    print-color-adjust: exact;
    min-height: 100vh;
  }
  .facture-wrapper {
    max-width: 100%;
    margin: 0 auto;
    padding: 40px 50px;
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    background: #ffffff;
  }
  @media print {
    .facture-wrapper {
      padding: 30px 40px;
      min-height: 100vh;
    }
  }
  .facture-content {
    flex: 1;
    display: flex;
    flex-direction: column;
  }
  
  .facture-logo {
    text-align: center;
    margin-bottom: 20px;
  }
  .facture-logo img {
    max-height: 80px;
    max-width: 200px;
    object-fit: contain;
  }
  
  .facture-company {
    text-align: center;
    margin-bottom: 15px;
  }
  .facture-company-name {
    font-size: 26px;
    font-weight: 900;
    text-transform: uppercase;
    color: #000000;
    letter-spacing: 0.05em;
  }
  .facture-company-tagline {
    font-size: 14px;
    font-style: italic;
    color: #059669;
    margin-top: 2px;
    font-weight: 500;
  }
  .facture-company-info {
    font-size: 13px;
    color: #1a1a1a;
    margin-top: 6px;
    line-height: 1.8;
    font-weight: 400;
  }
  .facture-company-info div {
    display: inline;
  }
  .facture-company-info .sep {
    margin: 0 6px;
    color: #888888;
  }
  .facture-company-numbers {
    font-size: 12px;
    color: #1a1a1a;
    margin-top: 4px;
    font-weight: 500;
  }
  
  .facture-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 20px;
    padding-bottom: 15px;
    border-bottom: 3px solid #059669;
    flex-wrap: wrap;
    gap: 16px;
  }
  .facture-header-left {
    flex: 1;
  }
  .facture-header-right {
    text-align: right;
    flex-shrink: 0;
  }
  .facture-number-label {
    font-size: 13px;
    font-weight: 700;
    color: #333333;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    margin-bottom: 4px;
  }
  .facture-number {
    font-size: 28px;
    font-weight: 900;
    color: #059669;
  }
  .facture-date {
    font-size: 12px;
    color: #1a1a1a;
    margin-top: 2px;
    font-weight: 400;
  }
  .facture-date .label {
    color: #888888;
    font-size: 10px;
  }
  .facture-status {
    display: inline-block;
    padding: 4px 14px;
    border-radius: 20px;
    font-size: 12px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    margin-top: 8px;
  }
  .status-payee { background: #d1fae5; color: #065f46; }
  .status-emise { background: #dbeafe; color: #1e40af; }
  .status-annulee { background: #fee2e2; color: #991b1b; }
  .status-brouillon { background: #f3f4f6; color: #4b5563; }
  
  .facture-client {
    display: flex;
    justify-content: space-between;
    align-items: center;
    background: #f8fafc;
    border-radius: 10px;
    padding: 14px 22px;
    margin-bottom: 25px;
    gap: 16px;
    flex-wrap: wrap;
    border-left: 5px solid #059669;
  }
  .facture-client-label {
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: #666666;
    font-weight: 700;
  }
  .facture-client-name {
    font-size: 18px;
    font-weight: 700;
    color: #000000;
  }
  .facture-client-detail {
    font-size: 13px;
    color: #1a1a1a;
    font-weight: 400;
  }
  
  .facture-table-wrap {
    display: flex;
    flex-direction: column;
    margin-bottom: 20px;
    flex: 1;
  }
  .facture-table {
    width: 100%;
    border-collapse: collapse;
  }
  .facture-table thead th {
    background: #0a0f1e;
    color: #ffffff;
    padding: 14px 18px;
    text-align: left;
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    font-weight: 700;
    border-bottom: 3px solid #059669;
  }
  .facture-table thead th:last-child,
  .facture-table thead th:nth-child(3),
  .facture-table thead th:nth-child(4) {
    text-align: right;
  }
  .facture-table tbody td {
    padding: 14px 18px;
    border-bottom: 1px solid #e5e7eb;
    font-size: 14px;
    vertical-align: middle;
    color: #000000;
    font-weight: 400;
  }
  .facture-table tbody td:last-child,
  .facture-table tbody td:nth-child(3),
  .facture-table tbody td:nth-child(4) {
    text-align: right;
  }
  .facture-table tbody tr:last-child td {
    border-bottom: none;
  }
  .facture-table tbody tr:nth-child(even) {
    background: #fafafa;
  }
  .facture-table .product-name {
    font-weight: 700;
    color: #000000;
    font-size: 15px;
  }
  .facture-table .product-ref {
    font-size: 12px;
    color: #555555;
    margin-top: 2px;
    font-weight: 400;
  }
  .facture-table .product-format {
    font-size: 13px;
    color: #1a1a1a;
    font-weight: 400;
  }
  .facture-table .product-total {
    font-weight: 700;
    color: #000000;
    font-size: 15px;
  }
  .facture-table .product-quantity {
    font-weight: 600;
    color: #000000;
  }
  
  .facture-totals {
    display: flex;
    justify-content: flex-end;
    padding-top: 20px;
    border-top: 2px solid #e5e7eb;
    margin-top: auto;
  }
  .facture-totals-box {
    width: 320px;
  }
  .facture-totals-box .total-line {
    display: flex;
    justify-content: space-between;
    padding: 6px 0;
    font-size: 14px;
    color: #1a1a1a;
    font-weight: 400;
  }
  .facture-totals-box .total-line.discount {
    color: #b45309;
    font-weight: 600;
  }
  .facture-totals-box .total-grand {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 14px 20px;
    margin-top: 10px;
    background: #0a0f1e;
    border-radius: 8px;
  }
  .facture-totals-box .total-grand .label {
    color: #ffffff;
    font-size: 17px;
    font-weight: 900;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }
  .facture-totals-box .total-grand .amount {
    color: #10b981;
    font-size: 22px;
    font-weight: 900;
  }
  
  .facture-avance {
    display: flex;
    justify-content: space-between;
    padding: 6px 0;
    font-size: 14px;
    color: #1a1a1a;
    font-weight: 400;
  }
  .facture-avance .amount {
    font-weight: 600;
    color: #d97706;
  }
  .facture-reste {
    display: flex;
    justify-content: space-between;
    padding: 6px 0;
    font-size: 14px;
    font-weight: 700;
    border-top: 1px dashed #e5e7eb;
    padding-top: 8px;
    margin-top: 4px;
  }
  .facture-reste .amount {
    color: #dc2626;
  }
  .facture-reste.solde .amount {
    color: #10b981;
  }
  
  .facture-notes {
    border-top: 1px solid #e5e7eb;
    padding-top: 18px;
    margin-top: 18px;
  }
  .facture-notes .label {
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: #666666;
    font-weight: 700;
    margin-bottom: 6px;
  }
  .facture-notes .content {
    font-size: 13px;
    color: #1a1a1a;
    line-height: 1.8;
    white-space: pre-wrap;
    font-weight: 400;
  }
  
  .facture-footer {
    border-top: 2px solid #e5e7eb;
    padding-top: 20px;
    margin-top: auto;
    text-align: center;
    font-size: 13px;
    color: #333333;
    line-height: 2;
  }
  .facture-footer strong {
    color: #000000;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    font-size: 14px;
    font-weight: 900;
  }
`;

export default function FactureView({ factureId, profile, onBack, onEdit }: FactureViewProps) {
  const [facture, setFacture] = useState<Facture | null>(null);
  const [lignes, setLignes] = useState<LigneFacture[]>([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const printRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const load = async () => {
      const { data: f } = await supabase
        .from('factures_comptable').select('*').eq('id', factureId).single();
      const { data: l } = await supabase
        .from('facture_lignes_comptable').select('*')
        .eq('facture_id', factureId).order('ordre');
      setFacture(f);
      setLignes(l || []);
      setLoading(false);
    };
    load();
  }, [factureId]);

  const updateStatut = async (newStatut: Facture['statut']) => {
    if (!facture || updating) return;

    setUpdating(true);
    setError(null);

    try {
      const oldStatut = facture.statut;

      if (newStatut === 'payee' && oldStatut !== 'payee') {
        await updateStockForPaidInvoice(factureId, profile.id);
      }

      if (newStatut === 'annulee' && oldStatut === 'payee') {
        await restoreStockForCancelledInvoice(factureId, profile.id);
      }

      if (oldStatut === 'annulee' && newStatut !== 'annulee') {
        await updateStockForPaidInvoice(factureId, profile.id);
      }

      const updateData: any = {
        statut: newStatut,
      };

      if (newStatut === 'payee') {
        updateData.date_paiement = new Date().toISOString();
      }

      const { error: updateError } = await supabase
        .from('factures_comptable')
        .update(updateData)
        .eq('id', factureId);

      if (updateError) throw updateError;

      const { data: refreshedFacture } = await supabase
        .from('factures_comptable')
        .select('*')
        .eq('id', factureId)
        .single();
      
      if (refreshedFacture) {
        setFacture(refreshedFacture);
      } else {
        setFacture(f => f ? { ...f, statut: newStatut } : f);
      }

    } catch (err: any) {
      console.error('Erreur lors du changement de statut:', err);
      setError(err.message || 'Une erreur est survenue');
    } finally {
      setUpdating(false);
    }
  };

  const handlePrint = () => {
    if (!printRef.current || !facture) return;
    const win = window.open('', '', 'width=900,height=1200');
    if (!win) return;
    win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"/>
      <title>Facture ${facture.numero}</title>
      <style>${PRINT_CSS}</style></head>
      <body>${printRef.current.innerHTML}</body></html>`);
    win.document.close();
    setTimeout(() => { win.print(); win.close(); }, 400);
  };

  const handleDownloadPDF = () => {
    if (!printRef.current || !facture) return;
    html2pdf().set({
      margin: 0,
      filename: `Facture_${facture.numero}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { orientation: 'portrait', unit: 'mm', format: 'a4' },
    }).from(printRef.current).save();
  };

  if (loading) return <div className="text-center py-20 text-white/30 animate-pulse">Chargement de la facture…</div>;
  if (!facture) return <div className="text-center py-20 text-red-400">Facture introuvable</div>;

  const cfg = STATUT_CONFIG[facture.statut];
  const StatutIcon = cfg.icon;
  const phones = getPhoneNumbers(profile);
  const tagline = (profile as any).tagline || '';
  const website = (profile as any).website || '';
  const logoUrl = (profile as any).logo_url || '';

  const canMarkAsPaid = facture.statut !== 'payee' && facture.statut !== 'annulee' && !updating;
  const canMarkAsCancelled = facture.statut !== 'annulee' && !updating;
  const canMarkAsIssued = facture.statut === 'brouillon' && !updating;

  const statusClass = `status-${facture.statut}`;

  const montantAvance = (facture as any).montant_avance || 0;
  const reste = facture.total_ttc - montantAvance;
  const aReste = reste > 0 && facture.statut !== 'payee' && facture.statut !== 'annulee';

  // Vérifier si la facture a été modifiée (updated_at différent de created_at)
  const isModified = facture.updated_at && facture.updated_at !== facture.created_at;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <button onClick={onBack} className="flex items-center gap-2 text-white/40 hover:text-white transition text-sm">
          <ArrowLeft className="w-4 h-4" /> Retour aux factures
        </button>
        <div className="flex items-center gap-3 flex-wrap">
          {onEdit && facture.statut !== 'payee' && facture.statut !== 'annulee' && (
            <button onClick={onEdit}
              className="flex items-center gap-1.5 bg-blue-500/10 border border-blue-500/20 text-blue-400 hover:bg-blue-500/20 text-xs font-bold px-3 py-2 rounded-lg transition">
              <Edit className="w-3.5 h-3.5" /> Modifier
            </button>
          )}
          {canMarkAsPaid && (
            <button onClick={() => updateStatut('payee')}
              disabled={updating}
              className="flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20 text-xs font-bold px-3 py-2 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed">
              <CheckCircle className="w-3.5 h-3.5" /> {updating ? 'Mise à jour...' : 'Marquer payée'}
            </button>
          )}
          {canMarkAsIssued && (
            <button onClick={() => updateStatut('emise')}
              disabled={updating}
              className="flex items-center gap-1.5 bg-blue-500/10 border border-blue-500/20 text-blue-400 hover:bg-blue-500/20 text-xs font-bold px-3 py-2 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed">
              Émettre
            </button>
          )}
          {canMarkAsCancelled && (
            <button onClick={() => updateStatut('annulee')}
              disabled={updating}
              className="flex items-center gap-1.5 bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 text-xs font-bold px-3 py-2 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed">
              <XCircle className="w-3.5 h-3.5" /> Annuler
            </button>
          )}
          <button onClick={handleDownloadPDF}
            className="flex items-center gap-2 bg-emerald-500 text-black font-bold px-5 py-2 rounded-xl transition hover:bg-emerald-400">
            <Download className="w-4 h-4" /> PDF
          </button>
          <button onClick={handlePrint}
            className="flex items-center gap-2 bg-white text-black font-bold px-5 py-2 rounded-xl transition hover:bg-zinc-100">
            <Printer className="w-4 h-4" /> Imprimer
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4">
          <p className="text-red-400 text-sm">{error}</p>
        </div>
      )}

      <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-bold ${cfg.color}`}>
        <StatutIcon className="w-3.5 h-3.5" /> {cfg.label}
        {montantAvance > 0 && facture.statut !== 'payee' && facture.statut !== 'annulee' && (
          <span className="ml-2 text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full text-[10px]">
            Avance: {fmt(montantAvance)} F
          </span>
        )}
        {isModified && (
          <span className="ml-2 text-white/40 bg-white/5 px-2 py-0.5 rounded-full text-[10px]">
            modifié
          </span>
        )}
      </div>

      <div className="bg-white rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.4)] overflow-hidden">
        <style>{PRINT_CSS}</style>
        <div ref={printRef}>
          <div className="facture-wrapper">
            <div className="facture-content">
              
              <div className="facture-logo">
                {logoUrl && <img src={logoUrl} alt="Logo" />}
              </div>

              <div className="facture-company">
                <div className="facture-company-name">{profile.company_name}</div>
                {tagline && <div className="facture-company-tagline">{tagline}</div>}
                <div className="facture-company-info">
                  {profile.address && <div>{profile.address}</div>}
                  {phones.length > 0 && (
                    <div>
                      Tél : {phones.join(' / ')}
                    </div>
                  )}
                  {profile.email && <div>{profile.email}</div>}
                  {website && <div>{website}</div>}
                </div>
                {(profile.nif || profile.rc) && (
                  <div className="facture-company-numbers">
                    {profile.nif && <span>NIF : {profile.nif}</span>}
                    {profile.nif && profile.rc && <span style={{ margin: '0 8px' }}>|</span>}
                    {profile.rc && <span>RC : {profile.rc}</span>}
                  </div>
                )}
              </div>

              <div className="facture-header">
                <div className="facture-header-left">
                  <div className="facture-client-label">Facturé à</div>
                  <div className="facture-client-name">{facture.client_nom}</div>
                  {facture.client_phone && <div className="facture-client-detail">{facture.client_phone}</div>}
                  {facture.client_adresse && <div className="facture-client-detail">{facture.client_adresse}</div>}
                </div>
                <div className="facture-header-right">
                  <div className="facture-number-label">Facture</div>
                  <div className="facture-number">{facture.numero}</div>
                  <div className="facture-date">Date : {fmtDate(facture.date_facture)}</div>
                  {facture.echeance && <div className="facture-date">Échéance : {fmtDate(facture.echeance)}</div>}
                  {isModified && (
                    <div className="facture-date text-white/40 text-[10px]">
                      Modifiée : {fmtDate(facture.updated_at)}
                    </div>
                  )}
                  <div>
                    <span className={`facture-status ${statusClass}`}>
                      {STATUT_CONFIG[facture.statut].label}
                    </span>
                  </div>
                </div>
              </div>

              <div className="facture-table-wrap">
                <table className="facture-table">
                  <thead>
                    <tr>
                      <th style={{ width: '30%' }}>Désignation</th>
                      <th style={{ width: '20%' }}>Couleur / Format</th>
                      <th style={{ width: '12%', textAlign: 'right' }}>Qté (m²)</th>
                      <th style={{ width: '18%', textAlign: 'right' }}>Prix/m²</th>
                      <th style={{ width: '20%', textAlign: 'right' }}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lignes.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', padding: '40px 20px', color: '#666666', fontSize: '14px', fontWeight: '400' }}>
                          Aucune ligne de facture
                        </td>
                      </tr>
                    ) : (
                      lignes.map((l, idx) => (
                        <tr key={l.id ?? idx}>
                          <td>
                            <div className="product-name">{l.designation}</div>
                            {l.reference && <div className="product-ref">Réf : {l.reference}</div>}
                          </td>
                          <td>
                            <span className="product-format">
                              {[l.couleur, l.format].filter(Boolean).join(' · ') || '—'}
                            </span>
                          </td>
                          <td className="product-quantity">{l.quantite_m2} m²</td>
                          <td>{fmt(l.prix_unitaire)}</td>
                          <td className="product-total">{fmt(l.total_ligne)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="facture-totals">
                <div className="facture-totals-box">
                  <div className="total-line">
                    <span>Sous-total HT</span>
                    <span>{fmt(facture.sous_total)} F</span>
                  </div>
                  {facture.remise_montant > 0 && (
                    <div className="total-line discount">
                      <span>Remise</span>
                      <span>− {fmt(facture.remise_montant)} F</span>
                    </div>
                  )}
                  {facture.tva_montant > 0 && (
                    <div className="total-line">
                      <span>TVA{facture.tva_pct > 0 ? ` (${facture.tva_pct}%)` : ''}</span>
                      <span>{fmt(facture.tva_montant)} F</span>
                    </div>
                  )}
                  
                  {montantAvance > 0 && (
                    <div className="facture-avance">
                      <span>Avance versée</span>
                      <span className="amount">- {fmt(montantAvance)} F</span>
                    </div>
                  )}
                  
                  <div className="total-grand">
                    <span className="label">Total TTC</span>
                    <span className="amount">{fmt(facture.total_ttc)} F CFA</span>
                  </div>
                  
                  {montantAvance > 0 && (
                    <div className={`facture-reste ${!aReste ? 'solde' : ''}`}>
                      <span>{aReste ? 'Reste à payer' : '✅ Soldé'}</span>
                      <span className="amount">{aReste ? fmt(reste) : '0'} F</span>
                    </div>
                  )}
                </div>
              </div>

              {facture.notes && (
                <div className="facture-notes">
                  <div className="label">Notes &amp; Conditions</div>
                  <div className="content">{facture.notes}</div>
                </div>
              )}
            </div>

            <div className="facture-footer">
              <strong>{profile.company_name}</strong><br />
              Merci de votre confiance.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
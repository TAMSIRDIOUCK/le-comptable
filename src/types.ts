
// src/types/index.ts
export interface Facture {
  id: string;
  user_id: string;
  numero: string;
  statut: 'brouillon' | 'emise' | 'payee' | 'annulee';
  client_nom: string;
  client_phone?: string;
  client_email?: string;
  client_adresse?: string;
  date_facture: string;
  date_paiement?: string;
  echeance?: string;
  sous_total: number;
  remise_montant: number;
  tva_pct: number;
  tva_montant: number;
  total_ttc: number;
  montant_avance?: number;
  notes?: string;
  created_at: string;    // Date de création
  updated_at: string;    // Date de dernière modification
}

export interface Profile {
  id: string;
  company_name: string;
  email: string;
  phone?: string;
  address?: string;
  nif?: string;
  rc?: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
  tagline?: string;
  website?: string;
  logo_url?: string;
  phone2?: string;
  phone3?: string;
}

export interface LigneFacture {
  id: string;
  facture_id: string;
  ordre: number;
  designation: string;
  reference?: string;
  couleur?: string;
  format?: string;
  quantite_m2: number;
  prix_unitaire: number;
  remise_pct: number;
  total_ligne: number;
  created_at?: string;
}

export interface Client {
  id: string;
  user_id: string;
  nom: string;
  phone?: string;
  email?: string;
  adresse?: string;
  created_at?: string;
  updated_at?: string;
}
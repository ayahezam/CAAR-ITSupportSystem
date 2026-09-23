import React, { useState, useEffect } from 'react';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';
import { inventoryAPI, orgAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Laptop, Search, MapPin, Tag, Cpu, RefreshCw, Plus, Trash2, Edit, X, AlertCircle } from 'lucide-react';

export default function InventoryPage() {
  const { isITStaff, isITManager } = useAuth();
  const [equipements, setEquipements] = useState([]);
  const [types, setTypes] = useState([]);
  const [bureaux, setBureaux] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [agencyFilter, setAgencyFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Modal State for Create/Edit
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  
  const [formData, setFormData] = useState({
    num_inventaire: '',
    designation: '',
    type_equipement: '',
    bureau: '',
    date_acquisition: new Date().toISOString().split('T')[0],
    statut: 'En service',
    quantite: 1,
    caracteristiquesJson: '{}'
  });
  const [formError, setFormError] = useState(null);

  useEffect(() => {
    loadInventoryData();
  }, []);

  const loadInventoryData = async () => {
    setLoading(true);
    try {
      const [resE, resT, resB] = await Promise.all([
        inventoryAPI.getEquipement(),
        inventoryAPI.getTypes(),
        orgAPI.getBureaux(),
      ]);
      setEquipements(resE.data.results || resE.data || []);
      setTypes(resT.data.results || resT.data || []);
      setBureaux(resB.data.results || resB.data || []);
    } catch (err) {
      console.error('Failed to load inventory data', err);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenCreate = () => {
    setEditingItem(null);
    setFormData({
      num_inventaire: '',
      designation: '',
      type_equipement: types[0]?.code_type || '',
      bureau: bureaux[0]?.code_bureau || '',
      date_acquisition: new Date().toISOString().split('T')[0],
      statut: 'En service',
      quantite: 1,
      caracteristiquesJson: '{"ram": "16 Go", "cpu": "Core i7"}'
    });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item) => {
    setEditingItem(item);
    setFormData({
      num_inventaire: item.num_inventaire,
      designation: item.designation,
      type_equipement: item.type_equipement,
      bureau: item.bureau,
      date_acquisition: item.date_acquisition || new Date().toISOString().split('T')[0],
      statut: item.statut || 'En service',
      quantite: item.quantite || 1,
      caracteristiquesJson: JSON.stringify(item.caracteristiques || {}, null, 2)
    });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleDelete = async (num_inventaire) => {
    if (!confirm(`Voulez-vous supprimer l'équipement N° ${num_inventaire} ?`)) return;
    try {
      await inventoryAPI.deleteEquipement(num_inventaire);
      loadInventoryData();
    } catch (err) {
      alert(err.response?.data?.detail || 'Impossible de supprimer cet équipement.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError(null);

    let parsedCarac = {};
    try {
      parsedCarac = JSON.parse(formData.caracteristiquesJson);
    } catch (err) {
      setFormError('Format JSON des caractéristiques invalide.');
      return;
    }

    const payload = {
      num_inventaire: formData.num_inventaire,
      designation: formData.designation,
      type_equipement: formData.type_equipement,
      bureau: formData.bureau,
      date_acquisition: formData.date_acquisition,
      statut: formData.statut,
      quantite: formData.quantite,
      caracteristiques: parsedCarac
    };

    try {
      if (editingItem) {
        await inventoryAPI.updateEquipement(editingItem.num_inventaire, payload);
      } else {
        await inventoryAPI.createEquipement(payload);
      }
      setIsModalOpen(false);
      loadInventoryData();
    } catch (err) {
      const msg = err.response?.data?.caracteristiques?.[0] || err.response?.data?.detail || 'Erreur lors de l\'enregistrement.';
      setFormError(msg);
    }
  };

  // Distinct filter options, derived straight from the loaded inventory so
  // the dropdowns only ever offer agencies/types/statuses actually in use.
  const agencyOptions = [...new Set(equipements.map((item) => item.affectation_lib).filter(Boolean))].sort();
  const typeOptions = [...new Set(equipements.map((item) => item.type_nom).filter(Boolean))].sort();
  const statusOptions = [...new Set(equipements.map((item) => item.statut).filter(Boolean))].sort();

  const filtered = equipements.filter((item) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      item.designation.toLowerCase().includes(q) ||
      item.num_inventaire.toLowerCase().includes(q) ||
      (item.type_nom && item.type_nom.toLowerCase().includes(q)) ||
      (item.location_label && item.location_label.toLowerCase().includes(q)) ||
      (item.affectation_lib && item.affectation_lib.toLowerCase().includes(q));
    const matchesAgency = agencyFilter === 'all' || item.affectation_lib === agencyFilter;
    const matchesType = typeFilter === 'all' || item.type_nom === typeFilter;
    const matchesStatus = statusFilter === 'all' || item.statut === statusFilter;
    return matchesSearch && matchesAgency && matchesType && matchesStatus;
  });

  return (
    <div className="app-layout">
      <Sidebar />
      <div className="main-content">
        <Navbar />

        <main className="page-container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '2rem' }}>
            <div>
              <h1 style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <Laptop style={{ color: 'var(--caar-orange)' }} size={28} /> Gestion du Parc IT & Inventaire
              </h1>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
                Inventaire complet du matériel informatique, statuts et affectations par bureau.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button onClick={loadInventoryData} className="btn btn-secondary btn-sm">
                <RefreshCw size={16} /> Rafraîchir
              </button>
              {(isITStaff || isITManager) && (
                <button onClick={handleOpenCreate} className="btn btn-primary">
                  <Plus size={18} /> Ajouter un Équipement
                </button>
              )}
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="caar-card" style={{ padding: '1rem', marginBottom: '1.5rem', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: '1 1 260px', minWidth: '220px' }}>
              <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                className="form-input"
                style={{ paddingLeft: '2.5rem' }}
                placeholder="Rechercher par N° inventaire, désignation, type, bureau, agence..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <select
              className="form-select"
              style={{ flex: '1 1 180px', minWidth: '160px' }}
              value={agencyFilter}
              onChange={(e) => setAgencyFilter(e.target.value)}
            >
              <option value="all">Toutes les agences/départements</option>
              {agencyOptions.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>

            <select
              className="form-select"
              style={{ flex: '1 1 160px', minWidth: '150px' }}
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="all">Tous les types</option>
              {typeOptions.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>

            <select
              className="form-select"
              style={{ flex: '1 1 150px', minWidth: '140px' }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">Tous les statuts</option>
              {statusOptions.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>

            {(agencyFilter !== 'all' || typeFilter !== 'all' || statusFilter !== 'all' || searchQuery) && (
              <button
                onClick={() => { setSearchQuery(''); setAgencyFilter('all'); setTypeFilter('all'); setStatusFilter('all'); }}
                className="btn btn-secondary btn-sm"
                title="Réinitialiser les filtres"
              >
                Réinitialiser
              </button>
            )}
          </div>

          {/* Data Table View */}
          {loading ? (
            <div style={{ textAlign: 'center', padding: '4rem 0', color: 'var(--text-muted)' }}>
              Chargement du parc informatique...
            </div>
          ) : filtered.length === 0 ? (
            <div className="caar-card" style={{ textAlign: 'center', padding: '4rem 2rem', color: 'var(--text-muted)' }}>
              {equipements.length === 0
                ? 'Aucun équipement enregistré.'
                : 'Aucun équipement ne correspond à votre recherche ou vos filtres.'}
            </div>
          ) : (
            <div className="caar-table-container">
              <table className="caar-table">
                <thead>
                  <tr>
                    <th>N° Inventaire</th>
                    <th>Désignation</th>
                    <th>Type</th>
                    <th>Emplacement / Bureau</th>
                    <th>Statut</th>
                    <th>Caractéristiques</th>
                    {(isITStaff || isITManager) && <th style={{ textAlign: 'right' }}>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item) => (
                    <tr key={item.num_inventaire}>
                      <td><strong style={{ color: 'var(--caar-orange)' }}>{item.num_inventaire}</strong></td>
                      <td><strong>{item.designation}</strong></td>
                      <td><span className="badge badge-nouveau">{item.type_nom || 'Matériel'}</span></td>
                      <td>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.85rem' }}>
                          <MapPin size={14} style={{ color: 'var(--caar-orange)' }} /> {item.location_label || 'Non affecté'}
                        </span>
                      </td>
                      <td>
                        <span className="badge badge-approuve_chef">{item.statut || 'En service'}</span>
                      </td>
                      <td>
                        {item.caracteristiques && Object.keys(item.caracteristiques).length > 0 ? (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
                            {Object.entries(item.caracteristiques).map(([k, v]) => (
                              <span key={k} style={{ fontSize: '0.725rem', backgroundColor: '#f1f5f9', padding: '0.1rem 0.4rem', borderRadius: '4px', border: '1px solid #e2e8f0' }}>
                                {k}: {String(v)}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Aucune</span>
                        )}
                      </td>
                      {(isITStaff || isITManager) && (
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end' }}>
                            <button onClick={() => handleOpenEdit(item)} className="btn btn-secondary btn-sm" title="Modifier">
                              <Edit size={14} />
                            </button>
                            <button onClick={() => handleDelete(item.num_inventaire)} className="btn btn-danger btn-sm" title="Supprimer">
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </main>

        {/* Create / Edit Modal */}
        {isModalOpen && (
          <div className="modal-overlay" onClick={() => setIsModalOpen(false)}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid var(--border-light)', paddingBottom: '0.85rem' }}>
                <h3 style={{ fontSize: '1.15rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Laptop style={{ color: 'var(--caar-orange)' }} size={20} />
                  {editingItem ? `Modifier Équipement N° ${editingItem.num_inventaire}` : 'Ajouter un Nouvel Équipement'}
                </h3>
                <button onClick={() => setIsModalOpen(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                  <X size={20} />
                </button>
              </div>

              {formError && (
                <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fca5a5', color: '#dc2626', padding: '0.75rem', borderRadius: '8px', fontSize: '0.85rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <AlertCircle size={16} /> {formError}
                </div>
              )}

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {!editingItem && (
                  <div className="form-group">
                    <label className="form-label">N° Inventaire (Code unique) *</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="ex: INV-2026-009"
                      value={formData.num_inventaire}
                      onChange={(e) => setFormData({ ...formData, num_inventaire: e.target.value })}
                      required
                    />
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label">Désignation du matériel *</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="ex: PC Portable Lenovo ThinkPad T14"
                    value={formData.designation}
                    onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Type d'équipement *</label>
                  <select
                    className="form-select"
                    value={formData.type_equipement}
                    onChange={(e) => setFormData({ ...formData, type_equipement: e.target.value })}
                    required
                  >
                    {types.map((t) => (
                      <option key={t.code_type} value={t.code_type}>
                        {t.nom_type}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Bureau d'affectation *</label>
                  <select
                    className="form-select"
                    value={formData.bureau}
                    onChange={(e) => setFormData({ ...formData, bureau: e.target.value })}
                    required
                  >
                    {bureaux.map((b) => (
                      <option key={b.code_bureau} value={b.code_bureau}>
                        {b.nom_bureau}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Caractéristiques techniques (Objet JSON)</label>
                  <textarea
                    className="form-textarea"
                    rows={3}
                    value={formData.caracteristiquesJson}
                    onChange={(e) => setFormData({ ...formData, caracteristiquesJson: e.target.value })}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--border-light)' }}>
                  <button type="button" onClick={() => setIsModalOpen(false)} className="btn btn-secondary">
                    Annuler
                  </button>
                  <button type="submit" className="btn btn-primary">
                    {editingItem ? 'Mettre à jour' : 'Enregistrer'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

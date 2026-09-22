import React, { useState, useEffect } from 'react';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';
import { orgAPI } from '../services/api';
import { Building2, Briefcase, DoorOpen, Plus, Trash2, AlertCircle } from 'lucide-react';

export default function OrgStructurePage() {
  const [activeTab, setActiveTab] = useState('affectations');
  const [postes, setPostes] = useState([]);
  const [affectations, setAffectations] = useState([]);
  const [bureaux, setBureaux] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // New Item Form States
  const [newPosteLib, setNewPosteLib] = useState('');
  
  const [newAffLib, setNewAffLib] = useState('');
  const [newAffType, setNewAffType] = useState('departement');

  const [newBurNom, setNewBurNom] = useState('');
  const [newBurAff, setNewBurAff] = useState('');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [resP, resA, resB] = await Promise.all([
        orgAPI.getPostes(),
        orgAPI.getAffectations(),
        orgAPI.getBureaux(),
      ]);
      setPostes(resP.data.results || resP.data || []);
      setAffectations(resA.data.results || resA.data || []);
      setBureaux(resB.data.results || resB.data || []);
    } catch (err) {
      console.error('Failed to load org structure', err);
      setError('Erreur lors du chargement des structures organisationnelles.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreatePoste = async (e) => {
    e.preventDefault();
    if (!newPosteLib.trim()) return;
    try {
      await orgAPI.createPoste({ lib_poste: newPosteLib });
      setNewPosteLib('');
      loadData();
    } catch (err) {
      alert(err.response?.data?.lib_poste?.[0] || 'Erreur lors de la création du poste.');
    }
  };

  const handleCreateAffectation = async (e) => {
    e.preventDefault();
    if (!newAffLib.trim()) return;
    try {
      await orgAPI.createAffectation({ lib_affectation: newAffLib, type_affectation: newAffType });
      setNewAffLib('');
      loadData();
    } catch (err) {
      alert('Erreur lors de la création de l\'affectation.');
    }
  };

  const handleCreateBureau = async (e) => {
    e.preventDefault();
    if (!newBurNom.trim() || !newBurAff) return;
    try {
      await orgAPI.createBureau({ nom_bureau: newBurNom, affectation: newBurAff });
      setNewBurNom('');
      loadData();
    } catch (err) {
      alert('Erreur lors de la création du bureau.');
    }
  };

  const handleDeletePoste = async (id) => {
    if (!confirm('Voulez-vous supprimer ce poste ?')) return;
    try {
      await orgAPI.deletePoste(id);
      loadData();
    } catch (err) {
      alert('Impossible de supprimer un poste associé à des employés.');
    }
  };

  const handleDeleteAffectation = async (id) => {
    if (!confirm('Voulez-vous supprimer cette affectation ?')) return;
    try {
      await orgAPI.deleteAffectation(id);
      loadData();
    } catch (err) {
      alert('Impossible de supprimer une affectation active.');
    }
  };

  const handleDeleteBureau = async (id) => {
    if (!confirm('Voulez-vous supprimer ce bureau ?')) return;
    try {
      await orgAPI.deleteBureau(id);
      loadData();
    } catch (err) {
      alert('Impossible de supprimer ce bureau.');
    }
  };

  return (
    <div className="app-layout">
      <Sidebar />
      <div className="main-content">
        <Navbar />

        <main className="page-container">
          <div style={{ marginBottom: '2rem' }}>
            <h1 style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <Building2 style={{ color: 'var(--caar-orange)' }} size={28} /> Structure Organisationnelle
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
              Gestion exclusive de la hiérarchie DSI : Départements, Agences, Bureaux et Postes.
            </p>
          </div>

          {error && (
            <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fca5a5', color: '#dc2626', padding: '0.85rem 1rem', borderRadius: '8px', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <AlertCircle size={18} /> {error}
            </div>
          )}

          {/* Navigation Tabs */}
          <div style={{ display: 'flex', gap: '0.75rem', borderBottom: '1px solid var(--border-light)', marginBottom: '1.75rem', paddingBottom: '2px' }}>
            {[
              { id: 'affectations', label: 'Affectations (Agences / Départements)', icon: Building2 },
              { id: 'bureaux', label: 'Bureaux & Locaux', icon: DoorOpen },
              { id: 'postes', label: 'Postes & Titres', icon: Briefcase },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.65rem 1.25rem',
                    border: 'none',
                    background: 'none',
                    fontSize: '0.9rem',
                    fontWeight: '600',
                    cursor: 'pointer',
                    color: isActive ? 'var(--caar-orange)' : 'var(--text-secondary)',
                    borderBottom: isActive ? '2px solid var(--caar-orange)' : '2px solid transparent',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <Icon size={18} /> {tab.label}
                </button>
              );
            })}
          </div>

          {/* TAB 1: AFFECTATIONS */}
          {activeTab === 'affectations' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: '1.5rem', alignItems: 'start' }}>
              <div className="caar-table-container">
                <table className="caar-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Libellé de l'affectation</th>
                      <th>Type</th>
                      <th>Chef d'affectation</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {affectations.map((aff) => (
                      <tr key={aff.code_affectation}>
                        <td><strong>#{aff.code_affectation}</strong></td>
                        <td><strong>{aff.lib_affectation}</strong></td>
                        <td>
                          <span className="badge" style={{ backgroundColor: '#f1f5f9', color: '#475569' }}>
                            {aff.type_affectation}
                          </span>
                        </td>
                        <td>{aff.chef_nom || 'Non désigné'}</td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            onClick={() => handleDeleteAffectation(aff.code_affectation)}
                            className="btn btn-danger btn-sm"
                            title="Supprimer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Add Affectation Form */}
              <div className="caar-card" style={{ padding: '1.5rem' }}>
                <h3 style={{ fontSize: '1rem', fontWeight: '700', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Plus size={18} style={{ color: 'var(--caar-orange)' }} /> Ajouter une Affectation
                </h3>
                <form onSubmit={handleCreateAffectation}>
                  <div className="form-group">
                    <label className="form-label">Nom / Libellé *</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="ex: Direction Réseau Sud"
                      value={newAffLib}
                      onChange={(e) => setNewAffLib(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Type d'affectation *</label>
                    <select
                      className="form-select"
                      value={newAffType}
                      onChange={(e) => setNewAffType(e.target.value)}
                    >
                      <option value="departement">Département</option>
                      <option value="agence directe">Agence Directe</option>
                      <option value="agence indirecte">Agence Indirecte</option>
                    </select>
                  </div>
                  <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '0.5rem' }}>
                    Créer l'affectation
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* TAB 2: BUREAUX */}
          {activeTab === 'bureaux' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: '1.5rem', alignItems: 'start' }}>
              <div className="caar-table-container">
                <table className="caar-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Nom du Bureau / Local</th>
                      <th>Affectation liée</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bureaux.map((b) => (
                      <tr key={b.code_bureau}>
                        <td><strong>#{b.code_bureau}</strong></td>
                        <td><strong>{b.nom_bureau}</strong></td>
                        <td>
                          {affectations.find((a) => a.code_affectation === b.affectation)?.lib_affectation || `Affectation #${b.affectation}`}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            onClick={() => handleDeleteBureau(b.code_bureau)}
                            className="btn btn-danger btn-sm"
                            title="Supprimer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Add Bureau Form */}
              <div className="caar-card" style={{ padding: '1.5rem' }}>
                <h3 style={{ fontSize: '1rem', fontWeight: '700', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Plus size={18} style={{ color: 'var(--caar-orange)' }} /> Ajouter un Bureau
                </h3>
                <form onSubmit={handleCreateBureau}>
                  <div className="form-group">
                    <label className="form-label">Nom du bureau *</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="ex: Bureau 104 - Open Space"
                      value={newBurNom}
                      onChange={(e) => setNewBurNom(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Rattachement Affectation *</label>
                    <select
                      className="form-select"
                      value={newBurAff}
                      onChange={(e) => setNewBurAff(e.target.value)}
                      required
                    >
                      <option value="">-- Choisir une affectation --</option>
                      {affectations.map((a) => (
                        <option key={a.code_affectation} value={a.code_affectation}>
                          {a.lib_affectation} ({a.type_affectation})
                        </option>
                      ))}
                    </select>
                  </div>
                  <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '0.5rem' }}>
                    Créer le bureau
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* TAB 3: POSTES */}
          {activeTab === 'postes' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: '1.5rem', alignItems: 'start' }}>
              <div className="caar-table-container">
                <table className="caar-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Intitulé du Poste</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {postes.map((p) => (
                      <tr key={p.code_poste}>
                        <td><strong>#{p.code_poste}</strong></td>
                        <td><strong>{p.lib_poste}</strong></td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            onClick={() => handleDeletePoste(p.code_poste)}
                            className="btn btn-danger btn-sm"
                            title="Supprimer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Add Poste Form */}
              <div className="caar-card" style={{ padding: '1.5rem' }}>
                <h3 style={{ fontSize: '1rem', fontWeight: '700', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Plus size={18} style={{ color: 'var(--caar-orange)' }} /> Ajouter un Poste
                </h3>
                <form onSubmit={handleCreatePoste}>
                  <div className="form-group">
                    <label className="form-label">Libellé du poste *</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="ex: Ingénieur Sécurité SI"
                      value={newPosteLib}
                      onChange={(e) => setNewPosteLib(e.target.value)}
                      required
                    />
                  </div>
                  <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '0.5rem' }}>
                    Créer le poste
                  </button>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

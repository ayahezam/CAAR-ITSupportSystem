import React, { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import companyLogo from '../assets/OIP.jfif';
import heroLogo from '../assets/hero.png';
import GoogleSignInButton from '../components/GoogleSignInButton';
import { Lock, Mail, ArrowRight, AlertCircle } from 'lucide-react';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const { login, loginWithGoogle } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      const msg = err.response?.data?.detail || 'Identifiants incorrects. Veuillez réessayer.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleCredential = useCallback(async (credential) => {
    setError(null);
    setGoogleLoading(true);
    try {
      await loginWithGoogle(credential);
      navigate('/');
    } catch (err) {
      const msg = err.response?.data?.detail || 'Connexion Google impossible. Veuillez réessayer.';
      setError(msg);
    } finally {
      setGoogleLoading(false);
    }
  }, [loginWithGoogle, navigate]);

  const handleGoogleError = useCallback((msg) => setError(msg), []);

  const hasGoogleSignIn = Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID);

  return (
    <div style={{
      minHeight: '100vh',
      width: '100%',
      minWidth: 0,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      boxSizing: 'border-box',
      padding: '1.5rem',
      backgroundColor: '#f8fafc',
      backgroundImage: 'radial-gradient(#e2e8f0 1px, transparent 1px)',
      backgroundSize: '24px 24px'
    }}>
      <div style={{ width: '100%', maxWidth: '420px', minWidth: 0 }}>
        {/* CAAR Header Branding with Logo */}
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div style={{
            display: 'inline-flex',
            padding: '8px 16px',
            backgroundColor: '#ffffff',
            borderRadius: '12px',
            boxShadow: '0 4px 14px rgba(0, 0, 0, 0.08)',
            border: '1px solid var(--border-light)',
            marginBottom: '1rem'
          }}>
            <img
              src={companyLogo || heroLogo}
              alt="CAAR Logo"
              style={{
                height: '54px',
                width: 'auto',
                objectFit: 'contain'
              }}
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = heroLogo;
              }}
            />
          </div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-main)', letterSpacing: '-0.02em' }}>
            CAAR <span style={{ color: 'var(--caar-orange)' }}>IT Desk</span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginTop: '0.35rem' }}>
            Compagnie Algérienne d'Assurance et de Réassurance
          </p>
        </div>

        {/* Corporate Login Form Card */}
        <div className="caar-card" style={{ padding: '2.25rem' }}>
          <h2 style={{ fontSize: '1.15rem', fontWeight: '700', color: 'var(--text-main)', marginBottom: '1.5rem', textAlign: 'center' }}>
            Connexion au Système d'Intervention
          </h2>

          {error && (
            <div style={{
              backgroundColor: '#fef2f2',
              border: '1px solid #fca5a5',
              color: '#dc2626',
              padding: '0.75rem 1rem',
              borderRadius: '8px',
              fontSize: '0.85rem',
              marginBottom: '1.25rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem'
            }}>
              <AlertCircle size={18} /> {error}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label">Email professionnel *</label>
              <div style={{ position: 'relative' }}>
                <Mail size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="email"
                  className="form-input"
                  style={{ paddingLeft: '2.5rem' }}
                  placeholder="admin@caar.dz"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Mot de passe *</label>
              <div style={{ position: 'relative' }}>
                <Lock size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="password"
                  className="form-input"
                  style={{ paddingLeft: '2.5rem' }}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', marginTop: '1.5rem', padding: '0.75rem' }}
              disabled={loading}
            >
              {loading ? 'Vérification...' : 'Se connecter'} <ArrowRight size={18} />
            </button>
          </form>

          {hasGoogleSignIn && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', margin: '1.5rem 0' }}>
                <div style={{ flex: 1, height: '1px', backgroundColor: 'var(--border-light)' }} />
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>ou</span>
                <div style={{ flex: 1, height: '1px', backgroundColor: 'var(--border-light)' }} />
              </div>

              <div style={{ opacity: googleLoading ? 0.6 : 1, pointerEvents: googleLoading ? 'none' : 'auto' }}>
                <GoogleSignInButton onCredential={handleGoogleCredential} onError={handleGoogleError} />
              </div>
            </>
          )}
        </div>

        <div style={{ textAlign: 'center', marginTop: '1.75rem', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
          Direction des Systèmes d'Information — CAAR © 2026
        </div>
      </div>
    </div>
  );
}

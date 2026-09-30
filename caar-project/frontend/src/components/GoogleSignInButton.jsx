import React, { useEffect, useRef, useState } from 'react';

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

// Renders Google's own "Sign in with Google" button via Google Identity
// Services (script loaded in index.html). Silently renders nothing if no
// client ID is configured, so the password login keeps working either way.
export default function GoogleSignInButton({ onCredential, onError }) {
  const buttonRef = useRef(null);
  const [unavailable, setUnavailable] = useState(!CLIENT_ID);

  useEffect(() => {
    if (!CLIENT_ID) return;

    let cancelled = false;
    let attempts = 0;

    const tryInit = () => {
      if (cancelled) return;
      if (window.google?.accounts?.id) {
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: (response) => onCredential(response.credential),
        });
        window.google.accounts.id.renderButton(buttonRef.current, {
          theme: 'outline',
          size: 'large',
          width: 360,
          text: 'signin_with',
          locale: 'fr',
        });
      } else if (attempts < 40) {
        attempts += 1;
        setTimeout(tryInit, 150);
      } else {
        setUnavailable(true);
        onError?.("Le service de connexion Google n'a pas pu être chargé.");
      }
    };

    tryInit();
    return () => {
      cancelled = true;
    };
  }, [onCredential, onError]);

  if (unavailable) return null;

  return <div ref={buttonRef} style={{ display: 'flex', justifyContent: 'center' }} />;
}

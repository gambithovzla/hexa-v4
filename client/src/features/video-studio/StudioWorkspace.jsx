import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../store/authStore';
import markup from './studio.html?raw';
import { mountStudio } from './studio';
import './studio.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

function Workspace({ token }) {
  const container = useRef(null);
  useEffect(() => {
    const root = container.current;
    // This string is authored static markup bundled by Vite, not user input.
    // All runtime text is assigned to textContent or input values.
    root.innerHTML = markup;
    return mountStudio(root, { api: API_URL, token });
  }, [token]);
  return <div className="hexa-video-studio" ref={container} />;
}

export default function StudioWorkspace() {
  const { token, isAuthenticated, isLoading } = useAuth();
  const [verification, setVerification] = useState(null);
  const session = isAuthenticated ? token : null;

  useEffect(() => {
    if (!session) {
      setVerification(null);
      return undefined;
    }
    const abort = new AbortController();
    const timeout = setTimeout(() => {
      setVerification({ session, status: 'unavailable' });
      abort.abort();
    }, 12000);
    async function verify() {
      try {
        const response = await fetch(`${API_URL}/api/auth/is-admin?view=video-studio`, {
          headers: { Authorization: `Bearer ${session}` },
          cache: 'no-store',
          signal: abort.signal,
        });
        const status = response.ok
          ? ((await response.json()).isAdmin === true ? 'allowed' : 'forbidden')
          : ([401, 403].includes(response.status) ? 'forbidden' : 'unavailable');
        if (!abort.signal.aborted) setVerification({ session, status });
      } catch {
        if (!abort.signal.aborted) setVerification({ session, status: 'unavailable' });
      } finally {
        clearTimeout(timeout);
      }
    }
    verify();
    return () => {
      clearTimeout(timeout);
      abort.abort();
    };
  }, [session]);

  const status = isLoading ? 'loading' : !session ? 'forbidden'
    : verification?.session === session ? verification.status : 'loading';

  if (status === 'allowed') return <Workspace token={session} />;
  return (
    <main className="hexa-video-studio studio-gate">
      <p className="eyebrow">HEXA / ESTUDIO</p>
      <h1>Estudio de grabación</h1>
      <p role="status">
        {status === 'loading' ? 'Verificando tu sesión…' : status === 'unavailable'
          ? 'No se pudo verificar tu acceso. Comprueba tu conexión y vuelve a intentar.'
          : 'Este espacio está disponible para administradores de HEXA. Entra con tu cuenta de administrador.'}
      </p>
      <a className="like-button" href="/">Volver a HEXA</a>
    </main>
  );
}

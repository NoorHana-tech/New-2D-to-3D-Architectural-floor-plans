import React, { useMemo, useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import { buildSampleModernApartment } from '../data/samplePlans';
import { PlanSvgPreview } from './PlanSvgPreview';

export const LoginView: React.FC = () => {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const showcasePlan = useMemo(() => buildSampleModernApartment(), []);

  const handleGoogleLogin = async () => {
    setSigningIn(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setError('Sign-in popup was closed before completing authentication.');
      } else if (code === 'auth/popup-blocked') {
        setError('Popup was blocked by your browser. Please allow popups for this site and try again.');
      } else {
        setError(
          err instanceof Error ? err.message : 'Unable to sign in with Google right now.'
        );
      }
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-slate-950 text-slate-100 flex flex-col lg:flex-row">
      {/* Left: Sign-In Column */}
      <div className="lg:w-[480px] xl:w-[540px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-800 bg-slate-900/60 flex flex-col justify-between p-8 sm:p-12">
        <div className="flex items-center gap-2.5">
          <svg
            width="26"
            height="26"
            viewBox="0 0 24 24"
            fill="none"
            className="text-cyan-400 shrink-0"
            aria-hidden="true"
          >
            <rect x="3" y="3" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="1.8" />
            <path d="M3 13H13V21" stroke="currentColor" strokeWidth="1.8" />
            <path d="M13 3V9H21" stroke="currentColor" strokeWidth="1.8" />
          </svg>
          <span className="text-lg font-bold tracking-tight text-white">ArchVision</span>
        </div>

        <div className="my-12 space-y-6 max-w-sm">
          <div className="space-y-2.5">
            <div className="text-xs font-mono uppercase tracking-wider text-cyan-400">
              Architectural CAD Studio
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
              Sign in with your Google account
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              Access your personal workspace to scan 2D blueprints, customize 3D interiors, and
              print scaled architectural sheets.
            </p>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-3.5 py-2.5 text-xs text-rose-200 leading-relaxed">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={signingIn}
            className="w-full flex items-center justify-center gap-3 rounded-lg bg-white hover:bg-slate-100 disabled:opacity-60 px-4 py-3 text-sm font-semibold text-slate-900 shadow-sm transition cursor-pointer"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            {signingIn ? 'Signing in...' : 'Continue with Google'}
          </button>

          <p className="text-xs text-slate-500 leading-relaxed">
            Authentication is secured via Google Sign-In. Saved floor plans sync directly to your
            private cloud workspace.
          </p>
        </div>

        <div className="text-xs text-slate-500">
          2D Blueprint Scan · Interactive 3D Editor · Scaled 2D Print Export
        </div>
      </div>

      {/* Right: Architectural Preview Canvas */}
      <div className="flex-1 flex flex-col justify-center p-8 sm:p-12 lg:p-16 blueprint-grid">
        <div className="max-w-3xl w-full mx-auto rounded-xl border border-slate-800 bg-slate-900/90 overflow-hidden shadow-2xl">
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between text-xs">
            <span className="font-semibold text-white">Modern Courtyard Apartment</span>
            <span className="font-mono text-slate-400">Synchronized 2D ↔ 3D Workspace</span>
          </div>
          <div className="p-6 bg-slate-950">
            <PlanSvgPreview
              project={showcasePlan}
              variant="dark"
              showDimensions={true}
              showFurniture={true}
              showRoomMetrics={true}
              className="w-full h-[360px]"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

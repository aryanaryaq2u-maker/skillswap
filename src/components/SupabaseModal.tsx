import { Check, Copy, Database, RefreshCw, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

interface SupabaseModalProps {
  onClose: () => void;
}

export function SupabaseModal({ onClose }: SupabaseModalProps) {
  const [sql, setSql] = useState<string>('Loading SQL schema...');
  const [copied, setCopied] = useState(false);
  const [health, setHealth] = useState<{
    supabaseConfigured: boolean;
    schemaReady: boolean;
    authSchemaReady: boolean;
    geminiConfigured: boolean;
  } | null>(null);
  const [checking, setChecking] = useState(false);

  const checkHealth = useCallback(async () => {
    setChecking(true);
    try {
      const resp = await fetch('/api/health');
      const data = await resp.json();
      setHealth(data);
    } catch {
      setHealth(null);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    fetch('/api/supabase/sql')
      .then((r) => r.json())
      .then((d: { sql?: string }) => setSql(d.sql ?? 'Schema unavailable'))
      .catch(() => setSql('Could not load supabase/schema.sql'));

    checkHealth();
  }, [checkHealth]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(sql);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Supabase SQL Editor Code and Setup"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-3xl border border-white/10 bg-[#10162F] p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-600/20 text-violet-300 border border-violet-500/30">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Supabase API & SQL Editor Code
              </h2>
              <p className="text-xs text-slate-400">
                Paste this clean zero-start SQL script in Supabase Dashboard → SQL Editor → Run.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Supabase setup modal"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Live Environment Status */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#121833] px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-slate-300">
            <span>
              Supabase Keys:{' '}
              <strong className={health?.supabaseConfigured ? 'text-emerald-300' : 'text-amber-300'}>
                {health?.supabaseConfigured ? 'Configured' : 'Not set'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Username Auth RPCs:{' '}
              <strong className={health?.authSchemaReady ? 'text-emerald-300' : 'text-amber-300'}>
                {health?.authSchemaReady ? 'Ready' : 'Run SQL below'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Gemini AI:{' '}
              <strong className={health?.geminiConfigured ? 'text-emerald-300' : 'text-amber-300'}>
                {health?.geminiConfigured ? 'Ready' : 'Fallback ready'}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={checkHealth}
              disabled={checking}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 font-medium text-white hover:bg-white/[0.1] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
              <span>{checking ? 'Checking...' : 'Verify Connection'}</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 font-semibold text-white hover:bg-violet-500"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied SQL' : 'Copy SQL'}</span>
            </button>
          </div>
        </div>

        <pre className="flex-1 overflow-auto rounded-2xl border border-white/10 bg-[#090D1E] p-4 font-mono text-[11px] leading-relaxed text-slate-200 max-h-[440px]">
          <code>{sql}</code>
        </pre>
      </div>
    </div>
  );
}

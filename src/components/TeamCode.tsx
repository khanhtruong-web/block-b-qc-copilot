'use client';

import { KeyRound } from 'lucide-react';
import { useState } from 'react';
import { FIELD } from '@/components/ui';
import { applyCode } from '@/lib/std-pages';

/** Gõ mã đội một lần để mở bản vẽ gốc; ai mở app bằng link đội thì không gặp ô này */
export default function TeamCode({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState('');
  const [state, setState] = useState<'' | 'BUSY' | string>('');
  return (
    <form
      data-testid="team-code"
      onSubmit={(e) => {
        e.preventDefault();
        setState('BUSY');
        applyCode(code)
          .then(() => {
            setState('');
            onDone();
          })
          .catch((x: unknown) => setState(x instanceof Error ? x.message : 'Không mở được'));
      }}
    >
      <label className="block text-left text-sm font-bold">
        Mã đội
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-XXXX-XXXX" autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false} className={FIELD} />
      </label>
      {state && state !== 'BUSY' && (
        <p className="mt-1 text-left text-sm font-bold text-red-800" role="alert">
          {state}
        </p>
      )}
      <button type="submit" disabled={state === 'BUSY' || !code.trim()} className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-sky-900 px-4 text-base font-bold text-white disabled:opacity-50">
        <KeyRound className="h-5 w-5" aria-hidden /> {state === 'BUSY' ? 'Đang kiểm mã' : 'Mở bản vẽ'}
      </button>
    </form>
  );
}

'use client';

import { useEffect } from 'react';

interface ErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function NoteDetailError({ error, reset }: ErrorProps): React.JSX.Element {
  useEffect(() => {
    // Log to structured logger when available
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-3xl rounded-md bg-destructive/10 px-4 py-8 text-center">
      <p className="text-sm text-destructive">Failed to load note.</p>
      <button
        onClick={reset}
        className="mt-3 text-sm font-medium text-primary underline"
      >
        Try again
      </button>
    </div>
  );
}

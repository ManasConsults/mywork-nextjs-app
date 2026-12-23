'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';

import { Input } from '@/components/ui/input';

type SearchResultItem = {
  id: string;
  type: 'task' | 'todo' | 'worklog' | 'achievement' | 'note';
  title: string;
  meta: string | null;
  href: string;
};

const TYPE_LABELS: Record<SearchResultItem['type'], string> = {
  task: 'Tasks',
  todo: 'To-dos',
  worklog: 'Work Logs',
  achievement: 'Achievements',
  note: 'Notes',
};

const TYPE_ORDER: SearchResultItem['type'][] = ['task', 'todo', 'worklog', 'achievement', 'note'];

export function GlobalSearch(): React.JSX.Element {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);

    if (query.trim().length < 2) {
      setResults([]);
      setSearched(false);
      return;
    }

    timerRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}`);
        const data = (await res.json()) as { results: SearchResultItem[] };
        setResults(data.results ?? []);
        setSearched(true);
      } finally {
        setLoading(false);
      }
    }, 350);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [query]);

  const grouped = TYPE_ORDER.reduce<Partial<Record<SearchResultItem['type'], SearchResultItem[]>>>(
    (acc, type) => {
      const items = results.filter((r) => r.type === type);
      if (items.length) acc[type] = items;
      return acc;
    },
    {},
  );

  const hasResults = results.length > 0;
  const showResults = query.trim().length >= 2;

  return (
    <div>
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          aria-label="Search"
          placeholder="Search tasks, notes, work logs…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="pl-9"
        />
      </div>

      {showResults && (
        <div className="mt-5" aria-live="polite">
          {loading && <p className="text-sm text-muted-foreground">Searching…</p>}

          {!loading && searched && !hasResults && (
            <p className="text-sm text-muted-foreground">No results for &ldquo;{query}&rdquo;</p>
          )}

          {!loading && hasResults && (
            <div className="flex flex-col gap-6">
              {TYPE_ORDER.map((type) => {
                const items = grouped[type];
                if (!items?.length) return null;
                return (
                  <section key={type} aria-label={TYPE_LABELS[type]}>
                    <h2 className="mb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                      {TYPE_LABELS[type]}
                    </h2>
                    <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
                      {items.map((r) => (
                        <li key={r.id}>
                          <Link
                            href={r.href}
                            className="flex min-h-11 items-center justify-between gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-accent"
                          >
                            <span className="font-medium text-foreground">{r.title}</span>
                            {r.meta && <span className="shrink-0 text-xs text-muted-foreground">{r.meta}</span>}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

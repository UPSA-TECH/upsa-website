'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { SearchX } from 'lucide-react';
import { usePortalData } from '../../_lib/PortalDataProvider';
import { ApiError } from '../../_lib/api';
import type { Member } from '../../_lib/types';
import CardSkeleton from '../../_components/CardSkeleton';
import MemberCard from '../../_components/MemberCard';
import MemberSearch from '../../_components/MemberSearch';
import { useToast } from '../../_components/Toast';

const EMPTY_TEXT = { university: '', industry: '', city: '' };

export default function DiscoverPage() {
  // useSearchParams needs a Suspense boundary to keep the page statically buildable.
  return (
    <Suspense fallback={null}>
      <Discover />
    </Suspense>
  );
}

function Discover() {
  const { loadProfessionals, getCachedProfessionals } = usePortalData();
  const toast = useToast();
  const router = useRouter();
  const params = useSearchParams();
  // The search term lives in the URL: the search box (top bar, or the
  // filter bar on phones) sets it.
  const search = params.get('search')?.trim() ?? '';

  // If an earlier visit already loaded the unfiltered list, show it
  // immediately instead of blanking to a skeleton. Only used for the first
  // render and the search effect's first run (see hasMountedRef below).
  const initialCache = getCachedProfessionals();
  const hasMountedRef = useRef(false);
  const [results, setResults] = useState<Member[]>(() => initialCache ?? []);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(() => initialCache === null);
  const [loadingMore, setLoadingMore] = useState(false);

  // What's typed right now vs. what's been sent to the server (debounced, so
  // typing doesn't fire a request per keystroke).
  const [text, setText] = useState(EMPTY_TEXT);
  const [applied, setApplied] = useState(EMPTY_TEXT);
  // Home's "Find a mentor" and "Get a referral" cards link here with these on.
  const [mentoringOnly, setMentoringOnly] = useState(() => params.get('mentoring') === '1');
  const [referralsOnly, setReferralsOnly] = useState(() => params.get('referrals') === '1');

  // Bumped on every new search so a slow "load more" from an old search can't
  // append its results to a newer one.
  const searchId = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      // Keep the same object when nothing changed, or the search effect
      // below re-runs and the grid flashes for no reason.
      setApplied(prev =>
        prev.university === text.university && prev.industry === text.industry && prev.city === text.city ? prev : text
      );
    }, 300);
    return () => window.clearTimeout(timer);
  }, [text]);

  const filters = { ...applied, search, mentoringAvailable: mentoringOnly, referralsAvailable: referralsOnly };

  useEffect(() => {
    const id = ++searchId.current;
    const isDefaultQuery = !search && !applied.university && !applied.industry && !applied.city && !mentoringOnly && !referralsOnly;
    // Only the very first run, and only when it's the exact cached query, can
    // skip the loading state. A real search still shows it.
    const skipLoadingFlash = !hasMountedRef.current && isDefaultQuery && initialCache !== null;
    hasMountedRef.current = true;
    if (!skipLoadingFlash) setLoading(true);
    loadProfessionals(filters)
      .then(res => {
        if (searchId.current !== id) return;
        setResults(res.members);
        setHasMore(res.hasMore);
        setPage(1);
      })
      .catch(() => {
        if (searchId.current === id) setResults([]);
      })
      .finally(() => {
        if (searchId.current === id) setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, applied, mentoringOnly, referralsOnly]);

  async function loadMore() {
    const id = searchId.current;
    setLoadingMore(true);
    try {
      const res = await loadProfessionals(filters, page + 1);
      if (searchId.current !== id) return;
      setResults(prev => [...prev, ...res.members]);
      setHasMore(res.hasMore);
      setPage(p => p + 1);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not load more people. Try again.', 'error');
    } finally {
      setLoadingMore(false);
    }
  }

  function resetFilters() {
    setText(EMPTY_TEXT);
    setApplied(EMPTY_TEXT);
    setMentoringOnly(false);
    setReferralsOnly(false);
    if (search) router.replace('/portal/discover');
  }

  const hasFilters = Boolean(search || text.university || text.industry || text.city || mentoringOnly || referralsOnly);

  return (
    <>
      <div className="portal-page-head">
        <h1>Discover</h1>
        <p>Find UPSA members open to mentoring or referrals, and connect with them directly.</p>
      </div>

      <div className="p-card filter-bar">
        <MemberSearch className="filter-search" />
        <label className="filter-toggle">
          <input type="checkbox" checked={mentoringOnly} onChange={e => setMentoringOnly(e.target.checked)} /> Open to mentoring
        </label>
        <label className="filter-toggle">
          <input type="checkbox" checked={referralsOnly} onChange={e => setReferralsOnly(e.target.checked)} /> Open to referrals
        </label>
        <input
          className="filter-input"
          aria-label="University"
          placeholder="University"
          value={text.university}
          onChange={e => setText(t => ({ ...t, university: e.target.value }))}
        />
        <input
          className="filter-input"
          aria-label="Industry"
          placeholder="Industry"
          value={text.industry}
          onChange={e => setText(t => ({ ...t, industry: e.target.value }))}
        />
        <input
          className="filter-input"
          aria-label="City"
          placeholder="City"
          value={text.city}
          onChange={e => setText(t => ({ ...t, city: e.target.value }))}
        />
      </div>

      <p className="filter-count">
        <span>
          {loading
            ? 'Searching…'
            : `${results.length}${hasMore ? '+' : ''} member${results.length === 1 && !hasMore ? '' : 's'}${search ? ` for “${search}”` : ''}`}
        </span>
        {hasFilters && <button className="text-link" onClick={resetFilters}>Clear filters</button>}
      </p>

      {loading && results.length === 0 ? (
        <div className="member-grid">
          {Array.from({ length: 8 }).map((_, i) => <CardSkeleton key={i} />)}
        </div>
      ) : results.length === 0 ? (
        <div className="empty-state">
          <SearchX className="empty-state-icon" aria-hidden="true" />
          <span>No one matches that yet. Try clearing a filter.</span>
        </div>
      ) : (
        // Re-searching keeps the current cards on screen and dims them
        // instead of swapping to the skeleton grid and back.
        <div style={{ opacity: loading ? 0.5 : 1, transition: 'opacity .15s', pointerEvents: loading ? 'none' : undefined }}>
          <div className="member-grid">
            {results.map(pro => (
              <MemberCard key={pro.id} member={pro} />
            ))}
          </div>
          {hasMore && (
            <p style={{ textAlign: 'center', marginTop: 16 }}>
              <button className="btn-outline" onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? 'Loading…' : 'Load more'}
              </button>
            </p>
          )}
        </div>
      )}
    </>
  );
}

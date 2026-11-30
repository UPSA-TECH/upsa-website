'use client';

import { useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Search } from 'lucide-react';

// Searching from anywhere lands on Discover with the term in the URL, which
// is where Discover reads it from.
export default function MemberSearch({ className }: { className: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const urlTerm = pathname === '/portal/discover' ? params.get('search') ?? '' : '';
  const [term, setTerm] = useState(urlTerm);
  const [seenUrlTerm, setSeenUrlTerm] = useState(urlTerm);
  if (urlTerm !== seenUrlTerm) {
    setSeenUrlTerm(urlTerm);
    setTerm(urlTerm);
  }

  return (
    <form
      className={className}
      role="search"
      onSubmit={e => {
        e.preventDefault();
        const q = term.trim();
        router.push(q ? `/portal/discover?search=${encodeURIComponent(q)}` : '/portal/discover');
      }}
    >
      <Search size={15} aria-hidden="true" />
      <input
        type="search"
        aria-label="Search members"
        placeholder="Search members"
        value={term}
        onChange={e => setTerm(e.target.value)}
        maxLength={80}
      />
    </form>
  );
}

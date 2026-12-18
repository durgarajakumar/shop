'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';

export default function MessagingRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/people');
  }, [router]);

  return (
    <AppShell title="Redirecting..." subtitle="Moving to Customer & Staff Details">
      <div className="py-16 text-center text-sm text-slate-500">
        Redirecting to Customer &amp; Staff Details...
      </div>
    </AppShell>
  );
}

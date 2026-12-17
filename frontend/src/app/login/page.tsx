'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Store, ShieldCheck, Lock, Mail } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { Button, Card, Input } from '@/components/ui';

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('admin@glorrybibbles.com');
  const [password, setPassword] = useState('Admin@123');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      if (user.role === 'AUDITOR') router.replace('/reports');
      else router.replace('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail: string, demoPassword: string) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-[#0F172A] text-white flex items-center justify-center mx-auto shadow-md">
            <Store className="w-7 h-7 text-[#0D9488]" />
          </div>
          <h1 className="text-2xl font-bold text-[#0F172A]">Glorry Bibbles</h1>
          <p className="text-sm text-slate-500">
            Shop Management System &bull; Admin &amp; Smart POS
          </p>
        </div>

        <Card className="p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0D9488] uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4" />
              <span>Role-Based JWT Sign In</span>
            </div>

            {error && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            )}

            <div className="relative">
              <Input
                label="Email Address"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@glorrybibbles.com"
              />
            </div>

            <div>
              <Input
                label="Password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
              />
            </div>

            <Button type="submit" className="w-full" size="lg" disabled={submitting}>
              <Lock className="w-4 h-4" />
              <span>{submitting ? 'Signing in...' : 'Sign In to Workspace'}</span>
            </Button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-100">
            <p className="text-[11px] font-medium text-slate-500 mb-2">Quick Demo Role Login:</p>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => fillDemo('admin@glorrybibbles.com', 'Admin@123')}
                className="text-xs px-2 py-1.5 rounded-lg border border-slate-200 hover:border-[#0D9488] hover:bg-teal-50 text-[#0F172A] font-medium"
              >
                Admin
              </button>
              <button
                type="button"
                onClick={() => fillDemo('staff@glorrybibbles.com', 'Staff@123')}
                className="text-xs px-2 py-1.5 rounded-lg border border-slate-200 hover:border-[#0D9488] hover:bg-teal-50 text-[#0F172A] font-medium"
              >
                Staff POS
              </button>
              <button
                type="button"
                onClick={() => fillDemo('auditor@glorrybibbles.com', 'Auditor@123')}
                className="text-xs px-2 py-1.5 rounded-lg border border-slate-200 hover:border-[#0D9488] hover:bg-teal-50 text-[#0F172A] font-medium"
              >
                Auditor
              </button>
            </div>
          </div>
        </Card>

        <p className="text-center text-xs text-slate-400 flex items-center justify-center gap-1">
          <Mail className="w-3.5 h-3.5" />
          <span>Powered by Next.js, NestJS, MongoDB Atlas &amp; Cloudinary</span>
        </p>
      </div>
    </div>
  );
}

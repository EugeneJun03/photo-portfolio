'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Session } from '@supabase/supabase-js';
import {
  ArrowLeft,
  Images,
  Layers,
  Loader2,
  Lock,
  LogOut,
  Sparkles,
  Upload,
  UserRound,
} from 'lucide-react';
import HeroDeckManager from '@/components/admin/HeroDeckManager';
import PhotoManager from '@/components/admin/PhotoManager';
import PhotoUploader from '@/components/admin/PhotoUploader';
import ProfileEditor from '@/components/admin/ProfileEditor';
import SeriesManager from '@/components/admin/SeriesManager';
import { supabase } from '@/lib/supabase';

type AdminTab = 'upload' | 'manage' | 'series' | 'hero' | 'profile';

export default function AdminPage() {
  const [session, setSession] = useState(null as Session | null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState('upload' as AdminTab);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState(null as string | null);
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    let ignore = false;

    supabase.auth.getSession().then(({ data }) => {
      if (ignore) return;
      setSession(data.session);
      setCheckingAuth(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => {
      ignore = true;
      subscription.unsubscribe();
    };
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setSigningIn(true);
    setAuthError(null);

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    setSigningIn(false);
    if (error) {
      setAuthError('이메일 또는 비밀번호가 올바르지 않습니다.');
      return;
    }
    setPassword('');
  }

  async function handleLogout() {
    await supabase.auth.signOut();
  }

  if (checkingAuth) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-neutral-950 text-neutral-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </main>
    );
  }

  if (!session) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-neutral-950 px-4 text-neutral-100">
        <div className="w-full max-w-sm rounded-2xl border border-neutral-800 bg-neutral-900/70 p-6">
          <div className="mb-6 flex items-center gap-2.5">
            <Lock className="h-5 w-5 text-neutral-300" />
            <div>
              <h1 className="text-lg font-semibold">Admin Login</h1>
              <p className="text-xs text-neutral-400">
                포트폴리오 관리는 관리자 계정만 가능합니다.
              </p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs text-neutral-400">
                이메일
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com"
                className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100 focus:border-neutral-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-neutral-400">
                비밀번호
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100 focus:border-neutral-500 focus:outline-none"
              />
            </div>

            {authError && <p className="text-xs text-red-400">{authError}</p>}

            <button
              type="submit"
              disabled={signingIn}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-neutral-950 transition hover:bg-neutral-200 disabled:opacity-50"
            >
              {signingIn && <Loader2 className="h-4 w-4 animate-spin" />}
              로그인
            </button>
          </form>

          <Link
            href="/"
            className="mt-5 inline-flex items-center gap-1.5 text-xs text-neutral-400 transition hover:text-neutral-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            갤러리로 돌아가기
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-neutral-950 px-4 py-8 text-neutral-100 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-800 pb-5">
          <div>
            <Link
              href="/"
              className="mb-2 inline-flex items-center gap-1.5 text-xs text-neutral-400 transition hover:text-neutral-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              갤러리로 돌아가기
            </Link>
            <h1 className="text-2xl font-semibold tracking-tight">
              Portfolio Studio
            </h1>
            <p className="mt-0.5 text-xs text-neutral-400">
              {session.user.email} 로그인됨
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap rounded-xl border border-neutral-800 bg-neutral-900 p-1">
              <button
                type="button"
                onClick={() => setActiveTab('upload')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  activeTab === 'upload'
                    ? 'bg-white text-neutral-950'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                사진 업로드
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('manage')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  activeTab === 'manage'
                    ? 'bg-white text-neutral-950'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <Images className="h-3.5 w-3.5" />
                사진 관리
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('series')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  activeTab === 'series'
                    ? 'bg-white text-neutral-950'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                연작 관리
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('hero')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  activeTab === 'hero'
                    ? 'bg-white text-neutral-950'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                히어로 카드덱
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  activeTab === 'profile'
                    ? 'bg-white text-neutral-950'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <UserRound className="h-3.5 w-3.5" />
                소개 편집
              </button>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-xs text-neutral-300 transition hover:bg-neutral-800 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              로그아웃
            </button>
          </div>
        </header>

        {activeTab === 'upload' && <PhotoUploader />}
        {activeTab === 'manage' && <PhotoManager />}
        {activeTab === 'series' && <SeriesManager />}
        {activeTab === 'hero' && <HeroDeckManager />}
        {activeTab === 'profile' && <ProfileEditor />}
      </div>
    </main>
  );
}
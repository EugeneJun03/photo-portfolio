'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Loader2,
  UserRound,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';

interface ProfileFormState {
  name: string;
  role: string;
  location: string;
  headline: string;
  bio: string;
  instagram_handle: string;
  instagram_url: string;
  email: string;
}

const INITIAL_FORM: ProfileFormState = {
  name: 'Eugene',
  role: 'Photographer & Visual Archivist',
  location: 'Busan, South Korea',
  headline: '프레임의 제약 없이, 빛과 시선을 있는 그대로 기록합니다.',
  bio: 'SNS의 정해진 비율에 맞추기 위해 잘려 나가는 여백과 원래의 구도를 온전히 남기고 싶어 이 아카이브를 만들었습니다.\n\n거리의 스냅, 계절의 빛, 여행 중 마주친 고요한 장면들을 카메라와 렌즈의 기록과 함께 차곡차곡 정리하고 있습니다.',
  instagram_handle: '@your_instagram_id',
  instagram_url: 'https://instagram.com/your_instagram_id',
  email: 'hello@example.com',
};

export default function ProfileEditor() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState(null as string | null);
  const [errorMessage, setErrorMessage] = useState(null as string | null);

  useEffect(() => {
    let ignore = false;

    async function loadProfile() {
      setLoading(true);
      const { data, error } = await supabase
        .from('site_profile')
        .select('*')
        .eq('id', 1)
        .maybeSingle();

      if (ignore) return;

      if (error) {
        setErrorMessage(
          `소개 정보를 불러오지 못했습니다: ${error.message} (Supabase에서 site_profile SQL을 먼저 실행해 주세요.)`
        );
      } else if (data) {
        setForm({
          name: data.name ?? '',
          role: data.role ?? '',
          location: data.location ?? '',
          headline: data.headline ?? '',
          bio: data.bio ?? '',
          instagram_handle: data.instagram_handle ?? '',
          instagram_url: data.instagram_url ?? '',
          email: data.email ?? '',
        });
      }

      setLoading(false);
    }

    void loadProfile();
    return () => {
      ignore = true;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedMessage(null);
    setErrorMessage(null);

    const handleTrimmed = form.instagram_handle.trim();
    const cleanId = handleTrimmed.replace(/^@/, '');
    const autoInstaUrl =
      form.instagram_url.trim() ||
      (cleanId ? `https://instagram.com/${cleanId}` : '');

    const { error } = await supabase.from('site_profile').upsert(
      {
        id: 1,
        name: form.name.trim() || 'Photographer',
        role: form.role.trim(),
        location: form.location.trim(),
        headline: form.headline.trim(),
        bio: form.bio.trim(),
        instagram_handle: handleTrimmed,
        instagram_url: autoInstaUrl,
        email: form.email.trim(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );

    setSaving(false);

    if (error) {
      setErrorMessage(`저장에 실패했습니다: ${error.message}`);
      return;
    }

    setForm((prev) => ({ ...prev, instagram_url: autoInstaUrl }));
    setSavedMessage('소개 페이지 내용이 저장되어 /about에 즉시 반영되었습니다.');
  }

  const inputClass =
    'w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-100 placeholder:text-neutral-500 focus:border-neutral-500 focus:outline-none';
  const labelClass = 'mb-1.5 block text-xs font-medium text-neutral-400';

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-neutral-400">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto max-w-3xl space-y-6 rounded-2xl border border-neutral-800 bg-neutral-900/50 p-5 sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 pb-4">
        <div className="flex items-center gap-2.5">
          <UserRound className="h-5 w-5 text-neutral-300" />
          <div>
            <h2 className="text-base font-semibold text-white">
              소개 페이지(/about) 편집
            </h2>
            <p className="text-xs text-neutral-400">
              저장 즉시 웹사이트의 About 페이지에 반영됩니다.
            </p>
          </div>
        </div>

        <Link
          href="/about"
          target="_blank"
          className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 px-3 py-1.5 text-xs text-neutral-300 transition hover:bg-neutral-800 hover:text-white"
        >
          About 페이지 열기
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {errorMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-red-900/70 bg-red-950/50 px-4 py-3 text-sm text-red-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {savedMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-900/60 bg-emerald-950/40 px-4 py-3 text-xs text-emerald-300">
          <Check className="h-4 w-4 shrink-0" />
          <span>{savedMessage}</span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className={labelClass}>이름 / 활동명</label>
          <input
            type="text"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="예: Eugene"
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>직함 / 한 줄 소개</label>
          <input
            type="text"
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value })}
            placeholder="예: Photographer & Visual Archivist"
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>활동 지역</label>
          <input
            type="text"
            value={form.location}
            onChange={(e) => setForm({ ...form, location: e.target.value })}
            placeholder="예: Busan, South Korea"
            className={inputClass}
          />
        </div>
      </div>

      <div>
        <label className={labelClass}>대표 헤드라인 문구</label>
        <input
          type="text"
          value={form.headline}
          onChange={(e) => setForm({ ...form, headline: e.target.value })}
          placeholder="예: 프레임의 제약 없이, 빛과 시선을 있는 그대로 기록합니다."
          className={inputClass}
        />
      </div>

      <div>
        <label className={labelClass}>
          본문 소개글 (엔터 줄바꿈으로 문단이 나뉩니다)
        </label>
        <textarea
          rows={6}
          value={form.bio}
          onChange={(e) => setForm({ ...form, bio: e.target.value })}
          placeholder="포트폴리오 소개글을 자유롭게 작성하세요."
          className={inputClass}
        />
      </div>

      <div className="grid gap-4 border-t border-neutral-800 pt-5 sm:grid-cols-3">
        <div>
          <label className={labelClass}>인스타그램 아이디 (비우면 버튼 숨김)</label>
          <input
            type="text"
            value={form.instagram_handle}
            onChange={(e) =>
              setForm({ ...form, instagram_handle: e.target.value })
            }
            placeholder="예: @eugene.archive"
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>인스타그램 링크 URL (선택)</label>
          <input
            type="text"
            value={form.instagram_url}
            onChange={(e) =>
              setForm({ ...form, instagram_url: e.target.value })
            }
            placeholder="비워두면 아이디 기준으로 자동 생성"
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>이메일 (비우면 버튼 숨김)</label>
          <input
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="예: hello@example.com"
            className={inputClass}
          />
        </div>
      </div>

      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-xs font-semibold text-neutral-950 transition hover:bg-neutral-200 disabled:opacity-50"
        >
          {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          소개 페이지 저장하기
        </button>
      </div>
    </form>
  );
}
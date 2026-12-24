'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowUpRight,
  Camera,
  Check,
  Globe,
  Loader2,
  Move,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  UserRound,
  ZoomIn,
} from 'lucide-react';
import { getOptimizedImageUrl, uploadToCloudinary } from '@/lib/cloudinary';
import { supabase } from '@/lib/supabase';
import { translateFieldsToEnglish } from '@/lib/translateClient';

const AVATAR_EXPORT_SIZE = 640;

interface ProfileFormState {
  brand_title: string;
  brand_subtitle: string;
  avatar_url: string;
  name: string;
  name_en: string;
  role: string;
  role_en: string;
  location: string;
  location_en: string;
  headline: string;
  headline_en: string;
  bio: string;
  bio_en: string;
  instagram_handle: string;
  instagram_url: string;
  email: string;
}

const INITIAL_FORM: ProfileFormState = {
  brand_title: 'EUGENE',
  brand_subtitle: 'ARCHIVE',
  avatar_url: '',
  name: 'Eugene',
  name_en: 'Eugene',
  role: 'Photographer & Visual Archivist',
  role_en: 'Photographer & Visual Archivist',
  location: 'Busan, South Korea',
  location_en: 'Busan, South Korea',
  headline: '프레임의 제약 없이, 빛과 시선을 있는 그대로 기록합니다.',
  headline_en: '',
  bio: 'SNS의 정해진 비율에 맞추기 위해 잘려 나가는 여백과 원래의 구도를 온전히 남기고 싶어 이 아카이브를 만들었습니다.\n\n거리의 스냅, 계절의 빛, 여행 중 마주친 고요한 장면들을 카메라와 렌즈의 기록과 함께 차곡차곡 정리하고 있습니다.',
  bio_en: '',
  instagram_handle: '@your_instagram_id',
  instagram_url: 'https://instagram.com/your_instagram_id',
  email: 'hello@example.com',
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function exportCanvasToJpeg(canvas: HTMLCanvasElement) {
  return new Promise((resolve: (blob: Blob) => void, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('원형 프로필 이미지를 생성하지 못했습니다.'));
        }
      },
      'image/jpeg',
      0.92
    );
  });
}

export default function ProfileEditor() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [savedMessage, setSavedMessage] = useState(null as string | null);
  const [errorMessage, setErrorMessage] = useState(null as string | null);

  const fileInputRef = useRef(null as HTMLInputElement | null);
  const canvasRef = useRef(null as HTMLCanvasElement | null);
  const [sourceImage, setSourceImage] = useState(
    null as HTMLImageElement | null
  );
  const [avatarZoom, setAvatarZoom] = useState(1);
  const [avatarOffset, setAvatarOffset] = useState({ x: 0, y: 0 });
  const [isDraggingCanvas, setIsDraggingCanvas] = useState(false);
  const [isDropHover, setIsDropHover] = useState(false);

  const dragRef = useRef({
    active: false,
    startClientX: 0,
    startClientY: 0,
    startOffsetX: 0,
    startOffsetY: 0,
    previewWidth: 160,
  });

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
        setErrorMessage(`소개 정보를 불러오지 못했습니다: ${error.message}`);
      } else if (data) {
        const hasSubtitle = Object.prototype.hasOwnProperty.call(
          data,
          'brand_subtitle'
        );
        setForm({
          brand_title:
            String(data.brand_title ?? data.name ?? 'EUGENE').trim() ||
            'EUGENE',
          brand_subtitle: hasSubtitle
            ? String(data.brand_subtitle ?? '')
            : 'ARCHIVE',
          avatar_url: String(data.avatar_url ?? ''),
          name: data.name ?? '',
          name_en: data.name_en ?? '',
          role: data.role ?? '',
          role_en: data.role_en ?? '',
          location: data.location ?? '',
          location_en: data.location_en ?? '',
          headline: data.headline ?? '',
          headline_en: data.headline_en ?? '',
          bio: data.bio ?? '',
          bio_en: data.bio_en ?? '',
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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sourceImage) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = AVATAR_EXPORT_SIZE;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#141414';
    ctx.fillRect(0, 0, size, size);

    const imgW = sourceImage.naturalWidth || 1;
    const imgH = sourceImage.naturalHeight || 1;
    const baseScale = Math.max(size / imgW, size / imgH);
    const drawW = imgW * baseScale * avatarZoom;
    const drawH = imgH * baseScale * avatarZoom;

    const maxOffsetX = Math.max(0, (drawW - size) / 2);
    const maxOffsetY = Math.max(0, (drawH - size) / 2);
    const clampedX = clamp(avatarOffset.x, -maxOffsetX, maxOffsetX);
    const clampedY = clamp(avatarOffset.y, -maxOffsetY, maxOffsetY);

    const drawX = (size - drawW) / 2 + clampedX;
    const drawY = (size - drawH) / 2 + clampedY;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sourceImage, drawX, drawY, drawW, drawH);
  }, [sourceImage, avatarZoom, avatarOffset]);

  function handleSelectAvatarFile(file: File) {
    if (!file.type.startsWith('image/')) {
      setErrorMessage('이미지 파일만 프로필 사진으로 사용할 수 있습니다.');
      return;
    }

    setErrorMessage(null);
    setSavedMessage(null);

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      setSourceImage(img);
      setAvatarZoom(1);
      setAvatarOffset({ x: 0, y: 0 });
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setErrorMessage('선택한 이미지를 읽지 못했습니다.');
    };

    img.src = objectUrl;
  }

  function handleZoomChange(nextZoom: number) {
    setAvatarZoom(nextZoom);
    if (!sourceImage) return;

    const size = AVATAR_EXPORT_SIZE;
    const imgW = sourceImage.naturalWidth || 1;
    const imgH = sourceImage.naturalHeight || 1;
    const baseScale = Math.max(size / imgW, size / imgH);
    const drawW = imgW * baseScale * nextZoom;
    const drawH = imgH * baseScale * nextZoom;
    const maxX = Math.max(0, (drawW - size) / 2);
    const maxY = Math.max(0, (drawH - size) / 2);

    setAvatarOffset((prev) => ({
      x: clamp(prev.x, -maxX, maxX),
      y: clamp(prev.y, -maxY, maxY),
    }));
  }

  function handleCanvasPointerDown(e: React.PointerEvent) {
    if (!sourceImage) return;
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const rect = target.getBoundingClientRect();

    dragRef.current = {
      active: true,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startOffsetX: avatarOffset.x,
      startOffsetY: avatarOffset.y,
      previewWidth: rect.width || 160,
    };
    setIsDraggingCanvas(true);
  }

  function handleCanvasPointerMove(e: React.PointerEvent) {
    if (!dragRef.current.active || !sourceImage) return;

    const {
      startClientX,
      startClientY,
      startOffsetX,
      startOffsetY,
      previewWidth,
    } = dragRef.current;

    const scaleRatio = AVATAR_EXPORT_SIZE / previewWidth;
    const dx = (e.clientX - startClientX) * scaleRatio;
    const dy = (e.clientY - startClientY) * scaleRatio;

    const size = AVATAR_EXPORT_SIZE;
    const imgW = sourceImage.naturalWidth || 1;
    const imgH = sourceImage.naturalHeight || 1;
    const baseScale = Math.max(size / imgW, size / imgH);
    const drawW = imgW * baseScale * avatarZoom;
    const drawH = imgH * baseScale * avatarZoom;

    const maxX = Math.max(0, (drawW - size) / 2);
    const maxY = Math.max(0, (drawH - size) / 2);

    setAvatarOffset({
      x: clamp(startOffsetX + dx, -maxX, maxX),
      y: clamp(startOffsetY + dy, -maxY, maxY),
    });
  }

  function handleCanvasPointerUp() {
    dragRef.current.active = false;
    setIsDraggingCanvas(false);
  }

  function handleClearAvatar() {
    setSourceImage(null);
    setAvatarZoom(1);
    setAvatarOffset({ x: 0, y: 0 });
    setForm((prev) => ({ ...prev, avatar_url: '' }));
    setSavedMessage(null);
  }

  async function handleAutoTranslateProfile() {
    setTranslating(true);
    setErrorMessage(null);
    setSavedMessage(null);

    try {
      const translated = await translateFieldsToEnglish({
        name: form.name,
        role: form.role,
        location: form.location,
        headline: form.headline,
        bio: form.bio,
      });

      setForm((prev) => ({
        ...prev,
        name_en: translated.name || prev.name_en,
        role_en: translated.role || prev.role_en,
        location_en: translated.location || prev.location_en,
        headline_en: translated.headline || prev.headline_en,
        bio_en: translated.bio || prev.bio_en,
      }));
      setSavedMessage(
        '영문 소개 초안이 채워졌습니다. 표현을 확인한 뒤 하단의 저장하기를 눌러주세요.'
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : '자동 번역에 실패했습니다.'
      );
    } finally {
      setTranslating(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedMessage(null);
    setErrorMessage(null);

    try {
      let finalAvatarUrl = form.avatar_url.trim();

      if (sourceImage && canvasRef.current) {
        const blob = await exportCanvasToJpeg(canvasRef.current);
        const avatarFile = new File(
          [blob],
          `profile-avatar-${Date.now()}.jpg`,
          { type: 'image/jpeg' }
        );
        const uploaded = await uploadToCloudinary(avatarFile);
        finalAvatarUrl = uploaded.image_url;
      }

      const handleTrimmed = form.instagram_handle.trim();
      const cleanId = handleTrimmed.replace(/^@/, '');
      const autoInstaUrl =
        form.instagram_url.trim() ||
        (cleanId ? `https://instagram.com/${cleanId}` : '');

      const cleanBrandTitle =
        form.brand_title.trim() || form.name.trim().toUpperCase() || 'EUGENE';
      const cleanBrandSubtitle = form.brand_subtitle.trim();

      const { error } = await supabase.from('site_profile').upsert(
        {
          id: 1,
          brand_title: cleanBrandTitle,
          brand_subtitle: cleanBrandSubtitle,
          avatar_url: finalAvatarUrl || null,
          name: form.name.trim() || 'Photographer',
          name_en: form.name_en.trim() || null,
          role: form.role.trim(),
          role_en: form.role_en.trim() || null,
          location: form.location.trim(),
          location_en: form.location_en.trim() || null,
          headline: form.headline.trim(),
          headline_en: form.headline_en.trim() || null,
          bio: form.bio.trim(),
          bio_en: form.bio_en.trim() || null,
          instagram_handle: handleTrimmed,
          instagram_url: autoInstaUrl,
          email: form.email.trim(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );

      if (error) {
        throw new Error(error.message);
      }

      setSourceImage(null);
      setForm((prev) => ({
        ...prev,
        brand_title: cleanBrandTitle,
        brand_subtitle: cleanBrandSubtitle,
        avatar_url: finalAvatarUrl,
        instagram_url: autoInstaUrl,
      }));
      window.dispatchEvent(new Event('site-profile-updated'));
      setSavedMessage(
        '한글/영문 소개 정보와 로고, 프로필 사진이 모두 저장되었습니다.'
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : '알 수 없는 오류가 발생했습니다.';
      setErrorMessage(
        `저장에 실패했습니다: ${msg} (영문 컬럼 추가 SQL을 실행했는지 확인해 주세요.)`
      );
    } finally {
      setSaving(false);
    }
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
              브랜드 로고 & 소개 페이지(/about) 한·영 편집
            </h2>
            <p className="text-xs text-neutral-400">
              상단 로고, 원형 인스타 프로필, 한국어·영어 작가 소개를 한곳에서 관리합니다.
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

      {/* 1) 상단 뷰파인더 로고 문구 편집 */}
      <section className="space-y-4 rounded-xl border border-neutral-800 bg-neutral-950/60 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-semibold tracking-wider text-neutral-200 uppercase">
              상단 헤더 뷰파인더 로고 설정
            </h3>
            <p className="mt-0.5 text-[11px] text-neutral-400">
              원래 영문인 브랜드 로고는 한국어/영어 모드 공통으로 유지됩니다.
            </p>
          </div>

          <div className="inline-flex items-center gap-2.5 rounded-lg border border-neutral-800 bg-neutral-900 px-3.5 py-2">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="h-4 w-4 text-neutral-100"
            >
              <path
                d="M3 8.5V3H8.5M15.5 3H21V8.5M3 15.5V21H8.5M15.5 21H21V15.5"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="square"
              />
              <circle cx="12" cy="12" r="1.6" fill="currentColor" />
            </svg>
            <span className="inline-flex items-baseline gap-1.5">
              <span className="text-xs font-semibold tracking-[0.22em] text-white uppercase">
                {form.brand_title.trim() || 'EUGENE'}
              </span>
              {form.brand_subtitle.trim() && (
                <>
                  <span className="font-mono text-[11px] text-neutral-500">
                    /
                  </span>
                  <span className="font-mono text-[10px] tracking-[0.2em] text-neutral-400 uppercase">
                    {form.brand_subtitle.trim()}
                  </span>
                </>
              )}
            </span>
          </div>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label className={labelClass}>메인 로고명</label>
            <input
              type="text"
              value={form.brand_title}
              onChange={(e) =>
                setForm({ ...form, brand_title: e.target.value })
              }
              placeholder="예: EUGENE"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>서브 문구 (선택)</label>
            <input
              type="text"
              value={form.brand_subtitle}
              onChange={(e) =>
                setForm({ ...form, brand_subtitle: e.target.value })
              }
              placeholder="예: ARCHIVE"
              className={inputClass}
            />
          </div>
        </div>
      </section>

      {/* 2) 인스타그램 원형 프로필 편집기 */}
      <section className="space-y-4 rounded-xl border border-neutral-800 bg-neutral-950/60 p-4 sm:p-5">
        <div>
          <h3 className="text-xs font-semibold tracking-wider text-neutral-200 uppercase">
            인스타그램 프로필 사진 (원형 캔버스)
          </h3>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              handleSelectAvatarFile(file);
              e.target.value = '';
            }
          }}
          className="hidden"
        />

        <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDropHover(true);
            }}
            onDragLeave={() => setIsDropHover(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDropHover(false);
              const file = e.dataTransfer.files?.[0];
              if (file) handleSelectAvatarFile(file);
            }}
            className={`relative flex h-40 w-40 shrink-0 items-center justify-center rounded-full border-2 p-1.5 transition ${
              isDropHover
                ? 'border-white bg-neutral-800/80'
                : sourceImage
                ? 'border-neutral-500 bg-neutral-900'
                : 'border-dashed border-neutral-700 bg-neutral-900/60 hover:border-neutral-500'
            }`}
          >
            {sourceImage ? (
              <div className="relative h-full w-full overflow-hidden rounded-full">
                <canvas
                  ref={canvasRef}
                  width={AVATAR_EXPORT_SIZE}
                  height={AVATAR_EXPORT_SIZE}
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={handleCanvasPointerUp}
                  onPointerCancel={handleCanvasPointerUp}
                  className="h-full w-full cursor-grab touch-none rounded-full object-cover select-none active:cursor-grabbing"
                />
                <div
                  className={`pointer-events-none absolute inset-0 flex items-center justify-center transition-opacity ${
                    isDraggingCanvas ? 'opacity-100' : 'opacity-0'
                  }`}
                >
                  <div className="h-full w-px bg-white/35" />
                  <div className="absolute h-px w-full bg-white/35" />
                </div>
              </div>
            ) : form.avatar_url ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="group relative h-full w-full overflow-hidden rounded-full"
              >
                <img
                  src={getOptimizedImageUrl(form.avatar_url, 400)}
                  alt="현재 프로필 사진"
                  className="h-full w-full object-cover transition group-hover:scale-105"
                />
                <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-[11px] font-medium text-white opacity-0 transition group-hover:opacity-100">
                  사진 변경
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-full w-full flex-col items-center justify-center gap-1.5 rounded-full text-center text-neutral-400 transition hover:text-neutral-200"
              >
                <Camera className="h-5 w-5" />
                <span className="px-3 text-[11px] leading-tight">
                  클릭 또는 드래그해
                  <br />
                  사진 올리기
                </span>
              </button>
            )}
          </div>

          <div className="w-full flex-1 space-y-3">
            {sourceImage ? (
              <>
                <p className="inline-flex items-center gap-1.5 text-xs text-emerald-300">
                  <Move className="h-3.5 w-3.5" />
                  원형 캔버스 안의 사진을 드래그해 위치를 맞추세요.
                </p>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs text-neutral-400">
                    <span className="inline-flex items-center gap-1">
                      <ZoomIn className="h-3.5 w-3.5" />
                      확대 배율
                    </span>
                    <span className="font-mono text-neutral-200">
                      {avatarZoom.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="3"
                    step="0.02"
                    value={avatarZoom}
                    onChange={(e) => handleZoomChange(Number(e.target.value))}
                    className="w-full accent-white"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAvatarZoom(1);
                      setAvatarOffset({ x: 0, y: 0 });
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 px-3 py-1.5 text-xs text-neutral-300 transition hover:bg-neutral-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    초기화
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 px-3 py-1.5 text-xs text-neutral-300 transition hover:bg-neutral-800"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    다른 사진
                  </button>
                  <button
                    type="button"
                    onClick={handleClearAvatar}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-1.5 text-xs text-red-300 transition hover:bg-red-950/60"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    제거
                  </button>
                </div>
              </>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-medium text-neutral-200 transition hover:bg-neutral-800"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {form.avatar_url ? '프로필 사진 변경' : '프로필 사진 선택'}
                </button>
                {form.avatar_url && (
                  <button
                    type="button"
                    onClick={handleClearAvatar}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-2 text-xs text-red-300 transition hover:bg-red-950/60"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    사진 제거
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 3) 기본 한국어 소개 정보 (KO 디폴트) */}
      <section className="space-y-4">
        <h3 className="text-xs font-semibold tracking-wider text-neutral-200 uppercase">
          한국어 기본 소개 (KO · Default)
        </h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className={labelClass}>이름 / 활동명</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>직함 / 한 줄 소개</label>
            <input
              type="text"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>활동 지역</label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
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
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass}>본문 소개글</label>
          <textarea
            rows={5}
            value={form.bio}
            onChange={(e) => setForm({ ...form, bio: e.target.value })}
            className={inputClass}
          />
        </div>
      </section>

      {/* 4) 영어 버전 소개 정보 (EN · 자동 번역 지원) */}
      <section className="space-y-4 rounded-xl border border-neutral-800 bg-neutral-950/60 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider text-neutral-200 uppercase">
              <Globe className="h-3.5 w-3.5 text-sky-400" />
              English 소개 버전 (EN · 비워두면 기본값 표시)
            </h3>
            <p className="mt-0.5 text-[11px] text-neutral-400">
              상단 스위치를 EN으로 바꿨을 때 표시됩니다. 버튼 한 번으로 초벌 번역 후 다듬어 보세요.
            </p>
          </div>

          <button
            type="button"
            disabled={translating}
            onClick={() => void handleAutoTranslateProfile()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-800/70 bg-sky-950/40 px-3 py-1.5 text-xs font-medium text-sky-200 transition hover:bg-sky-950/80 disabled:opacity-50"
          >
            {translating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            한글 소개 기반으로 영문 자동 채우기
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className={labelClass}>Name (EN)</label>
            <input
              type="text"
              value={form.name_en}
              onChange={(e) => setForm({ ...form, name_en: e.target.value })}
              placeholder="예: Eugene"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Role (EN)</label>
            <input
              type="text"
              value={form.role_en}
              onChange={(e) => setForm({ ...form, role_en: e.target.value })}
              placeholder="예: Photographer & Visual Archivist"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Location (EN)</label>
            <input
              type="text"
              value={form.location_en}
              onChange={(e) =>
                setForm({ ...form, location_en: e.target.value })
              }
              placeholder="예: Busan, South Korea"
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label className={labelClass}>Headline (EN)</label>
          <input
            type="text"
            value={form.headline_en}
            onChange={(e) => setForm({ ...form, headline_en: e.target.value })}
            placeholder="English headline..."
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass}>Bio (EN)</label>
          <textarea
            rows={5}
            value={form.bio_en}
            onChange={(e) => setForm({ ...form, bio_en: e.target.value })}
            placeholder="English biography..."
            className={inputClass}
          />
        </div>
      </section>

      <div className="grid gap-4 border-t border-neutral-800 pt-5 sm:grid-cols-3">
        <div>
          <label className={labelClass}>인스타그램 아이디</label>
          <input
            type="text"
            value={form.instagram_handle}
            onChange={(e) =>
              setForm({ ...form, instagram_handle: e.target.value })
            }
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
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>이메일</label>
          <input
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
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
import { createHash } from 'crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';

interface CloudinarySignParams {
  invalidate: string;
  public_id: string;
  timestamp: string;
}

interface CloudinaryDestroyResponse {
  result?: string;
  error?: {
    message?: string;
  };
}

function signCloudinaryDestroy(
  params: CloudinarySignParams,
  apiSecret: string
): string {
  // Cloudinary 서명 규격: 파라미터 키 알파벳순 정렬 후 맨 끝에 API Secret 결합
  const serialized = `invalidate=${params.invalidate}&public_id=${params.public_id}&timestamp=${params.timestamp}${apiSecret}`;
  return createHash('sha1').update(serialized, 'utf8').digest('hex');
}

function extractFallbackPublicId(imageUrl: string): string | null {
  if (!imageUrl.includes('/upload/')) return null;
  const match = imageUrl.match(/\/upload\/(?:v\d+\/)?(.+)\.[a-zA-Z0-9]+$/);
  return match?.[1] ? match[1] : null;
}

export async function POST(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.json(
      { error: '서버에 Supabase 환경 변수가 설정되어 있지 않습니다.' },
      { status: 500 }
    );
  }

  // 1) 관리자 로그인 토큰(Bearer JWT) 검증
  const authHeader = request.headers.get('authorization') ?? '';
  const accessToken = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';

  if (!accessToken) {
    return NextResponse.json(
      { error: '관리자 인증 정보가 없습니다. 다시 로그인해 주세요.' },
      { status: 401 }
    );
  }

  const supabaseUser = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });

  const {
    data: { user },
    error: authError,
  } = await supabaseUser.auth.getUser(accessToken);

  if (authError || !user) {
    return NextResponse.json(
      { error: '로그인 세션이 만료되었거나 유효하지 않습니다. 다시 로그인해 주세요.' },
      { status: 401 }
    );
  }

  // 2) 요청 바디에서 삭제할 photoId 확인
  let photoId = '';
  try {
    const body = (await request.json()) as { photoId?: unknown };
    if (typeof body.photoId === 'string') {
      photoId = body.photoId.trim();
    }
  } catch {
    return NextResponse.json(
      { error: '잘못된 요청 형식입니다.' },
      { status: 400 }
    );
  }

  if (!photoId) {
    return NextResponse.json(
      { error: '삭제할 사진 ID가 전달되지 않았습니다.' },
      { status: 400 }
    );
  }

  // 3) Cloudinary 서버 전용 환경 변수 확인
  const cloudName =
    process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim() ||
    process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

  if (!cloudName || !apiKey || !apiSecret) {
    return NextResponse.json(
      {
        error:
          '서버에 CLOUDINARY_API_KEY 또는 CLOUDINARY_API_SECRET 환경 변수가 설정되지 않았습니다. (.env.local 및 Vercel 환경 변수를 확인해 주세요.)',
      },
      { status: 500 }
    );
  }

  // 4) DB에서 삭제 대상 사진의 public_id와 image_url 조회
  const { data: photo, error: fetchError } = await supabaseUser
    .from('photos')
    .select('id, public_id, image_url')
    .eq('id', photoId)
    .maybeSingle();

  if (fetchError) {
    return NextResponse.json(
      { error: `사진 정보를 조회하지 못했습니다: ${fetchError.message}` },
      { status: 500 }
    );
  }

  if (!photo) {
    return NextResponse.json(
      { error: '해당 사진을 찾을 수 없거나 이미 삭제되었습니다.' },
      { status: 404 }
    );
  }

  // 5) Cloudinary 원본 이미지 삭제 및 CDN 캐시 무효화 요청
  const publicId =
    (typeof photo.public_id === 'string' && photo.public_id.trim()) ||
    extractFallbackPublicId(String(photo.image_url ?? ''));

  let cloudinaryResult = 'skipped';

  if (publicId) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signParams: CloudinarySignParams = {
      invalidate: 'true',
      public_id: publicId,
      timestamp,
    };
    const signature = signCloudinaryDestroy(signParams, apiSecret);

    const formBody = new URLSearchParams({
      api_key: apiKey,
      invalidate: signParams.invalidate,
      public_id: signParams.public_id,
      signature,
      timestamp: signParams.timestamp,
    });

    let cloudinaryRes: Response;
    try {
      cloudinaryRes = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: formBody.toString(),
        }
      );
    } catch {
      return NextResponse.json(
        { error: 'Cloudinary 서버와 통신하지 못했습니다. 잠시 후 다시 시도해 주세요.' },
        { status: 502 }
      );
    }

    const cloudinaryJson = (await cloudinaryRes
      .json()
      .catch(() => null)) as CloudinaryDestroyResponse | null;

    if (!cloudinaryRes.ok || cloudinaryJson?.error) {
      const reason =
        cloudinaryJson?.error?.message ?? `HTTP ${cloudinaryRes.status}`;
      return NextResponse.json(
        { error: `Cloudinary 원본 삭제 실패: ${reason}` },
        { status: 502 }
      );
    }

    cloudinaryResult = cloudinaryJson?.result ?? 'unknown';

    // 'ok'(정상 삭제) 또는 'not found'(이미 Cloudinary에서 지워진 상태)일 때만 DB 삭제 진행
    if (cloudinaryResult !== 'ok' && cloudinaryResult !== 'not found') {
      return NextResponse.json(
        {
          error: `Cloudinary 삭제 응답이 예상과 다릅니다 (result: ${cloudinaryResult}).`,
        },
        { status: 502 }
      );
    }
  }

  // 6) 삭제되는 사진이 특정 연작의 수동 커버로 지정되어 있었다면 자동 커버 상태로 복원
  if (typeof photo.image_url === 'string' && photo.image_url.trim()) {
    await supabaseUser
      .from('series')
      .update({ cover_image_url: null })
      .eq('cover_image_url', photo.image_url);
  }

  // 7) Supabase photos 테이블에서 레코드 삭제
  const { error: deleteError } = await supabaseUser
    .from('photos')
    .delete()
    .eq('id', photoId);

  if (deleteError) {
    return NextResponse.json(
      { error: `DB 레코드 삭제 실패: ${deleteError.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    cloudinaryResult,
  });
}
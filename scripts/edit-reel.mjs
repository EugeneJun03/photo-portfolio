import { chromium } from 'playwright';
import ffmpegPath from 'ffmpeg-static';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

// ============================================================================
// 릴스 자동 후반 편집 설정 (영문 자막 · 하단 위치 · 컷 편집 · 사운드)
// ============================================================================
const EDIT_CONFIG = {
  recordingsDir: path.resolve(process.cwd(), 'recordings'),

  // 원본(36.7초)에서 빈 로딩 화면(21.25~23.35초)과 정지 구간(27.75~29.40초) 컷 편집
  segments: [
    { start: 0.0, end: 21.25 },
    { start: 23.35, end: 27.75 },
    { start: 29.4, end: 36.7 },
  ],

  // 컷 편집 후 타임라인(약 33.0초)에 맞춘 영문 캡슐 자막 (고정 장수 표기 제외)
  captions: [
    {
      start: 0.15,
      end: 3.85,
      tag: 'PERSONAL PHOTO ARCHIVE',
      title: 'No More Cropping for Social Feeds',
      sub: 'A custom-built space for every frame as shot',
      accent: '#38bdf8',
    },
    {
      start: 4.05,
      end: 7.1,
      tag: 'DARK · LIGHT & KO · EN',
      title: 'From Darkroom Mood to Daylight Gallery',
      sub: 'One-tap theme & bilingual switching',
      accent: '#fbbf24',
    },
    {
      start: 7.6,
      end: 15.8,
      tag: 'ORIGINAL ASPECT RATIO',
      title: 'Every Frame in Its True Proportions',
      sub: 'Filter by subject, year, camera & focal length',
      accent: '#34d399',
    },
    {
      start: 16.8,
      end: 25.4,
      tag: 'CURATED PHOTO SERIES',
      title: 'Visual Stories Told Through Series',
      sub: 'Paired with locations & full EXIF records',
      accent: '#a78bfa',
    },
    {
      start: 25.85,
      end: 30.0,
      tag: 'ARCHIVE STATS & GEAR',
      title: 'A Growing Archive, Logged by Gear & Lens',
      sub: 'Live focal length insights from EXIF data',
      accent: '#f472b6',
    },
    {
      start: 30.35,
      end: 32.85,
      tag: 'LENS-UGENE.VERCEL.APP',
      title: 'Explore the Full Archive — Link in Bio ↗',
      sub: 'Full-resolution photography portfolio',
      accent: '#ffffff',
    },
  ],

  // 카메라 셔터 플래시 타이밍 (컷 편집 후 시간 기준)
  flashes: [
    { t: 4.23, dur: 0.09, alpha: 0.48 },
    { t: 21.23, dur: 0.08, alpha: 0.32 },
    { t: 30.33, dur: 0.09, alpha: 0.38 },
  ],

  // 효과음 타이밍 (컷 편집 후 시간 기준)
  shutterTimes: [4.23, 21.23, 30.33],
  tapTimes: [0.65, 2.15, 5.75, 6.95, 8.85, 16.6, 25.65],

  // 자막 상단 Y 좌표 (1080x1920 기준 · 숫자를 키울수록 더 아래로 내려감, 예: 1420~1500)
  captionY: 1420,
};

async function launchHeadlessBrowser() {
  try {
    return await chromium.launch({ headless: true });
  } catch {
    return await chromium.launch({ channel: 'chrome', headless: true });
  }
}

/**
 * 최신 원본 녹화 MP4 파일 자동 탐색 (FINAL- 결과물은 제외하고 원본만 선택)
 */
function resolveInputMp4(cliArg) {
  if (cliArg) {
    const custom = path.resolve(process.cwd(), cliArg);
    if (!fs.existsSync(custom)) {
      throw new Error(`지정한 파일을 찾을 수 없습니다: ${custom}`);
    }
    return custom;
  }

  if (!fs.existsSync(EDIT_CONFIG.recordingsDir)) {
    throw new Error('recordings 폴더가 없습니다.');
  }

  const files = fs
    .readdirSync(EDIT_CONFIG.recordingsDir)
    .filter(
      (name) =>
        name.toLowerCase().endsWith('.mp4') &&
        !name.startsWith('FINAL-') &&
        !name.startsWith('_')
    )
    .map((name) => {
      const full = path.join(EDIT_CONFIG.recordingsDir, name);
      return { full, mtime: fs.statSync(full).mtimeMs };
    })
    .sort((a, b) => b.mtime - a.mtime);

  if (files.length === 0) {
    throw new Error('recordings 폴더에서 편집할 원본 .mp4 파일을 찾지 못했습니다.');
  }

  return files[0].full;
}

/**
 * ffmpeg stderr에서 원본 해상도와 재생 시간 추출
 */
function probeVideoInfo(inputPath) {
  const res = spawnSync(ffmpegPath, ['-i', inputPath], { encoding: 'utf8' });
  const info = `${res.stdout || ''}\n${res.stderr || ''}`;

  let duration = 36.7;
  const durMatch = info.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (durMatch) {
    duration =
      Number(durMatch[1]) * 3600 +
      Number(durMatch[2]) * 60 +
      parseFloat(durMatch[3]);
  }

  let width = 1080;
  let height = 1920;
  const dimMatch = info.match(/Video:.*?\s(\d{3,5})x(\d{3,5})\b/);
  if (dimMatch) {
    width = Number(dimMatch[1]);
    height = Number(dimMatch[2]);
  }

  return { width, height, duration };
}

/**
 * Playwright 고배율 녹화 시 생긴 우측·하단 회색(#808080) 여백 및 스크롤바 자동 감지
 */
function detectActiveCrop(inputPath, width, height, duration) {
  const sampleTimes = [
    Math.min(1.0, duration * 0.1),
    Math.min(5.0, duration * 0.35),
    Math.min(12.0, duration * 0.65),
  ];

  const expectedBytes = width * height * 3;
  const frames = [];

  for (const t of sampleTimes) {
    try {
      const buf = execFileSync(
        ffmpegPath,
        [
          '-v',
          'error',
          '-ss',
          t.toFixed(2),
          '-i',
          inputPath,
          '-frames:v',
          '1',
          '-f',
          'rawvideo',
          '-pix_fmt',
          'rgb24',
          'pipe:1',
        ],
        { maxBuffer: 40 * 1024 * 1024 }
      );
      if (buf.length === expectedBytes) {
        frames.push(buf);
      }
    } catch {
      // 샘플 추출 실패 시 무시
    }
  }

  if (frames.length < 2) {
    return { cropW: width, cropH: height, wasCropped: false };
  }

  const cornerIdx = ((height - 8) * width + (width - 8)) * 3;
  const bgR = frames[0][cornerIdx];
  const bgG = frames[0][cornerIdx + 1];
  const bgB = frames[0][cornerIdx + 2];

  const isGrayCorner = frames.every((f) => {
    const r = f[cornerIdx];
    const g = f[cornerIdx + 1];
    const b = f[cornerIdx + 2];
    return (
      Math.abs(r - 128) <= 14 &&
      Math.abs(g - 128) <= 14 &&
      Math.abs(b - 128) <= 14 &&
      Math.abs(r - bgR) <= 6 &&
      Math.abs(g - bgG) <= 6 &&
      Math.abs(b - bgB) <= 6
    );
  });

  if (!isGrayCorner) {
    return { cropW: width, cropH: height, wasCropped: false };
  }

  const isPadPixel = (x, y) => {
    const idx = (y * width + x) * 3;
    for (const f of frames) {
      if (
        Math.abs(f[idx] - bgR) > 8 ||
        Math.abs(f[idx + 1] - bgG) > 8 ||
        Math.abs(f[idx + 2] - bgB) > 8
      ) {
        return false;
      }
    }
    return true;
  };

  let rawW = width;
  const maxCheckY = Math.max(80, Math.floor(height * 0.3));
  for (let x = width - 1; x >= 120; x--) {
    let padHits = 0;
    const samples = 40;
    for (let s = 0; s < samples; s++) {
      const y = 8 + Math.floor(((maxCheckY - 16) * s) / samples);
      if (isPadPixel(x, y)) padHits++;
    }
    if (padHits / samples < 0.85) {
      rawW = x + 1;
      break;
    }
  }

  let rawH = height;
  const maxCheckX = Math.max(80, rawW - 24);
  for (let y = height - 1; y >= 120; y--) {
    let padHits = 0;
    const samples = 40;
    for (let s = 0; s < samples; s++) {
      const x = 8 + Math.floor(((maxCheckX - 16) * s) / samples);
      if (isPadPixel(x, y)) padHits++;
    }
    if (padHits / samples < 0.85) {
      rawH = y + 1;
      break;
    }
  }

  const scrollbarTrim = rawW < width * 0.85 ? Math.round(rawW * 0.039) : 0;
  let cleanW = rawW - scrollbarTrim;
  let cleanH = Math.round((cleanW * 16) / 9);

  if (cleanH > rawH) {
    cleanH = rawH;
    cleanW = Math.round((cleanH * 9) / 16);
  }

  cleanW = Math.max(120, cleanW - (cleanW % 2));
  cleanH = Math.max(200, cleanH - (cleanH % 2));

  return {
    cropW: cleanW,
    cropH: cleanH,
    wasCropped: cleanW < width || cleanH < height,
  };
}

/**
 * Playwright로 영문 에디토리얼 스타일의 1080x260 투명 글래스 캡슐 자막 PNG 렌더링
 */
async function renderCaptionOverlays(captions, tempDir) {
  const browser = await launchHeadlessBrowser();
  const context = await browser.newContext({
    viewport: { width: 1080, height: 260 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  const paths = [];

  for (let i = 0; i < captions.length; i++) {
    const cap = captions[i];
    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1080px;
    height: 260px;
    background: transparent;
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .pill {
    max-width: 900px;
    padding: 22px 44px 24px;
    border-radius: 34px;
    background: linear-gradient(145deg, rgba(16, 16, 19, 0.88), rgba(10, 10, 12, 0.82));
    border: 1.5px solid rgba(255, 255, 255, 0.2);
    box-shadow: 0 18px 40px rgba(0, 0, 0, 0.36);
    text-align: center;
  }
  .tag-row {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    margin-bottom: 9px;
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: ${cap.accent};
    box-shadow: 0 0 10px ${cap.accent};
  }
  .tag {
    font-size: 17px;
    font-weight: 600;
    letter-spacing: 0.22em;
    color: rgba(255, 255, 255, 0.72);
    text-transform: uppercase;
  }
  .title {
    font-size: 33px;
    font-weight: 700;
    line-height: 1.28;
    letter-spacing: -0.02em;
    color: #ffffff;
    text-wrap: balance;
  }
  .sub {
    margin-top: 6px;
    font-size: 22px;
    font-weight: 400;
    letter-spacing: -0.01em;
    color: rgba(255, 255, 255, 0.76);
    text-wrap: balance;
  }
</style>
</head>
<body>
  <div class="pill">
    <div class="tag-row">
      <span class="dot"></span>
      <span class="tag">${cap.tag}</span>
    </div>
    <div class="title">${cap.title}</div>
    <div class="sub">${cap.sub}</div>
  </div>
</body>
</html>`;

    await page.setContent(html, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready).catch(() => {});

    const outPng = path.join(tempDir, `caption_${i}.png`);
    await page.screenshot({ path: outPng, omitBackground: true });
    paths.push(outPng);
  }

  await context.close();
  await browser.close();
  return paths;
}

/**
 * 스테레오 WAV 파일 합성 (기계식 필름 카메라 셔터음 + 탭 사운드 + 미니멀 갤러리 앰비언트 패드)
 */
function generateAudioWav(filePath, durationSec, options = { withBgm: true }) {
  const sampleRate = 44100;
  const totalSamples = Math.ceil(durationSec * sampleRate);
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  if (options.withBgm) {
    const chords = [
      [174.61, 220.0, 261.63, 329.63],
      [164.81, 196.0, 246.94, 293.66],
      [146.83, 174.61, 220.0, 261.63, 329.63],
      [130.81, 196.0, 246.94, 329.63],
    ];
    const chordLen = durationSec / chords.length;

    for (let i = 0; i < totalSamples; i++) {
      const t = i / sampleRate;
      const chordIdx = Math.min(chords.length - 1, Math.floor(t / chordLen));
      const localT = t - chordIdx * chordLen;

      let env = 1.0;
      if (localT < 0.9) env = 0.5 - 0.5 * Math.cos((Math.PI * localT) / 0.9);
      else if (localT > chordLen - 0.9)
        env = 0.5 - 0.5 * Math.cos((Math.PI * (chordLen - localT)) / 0.9);

      let masterEnv = 1.0;
      if (t < 0.8) masterEnv = t / 0.8;
      else if (t > durationSec - 1.2)
        masterEnv = Math.max(0, (durationSec - t) / 1.2);

      const notes = chords[chordIdx];
      let sL = 0;
      let sR = 0;
      for (const freq of notes) {
        sL +=
          Math.sin(2 * Math.PI * (freq + 0.25) * t) +
          0.16 * Math.sin(4 * Math.PI * freq * t);
        sR +=
          Math.sin(2 * Math.PI * (freq - 0.25) * t) +
          0.16 * Math.sin(4 * Math.PI * freq * t);
      }

      const gain = (0.075 / Math.sqrt(notes.length)) * env * masterEnv;
      left[i] += sL * gain;
      right[i] += sR * gain;
    }
  }

  let seed = 1337;
  const nextNoise = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647) * 2 - 1;
  };

  for (const st of EDIT_CONFIG.shutterTimes) {
    if (st >= durationSec) continue;
    const curtains = [
      { offset: 0.0, pitchStart: 1900, pitchEnd: 520, amp: 0.42 },
      { offset: 0.038, pitchStart: 1350, pitchEnd: 310, amp: 0.34 },
    ];

    for (const c of curtains) {
      const startSample = Math.floor((st + c.offset) * sampleRate);
      const lenSamples = Math.floor(0.055 * sampleRate);
      for (let k = 0; k < lenSamples && startSample + k < totalSamples; k++) {
        const dt = k / sampleRate;
        const decay = Math.exp(-dt * 145);
        const freq =
          c.pitchEnd + (c.pitchStart - c.pitchEnd) * Math.exp(-dt * 120);
        const val =
          (nextNoise() * 0.68 + Math.sin(2 * Math.PI * freq * dt) * 0.32) *
          decay *
          c.amp;
        left[startSample + k] += val;
        right[startSample + k] += val * 0.96;
      }
    }
  }

  for (const tt of EDIT_CONFIG.tapTimes) {
    if (tt >= durationSec) continue;
    const startSample = Math.floor(tt * sampleRate);
    const lenSamples = Math.floor(0.024 * sampleRate);
    for (let k = 0; k < lenSamples && startSample + k < totalSamples; k++) {
      const dt = k / sampleRate;
      const decay = Math.exp(-dt * 230);
      const freq = 380 + 680 * Math.exp(-dt * 180);
      const val = Math.sin(2 * Math.PI * freq * dt) * decay * 0.22;
      left[startSample + k] += val;
      right[startSample + k] += val;
    }
  }

  const dataSize = totalSamples * 4;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(2, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 4, 28);
  buffer.writeUInt16LE(4, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < totalSamples; i++) {
    const clampedL = Math.max(-0.98, Math.min(0.98, left[i]));
    const clampedR = Math.max(-0.98, Math.min(0.98, right[i]));
    buffer.writeInt16LE(Math.round(clampedL * 32767), offset);
    buffer.writeInt16LE(Math.round(clampedR * 32767), offset + 2);
    offset += 4;
  }

  fs.writeFileSync(filePath, buffer);
}

async function main() {
  if (!ffmpegPath) {
    throw new Error('ffmpeg-static 경로를 찾을 수 없습니다.');
  }

  const inputMp4 = resolveInputMp4(process.argv[2]);
  console.log(`\n🎬 원본 영상 불러오기: ${path.basename(inputMp4)}`);

  const { width, height, duration } = probeVideoInfo(inputMp4);
  console.log(
    `   원본 규격: ${width}x${height} / 길이: ${duration.toFixed(2)}초`
  );

  const { cropW, cropH, wasCropped } = detectActiveCrop(
    inputMp4,
    width,
    height,
    duration
  );
  if (wasCropped) {
    console.log(
      `✂️ 우측·하단 회색 여백 및 스크롤바 자동 감지됨 -> 활성 화면(${cropW}x${cropH})만 추출해 1080x1920 전체 화면으로 확대합니다.`
    );
  }

  const usePresetCuts = duration >= 34.0 && duration <= 40.0;
  const activeSegments = usePresetCuts
    ? EDIT_CONFIG.segments.map((s) => ({
        start: s.start,
        end: Math.min(s.end, duration),
      }))
    : [{ start: 0, end: duration }];

  const editedDuration = activeSegments.reduce(
    (sum, seg) => sum + Math.max(0, seg.end - seg.start),
    0
  );

  const tempDir = path.join(EDIT_CONFIG.recordingsDir, '_edit_tmp');
  fs.mkdirSync(tempDir, { recursive: true });

  try {
    console.log('🎨 영문 글래스 자막 오버레이 렌더링 중...');
    const validCaptions = EDIT_CONFIG.captions.filter(
      (c) => c.start < editedDuration - 0.3
    );
    const captionPngs = await renderCaptionOverlays(validCaptions, tempDir);

    console.log('🔊 필름 셔터 효과음 및 갤러리 앰비언트 오디오 합성 중...');
    const wavWithBgm = path.join(tempDir, 'audio_with_bgm.wav');
    const wavSfxOnly = path.join(tempDir, 'audio_sfx_only.wav');
    generateAudioWav(wavWithBgm, editedDuration, { withBgm: true });
    generateAudioWav(wavSfxOnly, editedDuration, { withBgm: false });

    console.log('🎞️ [1/2] 풀스크린 보정 및 로딩 구간 컷 편집 중...');
    const baseMp4 = path.join(tempDir, 'base_clean.mp4');
    const baseScaleChain = `crop=${cropW}:${cropH}:0:0,scale=1080:1920:flags=lanczos,unsharp=3:3:0.55:3:3:0.0,setsar=1,fps=30`;

    let pass1Filter = '';
    if (activeSegments.length === 1) {
      const seg = activeSegments[0];
      pass1Filter = `[0:v]${baseScaleChain},trim=start=${seg.start.toFixed(
        2
      )}:end=${seg.end.toFixed(2)},setpts=PTS-STARTPTS,format=yuv420p[base]`;
    } else {
      const splitOut = activeSegments.map((_, i) => `[v${i}]`).join('');
      const trimChains = activeSegments.map(
        (seg, i) =>
          `[v${i}]trim=start=${seg.start.toFixed(2)}:end=${seg.end.toFixed(
            2
          )},setpts=PTS-STARTPTS[s${i}]`
      );
      const concatIn = activeSegments.map((_, i) => `[s${i}]`).join('');
      pass1Filter = [
        `[0:v]${baseScaleChain},split=${activeSegments.length}${splitOut}`,
        ...trimChains,
        `${concatIn}concat=n=${activeSegments.length}:v=1:a=0,format=yuv420p[base]`,
      ].join(';');
    }

    execFileSync(
      ffmpegPath,
      [
        '-y',
        '-i',
        inputMp4,
        '-filter_complex',
        pass1Filter,
        '-map',
        '[base]',
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        '16',
        baseMp4,
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    );

    console.log('✨ [2/2] 영문 자막 · 셔터 플래시 효과 · 사운드 최종 합성 중...');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const outWithBgm = path.join(
      EDIT_CONFIG.recordingsDir,
      `FINAL-reel-${stamp}-with-sound.mp4`
    );
    const outSfxOnly = path.join(
      EDIT_CONFIG.recordingsDir,
      `FINAL-reel-${stamp}-sfx-only.mp4`
    );

    const pass2Inputs = ['-i', baseMp4];
    for (const png of captionPngs) {
      pass2Inputs.push('-loop', '1', '-t', editedDuration.toFixed(2), '-i', png);
    }
    pass2Inputs.push('-i', wavWithBgm);
    const audioInputIdx = captionPngs.length + 1;

    const filterParts = [];
    let currentLabel = '0:v';

    const validFlashes = EDIT_CONFIG.flashes.filter(
      (f) => f.t < editedDuration - 0.2
    );
    if (validFlashes.length > 0) {
      const flashBoxes = validFlashes
        .map(
          (f) =>
            `drawbox=x=0:y=0:w=1080:h=1920:color=white@${
              f.alpha
            }:t=fill:enable='between(t,${f.t.toFixed(2)},${(
              f.t + f.dur
            ).toFixed(2)})'`
        )
        .join(',');
      filterParts.push(`[${currentLabel}]${flashBoxes}[vflash]`);
      currentLabel = 'vflash';
    }

    validCaptions.forEach((cap, i) => {
      const inIdx = i + 1;
      const endClamped = Math.min(cap.end, editedDuration - 0.1);
      const fadeDur = 0.25;
      const fadeOutStart = Math.max(cap.start + fadeDur, endClamped - fadeDur);
      const capLabel = `cap${i}`;
      const nextLabel = `vo${i}`;

      filterParts.push(
        `[${inIdx}:v]format=rgba,fade=t=in:st=${cap.start.toFixed(
          2
        )}:d=${fadeDur}:alpha=1,fade=t=out:st=${fadeOutStart.toFixed(
          2
        )}:d=${fadeDur}:alpha=1[${capLabel}]`
      );
      filterParts.push(
        `[${currentLabel}][${capLabel}]overlay=0:${
          EDIT_CONFIG.captionY
        }:format=auto:enable='between(t,${cap.start.toFixed(
          2
        )},${endClamped.toFixed(2)})'[${nextLabel}]`
      );
      currentLabel = nextLabel;
    });

    const outroStart = Math.max(0.5, editedDuration - 0.45);
    filterParts.push(
      `[${currentLabel}]fade=t=in:st=0:d=0.35,fade=t=out:st=${outroStart.toFixed(
        2
      )}:d=0.45,format=yuv420p[vout]`
    );

    execFileSync(
      ffmpegPath,
      [
        '-y',
        ...pass2Inputs,
        '-filter_complex',
        filterParts.join(';'),
        '-map',
        '[vout]',
        '-map',
        `${audioInputIdx}:a`,
        '-c:v',
        'libx264',
        '-preset',
        'slow',
        '-crf',
        '17',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-shortest',
        '-movflags',
        '+faststart',
        outWithBgm,
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    );

    execFileSync(
      ffmpegPath,
      [
        '-y',
        '-i',
        outWithBgm,
        '-i',
        wavSfxOnly,
        '-map',
        '0:v',
        '-map',
        '1:a',
        '-c:v',
        'copy',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-shortest',
        '-movflags',
        '+faststart',
        outSfxOnly,
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    );

    console.log('\n✅ 영문 자막 릴스 완성본 2종 생성 완료!');
    console.log(`   1) BGM + 셔터 효과음 합본 : ${outWithBgm}`);
    console.log(`   2) 인스타 음원용(효과음만) : ${outSfxOnly}\n`);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('\n❌ 편집 중 오류가 발생했습니다:', err.message || err);
  if (err.stderr) {
    console.error(err.stderr.toString());
  }
  process.exit(1);
});
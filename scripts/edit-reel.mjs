import { chromium } from 'playwright';
import ffmpegPath from 'ffmpeg-static';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

// ============================================================================
// 장면 ID별 영문 에디토리얼 자막 프리셋 (플래시·셔터음 제거 · 소프트 디졸브 버전)
// ============================================================================
const SCENE_CAPTION_PRESETS = {
  hero: {
    tag: 'PERSONAL PHOTO ARCHIVE',
    title: 'No More Cropping for Social Feeds',
    sub: 'A custom-built space for every frame as shot',
    accent: '#38bdf8',
  },
  themeLang: {
    tag: 'DARK · LIGHT & KO · EN',
    title: 'From Darkroom Mood to Daylight Gallery',
    sub: 'One-tap theme & bilingual switching',
    accent: '#fbbf24',
  },
  lucky: {
    tag: "I'M FEELING LUCKY",
    title: 'Spin the Roulette to Draw a Frame',
    sub: 'True aspect ratio viewer with full EXIF details',
    accent: '#34d399',
  },
  gallery: {
    tag: 'ORIGINAL ASPECT RATIO',
    title: 'Every Frame in Its True Proportions',
    sub: 'Filter by subject, year, camera & focal length',
    accent: '#2dd4bf',
  },
  series: {
    tag: 'CURATED PHOTO SERIES',
    title: 'Visual Stories Told Through Series',
    sub: 'Paired with locations & full EXIF records',
    accent: '#a78bfa',
  },
  about: {
    tag: 'ARCHIVE STATS & GEAR',
    title: 'A Growing Archive, Logged by Gear & Lens',
    sub: 'Live focal length insights from EXIF data',
    accent: '#f472b6',
  },
  outro: {
    tag: 'LENS-UGENE.VERCEL.APP',
    title: 'Explore the Full Archive — Link in Bio ↗',
    sub: 'Full-resolution photography portfolio',
    accent: '#ffffff',
  },
};

const EDIT_CONFIG = {
  recordingsDir: path.resolve(process.cwd(), 'recordings'),
  // 자막 상단 Y 좌표 (1080x1920 기준 하단 안전 영역)
  captionY: 1420,
  // 부드러운 자막 스며듦을 위한 페이드인·아웃 시간(초)
  captionFadeSec: 0.68,
  // 컷 편집 구간 연결 시 크로스페이드 디졸브 시간(초)
  segmentCrossfadeSec: 0.36,
};

const FFMPEG_EXEC_OPTS = {
  stdio: ['ignore', 'pipe', 'pipe'],
  maxBuffer: 64 * 1024 * 1024,
};

async function launchHeadlessBrowser() {
  try {
    return await chromium.launch({ headless: true });
  } catch {
    return await chromium.launch({ channel: 'chrome', headless: true });
  }
}

/**
 * 최신 원본 녹화 MP4 파일 자동 탐색 (FINAL- 결과물 제외)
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
    throw new Error(
      'recordings 폴더에서 편집할 원본 .mp4 파일을 찾지 못했습니다.'
    );
  }

  return files[0].full;
}

/**
 * ffmpeg stderr에서 원본 해상도와 재생 시간 추출
 */
function probeVideoInfo(inputPath) {
  const res = spawnSync(ffmpegPath, ['-i', inputPath], { encoding: 'utf8' });
  const info = `${res.stdout || ''}\n${res.stderr || ''}`;

  let duration = 55.0;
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
 * 구버전 녹화본에 회색(#808080) 여백이 있을 때만 크롭, 네이티브 1080x1920은 1:1 보존
 */
function detectActiveCrop(inputPath, width, height, duration) {
  const sampleTimes = [
    Math.min(1.2, duration * 0.12),
    Math.min(6.0, duration * 0.38),
    Math.min(15.0, duration * 0.68),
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
      if (buf.length === expectedBytes) frames.push(buf);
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
 * .timeline.json 메타데이터 기반 크로스페이드 구간 및 자막·클릭음 타임라인 계산
 */
function buildEditPlan(inputMp4, rawDuration) {
  const sidecarPath = inputMp4.replace(/\.mp4$/i, '.timeline.json');

  if (fs.existsSync(sidecarPath)) {
    console.log(
      `🧭 타임라인 메타데이터 연동됨: ${path.basename(sidecarPath)}`
    );
    const tl = JSON.parse(fs.readFileSync(sidecarPath, 'utf8'));

    // 크로스페이드 여유 확보를 위해 앞뒤 최소 1.0초를 남기고 유효한 대기 구간만 선별
    const validCuts = (tl.deadZones || [])
      .map((dz) => ({
        start: Math.max(1.0, Number(dz.start) || 0),
        end: Math.min(rawDuration - 1.0, Number(dz.end) || 0),
      }))
      .filter((dz) => dz.end - dz.start >= 0.45)
      .sort((a, b) => a.start - b.start);

    // 인접한 컷 사이의 유지 구간이 1.1초 미만으로 너무 짧아지지 않도록 병합
    const mergedCuts = [];
    for (const cut of validCuts) {
      const last = mergedCuts[mergedCuts.length - 1];
      if (last && cut.start <= last.end + 1.1) {
        last.end = Math.max(last.end, cut.end);
      } else {
        mergedCuts.push({ ...cut });
      }
    }

    const segments = [];
    let cursor = 0;
    for (const cut of mergedCuts) {
      if (cut.start - cursor >= 1.0) {
        segments.push({ start: cursor, end: cut.start });
        cursor = cut.end;
      }
    }
    if (rawDuration - cursor >= 1.0) {
      segments.push({ start: cursor, end: rawDuration });
    } else if (segments.length > 0) {
      segments[segments.length - 1].end = rawDuration;
    } else {
      segments.push({ start: 0, end: rawDuration });
    }

    const canCrossfade =
      segments.length > 1 &&
      segments.every(
        (s) => s.end - s.start >= EDIT_CONFIG.segmentCrossfadeSec * 2.4
      );
    const xf = canCrossfade ? EDIT_CONFIG.segmentCrossfadeSec : 0;

    const segOutStarts = [];
    let accLen = 0;
    segments.forEach((seg, idx) => {
      const segStartOut = idx === 0 ? 0 : accLen - xf;
      segOutStarts.push(segStartOut);
      accLen = segStartOut + (seg.end - seg.start);
    });
    const editedDuration = accLen;

    const mapTime = (rawT) => {
      if (rawT <= segments[0].start) return 0;
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        if (rawT < seg.start) {
          return segOutStarts[i] + xf * 0.5;
        }
        if (rawT <= seg.end) {
          return segOutStarts[i] + (rawT - seg.start);
        }
      }
      return editedDuration;
    };

    // 장면 사이에 0.6초 이상의 여백을 두어 자막이 여유롭게 디졸브되도록 배치
    const captions = [];
    for (const sc of tl.scenes || []) {
      const preset = SCENE_CAPTION_PRESETS[sc.id];
      if (!preset) continue;

      const isOutro = sc.id === 'outro';
      let st = Math.max(0.4, mapTime(sc.start) + 0.35);
      let en = Math.min(
        editedDuration - (isOutro ? 0.45 : 0.55),
        mapTime(sc.end) - (isOutro ? 0.25 : 0.35)
      );

      if (captions.length > 0) {
        const prev = captions[captions.length - 1];
        if (st < prev.end + 0.6) {
          st = prev.end + 0.6;
        }
      }
      if (en - st >= 1.5) {
        captions.push({ ...preset, start: st, end: en });
      }
    }

    // 기존 녹화본에서 셔터로 기록되었던 테마 버튼 클릭(alpha >= 0.4)만 부드러운 탭 사운드로 복원
    const recoveredThemeTaps = (tl.flashes || [])
      .filter((f) => Number(f.alpha) >= 0.4)
      .map((f) => Number(f.t));

    const rawTaps = [...(tl.tapTimes || []), ...recoveredThemeTaps]
      .map(mapTime)
      .filter((t) => t >= 0.08 && t < editedDuration - 0.15)
      .sort((a, b) => a - b);

    const tapTimes = [];
    for (const t of rawTaps) {
      if (
        tapTimes.length === 0 ||
        t - tapTimes[tapTimes.length - 1] >= 0.14
      ) {
        tapTimes.push(t);
      }
    }

    return {
      segments,
      crossfadeSec: xf,
      editedDuration,
      captions,
      tapTimes,
    };
  }

  console.log('ℹ️ 타임라인 JSON이 없어 영상 길이 비율 기준으로 자막을 배치합니다.');
  const order = ['hero', 'themeLang', 'lucky', 'series', 'about', 'outro'];
  const weights = [0.18, 0.12, 0.2, 0.26, 0.15, 0.09];
  const captions = [];
  let accRatio = 0;

  order.forEach((id, idx) => {
    const start = rawDuration * accRatio + 0.4;
    accRatio += weights[idx];
    const end = rawDuration * accRatio - 0.4;
    if (end - start >= 1.5) {
      captions.push({ ...SCENE_CAPTION_PRESETS[id], start, end });
    }
  });

  return {
    segments: [{ start: 0, end: rawDuration }],
    crossfadeSec: 0,
    editedDuration: rawDuration,
    captions,
    tapTimes: [
      1.8,
      4.5,
      rawDuration * 0.19,
      rawDuration * 0.25,
      rawDuration * 0.32,
      rawDuration * 0.5,
      rawDuration * 0.76,
      rawDuration * 0.91,
    ],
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
    background: linear-gradient(145deg, rgba(16, 16, 19, 0.86), rgba(10, 10, 12, 0.8));
    border: 1.5px solid rgba(255, 255, 255, 0.18);
    box-shadow: 0 18px 40px rgba(0, 0, 0, 0.32);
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
 * 스테레오 WAV 합성 (셔터음 없음 · 부드러운 UI 클릭음 + 잔잔한 앰비언트 코드 패드만 합성)
 */
function generateAudioWav(
  filePath,
  durationSec,
  tapTimes,
  options = { withBgm: true }
) {
  const sampleRate = 44100;
  const totalSamples = Math.ceil(durationSec * sampleRate);
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  if (options.withBgm) {
    const chordPalette = [
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [164.81, 196.0, 246.94, 293.66], // Em7
      [146.83, 174.61, 220.0, 261.63, 329.63], // Dm9
      [130.81, 196.0, 246.94, 329.63], // Cmaj7
    ];

    const totalBars = Math.max(4, Math.round(durationSec / 6.8));
    const progression = [];
    for (let b = 0; b < totalBars; b++) {
      if (b === totalBars - 1) {
        progression.push(chordPalette[3]);
      } else {
        progression.push(chordPalette[b % chordPalette.length]);
      }
    }
    const chordLen = durationSec / progression.length;

    for (let i = 0; i < totalSamples; i++) {
      const t = i / sampleRate;
      const chordIdx = Math.min(
        progression.length - 1,
        Math.floor(t / chordLen)
      );
      const localT = t - chordIdx * chordLen;

      let env = 1.0;
      if (localT < 1.3) env = 0.5 - 0.5 * Math.cos((Math.PI * localT) / 1.3);
      else if (localT > chordLen - 1.3)
        env = 0.5 - 0.5 * Math.cos((Math.PI * (chordLen - localT)) / 1.3);

      let masterEnv = 1.0;
      if (t < 1.3) masterEnv = t / 1.3;
      else if (t > durationSec - 1.8)
        masterEnv = Math.max(0, (durationSec - t) / 1.8);

      const notes = progression[chordIdx];
      let sL = 0;
      let sR = 0;
      for (const freq of notes) {
        sL +=
          Math.sin(2 * Math.PI * (freq + 0.22) * t) +
          0.14 * Math.sin(4 * Math.PI * freq * t);
        sR +=
          Math.sin(2 * Math.PI * (freq - 0.22) * t) +
          0.14 * Math.sin(4 * Math.PI * freq * t);
      }

      const gain = (0.072 / Math.sqrt(notes.length)) * env * masterEnv;
      left[i] += sL * gain;
      right[i] += sR * gain;
    }
  }

  // 부드러운 소프트 어택 UI 클릭음만 합성
  for (const tt of tapTimes) {
    if (tt >= durationSec) continue;
    const startSample = Math.floor(tt * sampleRate);
    const lenSamples = Math.floor(0.026 * sampleRate);
    for (let k = 0; k < lenSamples && startSample + k < totalSamples; k++) {
      const dt = k / sampleRate;
      const attack = Math.min(1, dt / 0.0015);
      const decay = Math.exp(-dt * 225);
      const freq = 360 + 580 * Math.exp(-dt * 175);
      const val = Math.sin(2 * Math.PI * freq * dt) * attack * decay * 0.18;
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
      `✂️ 여백 감지됨 -> 활성 화면(${cropW}x${cropH})을 1080x1920으로 보정합니다.`
    );
  }

  const plan = buildEditPlan(inputMp4, duration);
  const { segments, crossfadeSec, editedDuration, captions, tapTimes } = plan;

  console.log(
    `   편집 후 길이: ${editedDuration.toFixed(2)}초 (구간 ${
      segments.length
    }개${crossfadeSec > 0 ? ' · 크로스페이드 적용' : ''} · 자막 ${
      captions.length
    }개 · 클릭음 ${tapTimes.length}회)`
  );

  const tempDir = path.join(EDIT_CONFIG.recordingsDir, '_edit_tmp');
  fs.mkdirSync(tempDir, { recursive: true });

  try {
    console.log('🎨 영문 글래스 자막 오버레이 렌더링 중...');
    const captionPngs = await renderCaptionOverlays(captions, tempDir);

    console.log('🔊 부드러운 클릭음 및 갤러리 앰비언트 오디오 합성 중...');
    const wavWithBgm = path.join(tempDir, 'audio_with_bgm.wav');
    const wavSfxOnly = path.join(tempDir, 'audio_sfx_only.wav');
    generateAudioWav(wavWithBgm, editedDuration, tapTimes, { withBgm: true });
    generateAudioWav(wavSfxOnly, editedDuration, tapTimes, { withBgm: false });

    console.log('🎞️ [1/2] 무손실(CRF 0 · 4:4:4) 소프트 디졸브 편집 중...');
    const baseMp4 = path.join(tempDir, 'base_lossless.mp4');
    const isNative1080 = !wasCropped && width === 1080 && height === 1920;
    const baseScaleChain = isNative1080
      ? 'setsar=1,fps=30'
      : `crop=${cropW}:${cropH}:0:0,scale=1080:1920:flags=spline,unsharp=3:3:0.2:3:3:0.0,setsar=1,fps=30`;

    let pass1Filter = '';
    if (segments.length === 1) {
      const seg = segments[0];
      pass1Filter = `[0:v]${baseScaleChain},trim=start=${seg.start.toFixed(
        3
      )}:end=${seg.end.toFixed(3)},setpts=PTS-STARTPTS,format=yuv444p[base]`;
    } else if (crossfadeSec > 0) {
      const splitOut = segments.map((_, i) => `[v${i}]`).join('');
      const trimChains = segments.map(
        (seg, i) =>
          `[v${i}]trim=start=${seg.start.toFixed(3)}:end=${seg.end.toFixed(
            3
          )},setpts=PTS-STARTPTS,settb=1/30,format=yuv444p[s${i}]`
      );

      const xfadeChains = [];
      let prevLabel = 's0';
      let runningLen = segments[0].end - segments[0].start;

      for (let i = 1; i < segments.length; i++) {
        const offset = Math.max(0, runningLen - crossfadeSec);
        const outLabel = i === segments.length - 1 ? 'base' : `xf${i}`;
        xfadeChains.push(
          `[${prevLabel}][s${i}]xfade=transition=fade:duration=${crossfadeSec.toFixed(
            3
          )}:offset=${offset.toFixed(3)}[${outLabel}]`
        );
        runningLen =
          offset + (segments[i].end - segments[i].start);
        prevLabel = outLabel;
      }

      pass1Filter = [
        `[0:v]${baseScaleChain},split=${segments.length}${splitOut}`,
        ...trimChains,
        ...xfadeChains,
      ].join(';');
    } else {
      const splitOut = segments.map((_, i) => `[v${i}]`).join('');
      const trimChains = segments.map(
        (seg, i) =>
          `[v${i}]trim=start=${seg.start.toFixed(3)}:end=${seg.end.toFixed(
            3
          )},setpts=PTS-STARTPTS[s${i}]`
      );
      const concatIn = segments.map((_, i) => `[s${i}]`).join('');
      pass1Filter = [
        `[0:v]${baseScaleChain},split=${segments.length}${splitOut}`,
        ...trimChains,
        `${concatIn}concat=n=${segments.length}:v=1:a=0,format=yuv444p[base]`,
      ].join(';');
    }

    execFileSync(
      ffmpegPath,
      [
        '-y',
        '-loglevel',
        'warning',
        '-i',
        inputMp4,
        '-filter_complex',
        pass1Filter,
        '-map',
        '[base]',
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-crf',
        '0',
        '-pix_fmt',
        'yuv444p',
        baseMp4,
      ],
      FFMPEG_EXEC_OPTS
    );

    console.log('✨ [2/2] 플래시 없이 부드러운 자막 디졸브 & 사운드 최종 합성 중...');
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
      pass2Inputs.push('-loop', '1', '-t', editedDuration.toFixed(3), '-i', png);
    }
    pass2Inputs.push('-i', wavWithBgm);
    const audioInputIdx = captionPngs.length + 1;

    const filterParts = [];
    let currentLabel = '0:v';

    const fadeDur = EDIT_CONFIG.captionFadeSec;
    captions.forEach((cap, i) => {
      const inIdx = i + 1;
      const endClamped = Math.min(cap.end, editedDuration - 0.15);
      const actualFade = Math.min(fadeDur, (endClamped - cap.start) * 0.42);
      const fadeOutStart = Math.max(
        cap.start + actualFade,
        endClamped - actualFade
      );
      const capLabel = `cap${i}`;
      const nextLabel = `vo${i}`;

      filterParts.push(
        `[${inIdx}:v]format=rgba,fade=t=in:st=${cap.start.toFixed(
          3
        )}:d=${actualFade.toFixed(3)}:alpha=1,fade=t=out:st=${fadeOutStart.toFixed(
          3
        )}:d=${actualFade.toFixed(3)}:alpha=1[${capLabel}]`
      );
      filterParts.push(
        `[${currentLabel}][${capLabel}]overlay=0:${
          EDIT_CONFIG.captionY
        }:format=rgb:enable='between(t,${cap.start.toFixed(
          3
        )},${endClamped.toFixed(3)})'[${nextLabel}]`
      );
      currentLabel = nextLabel;
    });

    const outroStart = Math.max(1.0, editedDuration - 1.0);
    filterParts.push(
      `[${currentLabel}]fade=t=in:st=0:d=0.65,fade=t=out:st=${outroStart.toFixed(
        3
      )}:d=1.0,format=yuv420p[vout]`
    );

    execFileSync(
      ffmpegPath,
      [
        '-y',
        '-loglevel',
        'warning',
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
        '13',
        '-maxrate',
        '18M',
        '-bufsize',
        '36M',
        '-profile:v',
        'high',
        '-level',
        '4.2',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-shortest',
        '-movflags',
        '+faststart',
        outWithBgm,
      ],
      FFMPEG_EXEC_OPTS
    );

    execFileSync(
      ffmpegPath,
      [
        '-y',
        '-loglevel',
        'warning',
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
      FFMPEG_EXEC_OPTS
    );

    console.log('\n✅ 플래시·셔터음이 제거된 소프트 디졸브 릴스 2종 생성 완료!');
    console.log(`   1) BGM + 클릭음 합본       : ${outWithBgm}`);
    console.log(`   2) 인스타 음원용(클릭음만) : ${outSfxOnly}\n`);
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
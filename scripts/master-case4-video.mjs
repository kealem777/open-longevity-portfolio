import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FFMPEG_BIN = 'D:\\Projects\\tools\\ffmpeg-cli\\node_modules\\ffmpeg-static\\ffmpeg.exe';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const assetsDir = path.resolve(__dirname, '..', 'assets');

const clip1 = path.join(assetsDir, 'video-01-hook.mp4');
const clip2 = path.join(assetsDir, 'video-02-osk.mp4');
const clip3 = path.join(assetsDir, 'video-03-factcheck.mp4');
const outVideo = path.join(assetsDir, 'open-longevity-osk-45s.mp4');
const outPoster = path.join(assetsDir, 'video-poster-16x9.jpg');

function runFfmpeg(args, label) {
  console.log(`\n--- ${label} ---`);
  const res = spawnSync(FFMPEG_BIN, args, { encoding: 'utf8' });
  if (res.status !== 0) {
    console.error(res.stderr || res.stdout);
    throw new Error(`${label} failed with exit code ${res.status}`);
  }
  return res.stderr || '';
}

function main() {
  for (const f of [clip1, clip2, clip3]) {
    if (!fs.existsSync(f)) {
      throw new Error(`Missing source clip: ${f}`);
    }
  }
  if (!fs.existsSync(FFMPEG_BIN)) {
    throw new Error(`Missing ffmpeg binary at ${FFMPEG_BIN}`);
  }

  // Clean de-clipping & crisp voice EQ chain (eliminates harshness/crackling)
  const voiceFilter =
    'highpass=f=85,lowpass=f=12000,adeclip,' +
    'equalizer=f=250:t=q:w=1.2:g=-3.0,' +
    'equalizer=f=3200:t=q:w=1.4:g=2.5,' +
    'equalizer=f=6800:t=q:w=1.8:g=-2.2,' +
    'acompressor=threshold=-20dB:ratio=2.4:attack=10:release=120:makeup=1,' +
    'loudnorm=I=-16:TP=-2.0:LRA=9,aresample=48000,aformat=channel_layouts=stereo';

  const filterComplex = [
    // Normalize all 3 video inputs to 1920x1080 24fps yuv420p
    '[0:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,fps=24,setsar=1,format=yuv420p[v0]',
    '[1:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,fps=24,setsar=1,format=yuv420p[v1]',
    '[2:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,fps=24,setsar=1,format=yuv420p,split=2[v2main][v2tail]',

    // Smooth slow-motion outro from last 3.3s of Clip 3 (~10.23s duration)
    '[v2tail]trim=start=3.40:duration=3.31,setpts=(PTS-STARTPTS)*3.1,fps=24[v_outro]',

    // Video crossfades (0.45s between clips, 0.80s into slow-motion outro, 2.2s fade-out to black at 42.8s)
    '[v0][v1]xfade=transition=fade:duration=0.45:offset=14.48[vx12]',
    '[vx12][v2main]xfade=transition=fade:duration=0.45:offset=28.96[vx123]',
    '[vx123][v_outro]xfade=transition=fade:duration=0.80:offset=34.87,trim=duration=45.0,fade=t=out:st=42.8:d=2.2[vout]',

    // Audio mastering per clip + smooth crossfades + clean silence pad to 45.0s
    `[0:a]${voiceFilter},afade=t=in:st=0:d=0.10[a0]`,
    `[1:a]${voiceFilter}[a1]`,
    `[2:a]${voiceFilter},afade=t=out:st=6.15:d=0.55[a2]`,
    '[a0][a1]acrossfade=d=0.45:c1=tri:c2=tri[ax12]',
    '[ax12][a2]acrossfade=d=0.45:c1=tri:c2=tri,apad=whole_dur=45.0,atrim=0:45.0[aout]',
  ].join(';');

  const encodeArgs = [
    '-y',
    '-hide_banner',
    '-i', clip1,
    '-i', clip2,
    '-i', clip3,
    '-filter_complex', filterComplex,
    '-map', '[vout]',
    '-map', '[aout]',
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '23',
    '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-ar', '48000',
    '-ac', '2',
    '-t', '45.0',
    outVideo,
  ];

  runFfmpeg(encodeArgs, 'Mastering 45s 16:9 1080p video + de-clipped audio');

  // Verify output volume & duration
  const verifyStderr = runFfmpeg(
    ['-hide_banner', '-i', outVideo, '-af', 'volumedetect', '-f', 'null', 'NUL'],
    'Verifying mastered audio levels'
  );
  const lines = verifyStderr
    .split(/\r?\n/)
    .filter((l) => /Duration:|Stream #|mean_volume:|max_volume:/.test(l));
  console.log(lines.join('\n'));

  // Extract crisp 16:9 poster frame at 00:01.5
  runFfmpeg(
    ['-y', '-hide_banner', '-ss', '00:01.5', '-i', outVideo, '-frames:v', '1', '-q:v', '2', outPoster],
    'Extracting 16:9 poster frame'
  );

  const stat = fs.statSync(outVideo);
  console.log(`\nSaved mastered video: ${outVideo} (${(stat.size / (1024 * 1024)).toFixed(2)} MB)`);
  console.log(`Saved 16:9 poster:   ${outPoster}`);
}

main();

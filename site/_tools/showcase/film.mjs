// Hold each step long enough to read it. Capture after each action, independent of machine speed.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { take, out } from './board.mjs';

export async function film(page, url, name, steps) {
  await take(page, url, false, 640, 440, async view => {
    const dir = fs.mkdtempSync(path.join(out, 'frames-'));
    let n = 0;
    try {
      async function frame(selector) {
        if (selector) await view.evaluate(`document.querySelector('${selector}').scrollIntoView({block:'start',behavior:'instant'})`);
        await view.evaluate('Promise.all([...document.images].map(i => i.decode()))');
        await view.until('[...document.querySelectorAll("video")].every(v => !v.seeking && v.readyState >= 2)');
        const clip = await view.evaluate('({x:0,y:scrollY,width:innerWidth,height:innerHeight})');
        await view.shot(path.basename(dir) + '/' + n++, clip, 92);
      }
      await steps({ ...view, frame });
      fs.copyFileSync(path.join(dir, '0.webp'), path.join(out, name + '.webp'));
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '1/3', '-i', path.join(dir, '%d.webp'),
        '-an', '-vf', 'fps=12', '-c:v', 'libx264', '-threads', '1', '-pix_fmt', 'yuv420p',
        '-crf', '20', '-map_metadata', '-1', '-movflags', '+faststart', path.join(out, name + '.mp4')]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }, 1.5);
}

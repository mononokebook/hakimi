/**
 * 下载制作真实猫叫音效用的 CC0 素材（Freesound HQ 预览）。
 * 用法：node scripts/fetch_cat_sounds.mjs
 * 素材作者、页面与许可见 docs/AUDIO_CREDITS.md。
 */
import fs from 'node:fs';

const sounds = {
  hiss: 'https://cdn.freesound.org/previews/485/485952_7932944-hq.mp3',
  annoyed_wail: 'https://cdn.freesound.org/previews/440/440735_8340798-hq.mp3',
  siamese_yowls: 'https://cdn.freesound.org/previews/826/826683_5595807-hq.mp3',
  cat_attack: 'https://cdn.freesound.org/previews/146/146972_2580450-hq.mp3',
  cat_call: 'https://cdn.freesound.org/previews/362/362953_6512973-hq.mp3',
  angry_cat: 'https://cdn.freesound.org/previews/49/49784_39678-hq.mp3',
  small_meow: 'https://cdn.freesound.org/previews/795/795848_17024390-hq.mp3',
};

const dir = 'test-artifacts/cat-sounds/src';
fs.mkdirSync(dir, { recursive: true });
for (const [name, url] of Object.entries(sounds)) {
  const res = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(`${dir}/${name}.mp3`, buf);
  console.log(name, buf.length);
}

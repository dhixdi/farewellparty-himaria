/**
 * optimize-images.mjs
 * 
 * Kompres foto dari folder foto-mentah/ dan tulis ke docs/img/ 
 * dengan nama file yang sama.
 * 
 * Prasyarat: npm install sharp
 * Jalankan:  node tools/optimize-images.mjs
 * 
 * Opsi:
 *   --width=1280   Lebar maksimal (default 1280)
 *   --quality=80   Kualitas JPEG (default 80)
 */

import { readdir, mkdir } from 'node:fs/promises';
import { join, extname, basename } from 'node:path';
import { existsSync } from 'node:fs';

// sharp di-import secara dinamis agar error jelas jika belum diinstal
let sharp;
try {
  sharp = (await import('sharp')).default;
} catch {
  console.error('❌ Instal sharp dulu: npm install sharp');
  process.exit(1);
}

const args = Object.fromEntries(
  process.argv.slice(2)
    .filter(a => a.startsWith('--'))
    .map(a => { const [k, v] = a.slice(2).split('='); return [k, v]; })
);

const MAX_WIDTH = parseInt(args.width) || 1280;
const QUALITY   = parseInt(args.quality) || 80;

const SOURCE = 'foto-mentah';
const TARGETS = {
  kolase:    'docs/img/kolase',
  dresscode: 'docs/img/dresscode',
};

const VALID_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);

async function processFolder(srcFolder, destFolder) {
  if (!existsSync(srcFolder)) {
    console.log(`⏭  Folder ${srcFolder} tidak ditemukan, dilewati.`);
    return;
  }

  await mkdir(destFolder, { recursive: true });

  const files = await readdir(srcFolder);
  const images = files.filter(f => VALID_EXT.has(extname(f).toLowerCase()));

  if (images.length === 0) {
    console.log(`⏭  Tidak ada gambar di ${srcFolder}.`);
    return;
  }

  for (const file of images) {
    const src  = join(srcFolder, file);
    const name = basename(file, extname(file)) + '.jpg';
    const dest = join(destFolder, name);

    try {
      await sharp(src)
        .resize({ width: MAX_WIDTH, withoutEnlargement: true })
        .jpeg({ quality: QUALITY, mozjpeg: true })
        .toFile(dest);

      console.log(`✅ ${src} → ${dest}`);
    } catch (err) {
      console.error(`❌ ${src}: ${err.message}`);
    }
  }
}

console.log(`\n🖼  Mengompres foto (maks ${MAX_WIDTH}px, kualitas ${QUALITY})\n`);

await processFolder(join(SOURCE, 'kolase'),    TARGETS.kolase);
await processFolder(join(SOURCE, 'dresscode'), TARGETS.dresscode);

// og-cover.jpg
const ogSrc = join(SOURCE, 'og-cover.jpg');
if (existsSync(ogSrc)) {
  const ogDest = join('docs', 'img', 'og-cover.jpg');
  await sharp(ogSrc)
    .resize({ width: 1200, height: 630, fit: 'cover' })
    .jpeg({ quality: 85 })
    .toFile(ogDest);
  console.log(`✅ ${ogSrc} → ${ogDest}`);
}

console.log('\n🎉 Selesai!\n');

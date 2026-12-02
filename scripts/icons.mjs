import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

await mkdir('public/icons', { recursive: true });
const logo = 'public/brand/hub-da-fe.png';
for (const size of [192, 512]) {
  await sharp(logo).resize(size, size, { fit: 'contain' }).png().toFile(`public/icons/icon-${size}.png`);
}
await sharp(logo).resize(512, 512, { fit: 'contain' }).png().toFile('public/icons/maskable-512.png');

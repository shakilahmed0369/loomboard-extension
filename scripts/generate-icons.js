import sharp from 'sharp';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const svgPath = 'C:/Users/shaki/.t3/userdata/attachments/04a23043-f7d1-400e-acb0-d614107e0107-ba22f3b2-0895-4bbd-8eae-6073b1b0c8c1-svg.svg';

const svgBuffer = fs.readFileSync(svgPath);

const publicIconsDir = path.resolve(rootDir, 'public/icons');
fs.mkdirSync(publicIconsDir, { recursive: true });
fs.copyFileSync(svgPath, path.resolve(publicIconsDir, 'logo.svg'));

const sizes = [16, 32, 48, 128];

for (const size of sizes) {
  await sharp(svgBuffer)
    .resize(size, size, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 }
    })
    .png()
    .toFile(path.resolve(publicIconsDir, `icon${size}.png`));
  console.log(`Generated icon${size}.png`);
}

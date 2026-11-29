import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const rootDir = resolve(__dirname, '..');
const distDir = resolve(rootDir, 'dist');

async function runBuild() {
  console.log('--- Starting Melanote Web Clipper Build ---');

  // 1. Clean dist directory
  if (fs.existsSync(distDir)) {
    fs.rmSync(distDir, { recursive: true, force: true });
  }
  fs.mkdirSync(distDir, { recursive: true });

  // 2. Build Background Service Worker
  console.log('1. Building Background Service Worker...');
  await build({
    root: rootDir,
    configFile: false,
    plugins: [],
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
    },
    build: {
      outDir: distDir,
      emptyOutDir: false,
      lib: {
        entry: resolve(rootDir, 'src/background/index.ts'),
        formats: ['es'],
        fileName: () => 'background/index.js',
      },
    },
  });

  // 3. Build Content Script as standalone IIFE
  console.log('2. Building Content Script (Standalone IIFE)...');
  await build({
    root: rootDir,
    configFile: false,
    plugins: [react()],
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
    },
    build: {
      outDir: distDir,
      emptyOutDir: false,
      lib: {
        entry: resolve(rootDir, 'src/content/index.tsx'),
        name: 'MelanoteContentScript',
        formats: ['iife'],
        fileName: () => 'content/index.js',
      },
      rollupOptions: {
        output: {
          extend: true,
        },
      },
    },
  });

  // 4. Build Auth Callback script
  console.log('3. Building Auth Callback script...');
  await build({
    root: rootDir,
    configFile: false,
    plugins: [],
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
    },
    build: {
      outDir: distDir,
      emptyOutDir: false,
      lib: {
        entry: resolve(rootDir, 'src/auth/callback.ts'),
        name: 'MelanoteAuthCallback',
        formats: ['iife'],
        fileName: () => 'auth/callback.js',
      },
    },
  });

  // 5. Build Popup App
  console.log('4. Building Popup Application...');
  await build({
    root: resolve(rootDir, 'src/popup'),
    configFile: false,
    plugins: [react()],
    base: '',
    build: {
      outDir: resolve(distDir, 'popup'),
      emptyOutDir: false,
      rollupOptions: {
        input: resolve(rootDir, 'src/popup/index.html'),
      },
    },
  });

  // 6. Copy static files (manifest.json, icons, auth-callback.html)
  console.log('5. Copying static extension assets...');
  fs.copyFileSync(
    resolve(rootDir, 'public/manifest.json'),
    resolve(distDir, 'manifest.json')
  );

  fs.copyFileSync(
    resolve(rootDir, 'public/auth-callback.html'),
    resolve(distDir, 'auth-callback.html')
  );

  const iconsSrcDir = resolve(rootDir, 'public/icons');
  const iconsDistDir = resolve(distDir, 'icons');
  if (fs.existsSync(iconsSrcDir)) {
    if (!fs.existsSync(iconsDistDir)) {
      fs.mkdirSync(iconsDistDir, { recursive: true });
    }
    const iconFiles = fs.readdirSync(iconsSrcDir);
    for (const iconFile of iconFiles) {
      fs.copyFileSync(
        resolve(iconsSrcDir, iconFile),
        resolve(iconsDistDir, iconFile)
      );
    }
  }

  console.log('--- Melanote Web Clipper Build Completed Successfully ---');
}

runBuild().catch((err) => {
  console.error('Build failed:', err);
  process.exit(1);
});

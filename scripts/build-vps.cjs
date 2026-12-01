const { execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const vpsPublicDir = path.join(rootDir, 'vps-deploy', 'public');

console.log('Building CBT frontend with VITE_BACKEND_MODE=vps...');
execSync('npx vite build', {
  cwd: rootDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    VITE_BACKEND_MODE: 'vps',
  },
});

if (!fs.existsSync(distDir)) {
  throw new Error(`Build output directory not found: ${distDir}`);
}

fs.rmSync(vpsPublicDir, { recursive: true, force: true });
fs.mkdirSync(vpsPublicDir, { recursive: true });
fs.cpSync(distDir, vpsPublicDir, { recursive: true });

console.log(`Copied VPS frontend build to ${vpsPublicDir}`);

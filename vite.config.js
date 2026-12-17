import { defineConfig } from 'vite';
// base './' — работает и на github.io/<repo>/, и в Capacitor/Electron
export default defineConfig({ base: './', build: { target: 'es2022', outDir: 'dist' }, server: { host: true } });

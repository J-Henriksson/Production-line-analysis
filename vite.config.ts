import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // relative asset paths, so the build works at any URL (GitHub Pages serves it from /<repo>/)
  base: './',
  plugins: [react()],
  server: {
    port: 5291,
    host: true,
    // /api goes to the app server (npm run server), which holds the Databricks credentials
    proxy: { '/api': 'http://localhost:8000' },
  },
  build: {
    rolldownOptions: {
      // jsPDF can also turn HTML and SVG into PDF through three optional libraries. The report
      // is drawn straight into the PDF, so they are never loaded and are left out of the build.
      external: ['html2canvas', 'dompurify', 'canvg'],
    },
  },
});

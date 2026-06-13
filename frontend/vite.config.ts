import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    // Dev proxy: the SPA calls same-origin /api/*, forwarded to the backend.
    proxy: {
      '/api': 'http://localhost:8080',
    },
  },
});

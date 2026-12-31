import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({ plugins: [react()], // Zo blijft light-dark() staan; anders volgen de kleuren alleen het apparaat en niet de keuze in Instellingen.
  build: { target: 'es2022', cssTarget: ['chrome123', 'edge123', 'firefox121', 'safari17.5'], rolldownOptions: { output: { entryFileNames: 'assets/[name].[hash].js', assetFileNames: 'assets/[name].[hash][extname]' } } } });

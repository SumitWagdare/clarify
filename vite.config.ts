import type { IncomingMessage, ServerResponse } from 'node:http';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'clarify-local-api-dev',
      configureServer(server) {
        server.middlewares.use('/api/analyze', async (req, res, next) => {
          try {
            const env = loadEnv('development', process.cwd(), '');
            if (env.AI_PROVIDER) {
              process.env.AI_PROVIDER = env.AI_PROVIDER;
            }
            if (env.NVIDIA_API_KEY) {
              process.env.NVIDIA_API_KEY = env.NVIDIA_API_KEY;
            }
            if (env.GEMINI_API_KEY) {
              process.env.GEMINI_API_KEY = env.GEMINI_API_KEY;
            }
            if (env.MODEL_NAME) {
              process.env.MODEL_NAME = env.MODEL_NAME;
            }
            if (env.DAILY_CALL_CAP) {
              process.env.DAILY_CALL_CAP = env.DAILY_CALL_CAP;
            }
            const mod = (await server.ssrLoadModule('/src/server/analyzeHandler.ts')) as {
              handleAnalyzeRequest: (
                req: IncomingMessage,
                res: ServerResponse
              ) => Promise<void>;
            };
            await mod.handleAnalyzeRequest(req, res);
          } catch (err) {
            next(err);
          }
        });
      }
    }
  ],
  build: {
    outDir: 'dist',
    sourcemap: false
  },
  test: {
    environment: 'node',
    include: ['src/tests/unit/**/*.test.ts', 'src/tests/ui/**/*.test.tsx']
  }
});

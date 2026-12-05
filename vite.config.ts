import path from "path"
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { handleSendOtp } from './api/send-otp.ts'
import { handleVerifyOtp } from './api/verify-otp.ts'

function outlookOtpDevPlugin(mode: string): Plugin {
  return {
    name: 'outlook-otp-dev-api',
    configureServer(server) {
      const env = loadEnv(mode, process.cwd(), '');
      server.middlewares.use(async (req, res, next) => {
        if (req.url !== '/api/send-otp' && req.url !== '/api/verify-otp') {
          return next();
        }
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }

        let raw = '';
        req.on('data', (chunk) => {
          raw += chunk;
        });
        req.on('end', async () => {
          try {
            const body = raw ? JSON.parse(raw) : {};
            const result =
              req.url === '/api/send-otp'
                ? await handleSendOtp(body, env)
                : handleVerifyOtp(body, env);

            res.statusCode = result.status;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(result.data));
          } catch (err: any) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: err?.message || 'Internal server error' }));
          }
        });
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    outlookOtpDevPlugin(mode),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'masked-icon.svg'],
      manifest: {
        name: 'UniMart Campus Marketplace',
        short_name: 'UniMart',
        description: 'The premier student-to-student campus marketplace.',
        theme_color: '#1a1a1a',
        background_color: '#1a1a1a',
        display: 'standalone',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          }
        ]
      }
    })
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}))

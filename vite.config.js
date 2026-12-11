import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createTelegramHandler } from './api/telegram.js'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const telegramHandler = createTelegramHandler({ env })

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'telegram-api',
        configureServer(server) {
          server.middlewares.use('/api/telegram', async (req, res) => {
            const chunks = []
            for await (const chunk of req) {
              chunks.push(chunk)
            }

            req.body = Buffer.concat(chunks).toString('utf8')
            res.status = (statusCode) => {
              res.statusCode = statusCode
              return res
            }
            res.json = (payload) => {
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify(payload))
              return res
            }

            await telegramHandler(req, res)
          })
        },
      },
    ],
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: './src/test/setup.js',
    },
  }
})

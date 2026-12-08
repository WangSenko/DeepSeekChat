import 'dotenv/config'
import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import chatRoute from './routes/chat.js'

if (!process.env.DEEPSEEK_API_KEY) {
  console.error(
    '[fatal] DEEPSEEK_API_KEY is missing. Copy server/.env.example to server/.env and fill it in.',
  )
  process.exit(1)
}

const app = new Hono()

app.use('*', logger())

app.use('*', cors({
    origin: ['http://localhost:5173', 'http://127.0.0.1:5173'],
    allowMethods: ['GET', 'POST', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
}))

app.get('/health', (c) => c.text('ok'))
app.route('/api', chatRoute)

const port = Number(process.env.PORT ?? 3001)
serve({ fetch: app.fetch, port }, (info) => {
    console.log(`[api] 服务已启动: http://localhost:${info.port}`)
})
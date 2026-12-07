import express from 'express';
import 'dotenv/config';
import viewEngine from './configs/viewEngine.js';
import initWebRouter from './routers/WebRouter.js';
import initAPIRoute from './routers/apiRouter.js';
import path from 'path';
import RedisStore from 'connect-redis';
import session from 'express-session';
import { createClient } from 'redis';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import './configs/cleanup.js';
import logger from './configs/logger.js';

const app = express();
const port = process.env.PORT || 3000;
const isProd = process.env.NODE_ENV === 'production';

/* ===================== REVERSE PROXY (RENDER) ===================== */
// Bắt buộc thiết lập trust proxy 1 trên Render để xử lý HTTPS Cookie (secure & sameSite: 'none')
app.set('trust proxy', 1);

/* ===================== CORS ===================== */
const hardcodedOrigins = [
  'http://localhost:3000',
  'http://localhost:3001',
  'http://localhost:8080',
  'https://frontend-electronics-ecommerce-sigma.vercel.app',
];

// Tự động đọc và chuẩn hóa loại bỏ dấu / ở cuối URL từ biến môi trường
const envOrigins = [process.env.FRONTEND_URL, process.env.CLIENT_URL]
  .filter(Boolean)
  .map((url) => url.replace(/\/$/, ''));

const allowedOrigins = Array.from(new Set([...hardcodedOrigins, ...envOrigins]));

app.use(
  cors({
    origin: (origin, callback) => {
      // Cho phép các request Server-to-Server / Postman (không có origin) hoặc thuộc danh sách whitelist
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`CORS blocked for origin: ${origin}`));
      }
    },
    credentials: true,
  })
);

/* ===================== BASIC MIDDLEWARES ===================== */
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(cookieParser()); // Đưa cookieParser lên trên trước Session và Router

app.use('/static', express.static(path.join(process.cwd(), 'public')));
app.use('/images', express.static(path.join(process.cwd(), 'images')));

viewEngine(app);

/* ===================== REDIS ===================== */
const redisConfig = process.env.REDIS_URL
  ? { url: process.env.REDIS_URL }
  : {
      socket: {
        host: process.env.REDIS_HOST || '127.0.0.1',
        port: Number(process.env.REDIS_PORT) || 6379,
      },
    };

const redisClient = createClient(redisConfig);

redisClient.on('error', (err) => {
  logger.error('❌ Redis Error', { error: err.message, stack: err.stack });
});

try {
  await redisClient.connect();
  logger.info('✅ Redis connected successfully');
} catch (err) {
  logger.error('❌ Redis Connection Failed', { error: err.message, stack: err.stack });
}

/* ===================== SESSION ===================== */
const redisStore = new RedisStore({
  client: redisClient,
  prefix: 'myapp:',
});

app.use(
  session({
    store: redisStore,
    secret: process.env.Ad_Session_Secret || 'default_production_session_secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: isProd, // True khi chạy trên Render (HTTPS)
      httpOnly: true,
      maxAge: 1000 * 60 * 60, // 1 giờ
      sameSite: isProd ? 'none' : 'lax', // 'none' cho phép truyền cookie Cross-Domain Vercel -> Render
    },
  })
);

/* ===================== ROUTER ===================== */
initAPIRoute(app);
initWebRouter(app);

/* ===================== START ===================== */
app.listen(port, () => {
  logger.info(`🚀 Server running on port ${port}`);
});
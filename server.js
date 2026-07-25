import express from 'express';
import 'dotenv/config';
import viewEngine from './configs/viewEngine.js';
import initWebRouter from './router/WebRouter.js';
import initAPIRoute from './router/apiRouter.js';
import path from 'path';
import RedisStore from 'connect-redis';
import session from 'express-session';
import { createClient } from 'redis';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import './configs/cleanup.js';
import logger from './configs/logger.js'; // Nhúng logger từ file mới

const app = express();
const port = process.env.PORT || 3000;
const isProd = process.env.NODE_ENV === 'production'; // Bắt buộc phải có để check môi trường Render

// Bắt buộc thêm dòng này để Session hoạt động trên môi trường HTTPS của Render
if (isProd) {
  app.set('trust proxy', 1);
}

/* ===================== MIDDLEWARE ===================== */
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use('/static', express.static(path.join(process.cwd(), 'public')));
app.use('/images', express.static(path.join(process.cwd(), 'images')));

viewEngine(app);

/* ===================== REDIS ===================== */
// Sử dụng lại logic chuẩn từ file cũ: Hỗ trợ cả REDIS_URL (Render) và REDIS_HOST (Local)
const redisClient = createClient(
  process.env.REDIS_URL 
    ? { url: process.env.REDIS_URL } 
    : {
        socket: {
          host: process.env.REDIS_HOST || 'redis',
          port: process.env.REDIS_PORT || 6379,
        },
      }
);

redisClient.on('error', (err) => {
  // Thay thế console.error bằng logger của file mới
  logger.error('❌ Redis Error', { error: err.message, stack: err.stack });
});

await redisClient.connect();
logger.info('✅ Redis connected');

/* ===================== SESSION ===================== */
const redisStore = new RedisStore({
  client: redisClient,
  prefix: 'myapp:',
});

app.use(
  session({
    store: redisStore,
    secret: process.env.Ad_Session_Secret || 'secret-tam-thoi',
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: isProd, // Tự động bật bảo mật cookie nếu trên Render (HTTPS)
      httpOnly: true,
      maxAge: 1000 * 60 * 60, // 1 giờ
      sameSite: isProd ? 'none' : 'lax' // Giúp frontend/backend khác domain vẫn giữ được session
    },
  })
);

/* ===================== CORS ===================== */
const hardcodedOrigins = ['http://localhost:3001', 'http://localhost:8080'];
const envOrigin = process.env.FRONTEND_URL;
const finalOrigins = envOrigin ? [...hardcodedOrigins, envOrigin] : hardcodedOrigins;

app.use(
  cors({
    origin: finalOrigins,
    credentials: true,
  })
);

app.use(cookieParser());

/* ===================== ROUTER ===================== */
initAPIRoute(app);
initWebRouter(app);

/* ===================== START ===================== */
app.listen(port, () => {
  logger.info(`🚀 Example app listening on port ${port}`);
});
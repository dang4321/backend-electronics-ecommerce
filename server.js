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

// Cần thiết để Session Cookie hoạt động trên HTTPS Proxy của Render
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
// Tự động chọn REDIS_URL trên Render hoặc socket config ở Local
const redisClient = createClient(
  process.env.REDIS_URL
    ? { url: process.env.REDIS_URL }
    : {
        socket: {
          host: process.env.REDIS_HOST || 'redis',
          port: Number(process.env.REDIS_PORT) || 6379,
        },
      }
);

redisClient.on('error', (err) => {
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
      secure: isProd, // Bật secure cookie trên môi trường Production (HTTPS)
      httpOnly: true,
      maxAge: 1000 * 60 * 60, // 1 giờ
      sameSite: isProd ? 'none' : 'lax', // Cho phép truyền cookie giữa Vercel và Render
    },
  })
);

/* ===================== CORS ===================== */
const hardcodedOrigins = [
  'http://localhost:3001',
  'http://localhost:8080',
  'https://frontend-electronics-ecommerce-sigma.vercel.app', // Domain Vercel (bỏ dấu / ở cuối)
];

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
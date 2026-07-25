import { Sequelize, DataTypes } from 'sequelize';
import mysql from 'mysql2';
import 'dotenv/config';
import logger from './logger.js'; // Nhúng logger từ file mới

let sequelize;

// DB URL Dành cho Aiven MySQL
if (process.env.DB_URL) {
  sequelize = new Sequelize(process.env.DB_URL, {
    dialect: 'mysql',
    // Bật dòng dưới nếu muốn xem chi tiết câu lệnh SQL trong file log
    // logging: (msg) => logger.debug(msg),
    logging: false,
    dialectOptions: {
      ssl: {
        require: true,
        rejectUnauthorized: false // Bắt buộc để kết nối qua cloud không bị lỗi chứng chỉ
      }
    }
  });
} else {
  // Nếu không có DB_URL thì dùng Local (Dành cho Docker dưới máy bạn)
  sequelize = new Sequelize(
    process.env.DB_NAME || 'doan4',
    process.env.DB_USER || 'root',
    process.env.DB_PASSWORD || 'root',
    {
      host: process.env.DB_HOST || 'mysql',
      dialect: process.env.DB_DIALECT || 'mysql',
      // logging: (msg) => logger.debug(msg),
      logging: false,
    }
  );
}

// Test kết nối và sử dụng logger để ghi nhận trạng thái
sequelize.authenticate()
  .then(() => logger.info('✅ Database MySQL connected successfully'))
  .catch((err) => logger.error('❌ MySQL Connection Error', { error: err.message, stack: err.stack }));

export { sequelize, DataTypes };
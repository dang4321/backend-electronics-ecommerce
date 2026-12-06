import { Sequelize, DataTypes } from 'sequelize';
import 'dotenv/config'; // Nạp biến môi trường từ .env
import logger from './logger.js';

let sequelize;

// Ưu tiên lấy DATABASE_URL từ Layerbase (Cloud) hoặc DB_URL từ Render
const dbUrl = process.env.DATABASE_URL || process.env.DB_URL;

if (dbUrl) {
  // Cấu hình cho Cloud MariaDB / MySQL (Layerbase / Render)
  sequelize = new Sequelize(dbUrl, {
    dialect: 'mysql', // MariaDB 11.8 tương thích hoàn toàn với dialect mysql
    logging: false,
    dialectOptions: {
      ssl: {
        require: true,
        rejectUnauthorized: false // Cho phép kết nối SSL tới Cloud Layerbase
      }
    },
    pool: {
      max: 5,        // Giới hạn pool kết nối cho gói Free Tier
      min: 0,
      acquire: 30000,
      idle: 10000
    }
  });
} else {
  // Cấu hình chạy Local (XAMPP phpMyAdmin)
  sequelize = new Sequelize(
    process.env.DB_NAME || 'electronics_ecommerce',
    process.env.DB_USER || 'root',
    process.env.DB_PASSWORD || '',
    {
      host: process.env.DB_HOST || 'localhost',
      port: process.env.DB_PORT || 3306,
      dialect: 'mysql',
      logging: false,
    }
  );
}

// Kiểm tra trạng thái kết nối
sequelize.authenticate()
  .then(() => logger.info('✅ Database Layerbase MariaDB connected successfully'))
  .catch((err) => logger.error('❌ Database Connection Error', { error: err.message, stack: err.stack }));

export { sequelize, DataTypes };
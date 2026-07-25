import { PendingUsers } from '../models/PendingUserModel.js';
import cron from 'node-cron';
import { Op } from 'sequelize';
import logger from './logger.js'; // Import logger cùng cấp

// Chạy mỗi giờ
cron.schedule('0 * * * *', async () => {
  try {
    const deleted = await PendingUsers.destroy({
      where: {
        expiresAt: { [Op.lt]: new Date() },
      },
    });
    
    // TỐI ƯU: Chỉ ghi log nếu thực sự có user bị xóa để tránh rác file log mỗi giờ
    if (deleted > 0) {
      logger.info(`Deleted ${deleted} expired pending users`, { action: 'cron_cleanup' });
    }
  } catch (error) {
    logger.error('Error cleaning up expired pending users', { error: error.message, stack: error.stack });
  }
});
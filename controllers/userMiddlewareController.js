import express from "express";
import userModel from '../models/userModel.js'; 
import notificationModel from '../models/notificationModel.js'; 
import dotenv from 'dotenv/config';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import fs from 'fs';
import path from 'path';
import logger from '../configs/logger.js';

// Cấu hình Cookie chuẩn Cross-Domain (Vercel -> Render)
const isProduction = process.env.NODE_ENV === 'production';
const getCookieOptions = () => ({
    httpOnly: true,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 ngày
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax'
});

const userLoginAPI = async (req, res) => {
    const { username, password } = req.body;
  
    if (!username || !password) {
      logger.warn('Đăng nhập thất bại: Thiếu username hoặc password');
      return res.status(400).json({ message: 'Missing username or password' });
    }
  
    try {
      const user = await userModel.getUserByUsernameAPI(username);
      if (!user) {
        logger.warn('Đăng nhập thất bại: Tài khoản không tồn tại', { username });
        return res.status(409).json({ errCode: 1, message: 'Tài khoản và mật khẩu không đúng.' });
      }
  
      if (user.status !== 'active') {
        logger.warn('Đăng nhập thất bại: Tài khoản bị khóa', { username, status: user.status });
        return res.status(403).json({ errCode: 2, message: 'Tài khoản đã bị khóa hoặc không hoạt động.' });
      }
  
      const match = await bcrypt.compare(password, user.password);
      if (!match) {
        logger.warn('Đăng nhập thất bại: Sai mật khẩu', { username });
        return res.status(409).json({ errCode: 1, message: 'Tài khoản và mật khẩu không đúng.' });
      }
  
      const payload = {
        userId: user.user_id,
        username: user.username,
        role: user.role,
        fullname: user.fullname,
        avatar: user.avatar
      };
  
      const accessToken = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '15m' });
      const refreshToken = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '7d' });
  
      logger.info('Đăng nhập API thành công', { username, userId: user.user_id });
      
      res.cookie('jwt', refreshToken, getCookieOptions());
      return res.status(200).json({ accessToken });
    } catch (error) {
      logger.error('Lỗi trong userLoginAPI', { error: error.message, stack: error.stack, username });
      return res.status(500).json({ message: 'Internal server error' });
    }
};

const refreshTokenAPI = (req, res) => {
    const token = req.cookies.jwt;
    if (!token) {
      logger.warn('Làm mới token thất bại: Không có refresh token trong cookie');
      return res.status(401).json({ message: 'Vui lòng đăng nhập lại.' });
    }
  
    const decoded = verifyToken(token);
    if (!decoded) {
      logger.warn('Làm mới token thất bại: Refresh token không hợp lệ hoặc hết hạn');
      return res.status(403).json({ message: 'Refresh token không hợp lệ, vui lòng đăng nhập lại.' });
    }
  
    const payload = {
      userId: decoded.userId,
      username: decoded.username,
      role: decoded.role,
      fullname: decoded.fullname,
      avatar: decoded.avatar
    };
  
    const accessToken = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '15m' });
    logger.info('Làm mới Access Token thành công', { username: decoded.username });
    return res.json({ accessToken });
};

const verifyToken = (token) => {
    if (!token || token.split('.').length !== 3) {
        logger.warn('Định dạng JWT không hợp lệ', { token: token ? `${token.substring(0, 10)}...` : 'null' });
        return null;
    }
    const key = process.env.JWT_SECRET;
    try {
        return jwt.verify(token, key);
    } catch (err) {
        logger.error('Lỗi khi verify JWT', { error: err.message, stack: err.stack });
        return null;
    }
};

const userMiddlewareAPI = (req, res, next) => {
    const authHeader = req.headers.authorization; 

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        logger.warn('Middleware: Không tìm thấy Access Token hoặc sai định dạng', { path: req.originalUrl });
        return res.status(401).json({
            errCode: 1,
            message: 'Vui lòng đăng nhập để tiếp tục.'
        });
    }

    const token = authHeader.split(' ')[1]; 
    const decoded = verifyToken(token);

    if (!decoded) {
        logger.warn('Middleware: Access Token không hợp lệ hoặc đã hết hạn', { path: req.originalUrl });
        return res.status(401).json({
            errCode: 1,
            message: 'Token không hợp lệ hoặc đã hết hạn.'
        });
    }
    
    req.user = decoded; 

    const usernameInUrl = req.params.username;
    if (usernameInUrl) {
        if (decoded.role !== 'admin' && usernameInUrl !== decoded.username) {
            logger.warn('Middleware: Truy cập trái phép vào tài khoản người khác', { tokenUser: decoded.username, targetUser: usernameInUrl });
            return res.status(403).json({
                errCode: 1,
                message: 'Bạn chỉ có thể thao tác trên tài khoản của mình.'
            });
        }
    }
    
    next();
};

const getAccountAPI = (req, res) => {
  try {
    if (req.user) {
      return res.status(200).json({
        errCode: 0,
        message: 'Thành công',
        data: {
          user: req.user.username,
          fullname: req.user.fullname,
          avatar: req.user.avatar,
        },
      });
    }
    logger.warn('getAccountAPI: Không có req.user');
    return res.status(401).json({
      errCode: 1,
      message: 'Không lấy được thông tin người dùng',
    });
  } catch (error) {
    logger.error('Lỗi khi lấy thông tin tài khoản', { error: error.message, stack: error.stack, username: req.user?.username });
    return res.status(500).json({
      errCode: 1,
      message: 'Có lỗi xảy ra khi lấy thông tin tài khoản',
    });
  }
};

const userLogoutAPI = (req, res) => {
    logger.info('Người dùng đăng xuất', { username: req.user?.username });
    res.clearCookie('jwt', getCookieOptions());
    return res.status(200).json({
        errCode: 0,
        message: "Đăng xuất thành công.",
    });
};

const getdetailUserbyUsernameAPI = async (req, res) => {
    let data = await userModel.getDetailUserByUsernameAPI(req.params.username);
    return res.status(200).json({
      errCode: 0,
      message: "Success",
      detailuser: data
    });
};

const addUserAPI = async (req, res) => {
  try {
    const { username, password, fullname, email, phone } = req.body;
    const avatar = req.file?.filename || null;

    if (!username || !password || !fullname || !email || !phone) {
      logger.warn('Đăng ký thất bại: Thiếu thông tin', { body: req.body });
      if (avatar) await deleteUserImage(avatar);
      return res.status(400).json({
        errCode: 1,
        message: 'Vui lòng điền đầy đủ: Tên đăng nhập, mật khẩu, họ tên, email và số điện thoại!',
        detailuser: null,
      });
    }

    await userModel.addPendingUserAPI(username, password, fullname, email, phone);
    logger.info('Đăng ký thành công (Chờ xác nhận email)', { username, email });

    if (avatar) await deleteUserImage(avatar);

    return res.status(200).json({
      errCode: 0,
      message: 'Đăng ký thành công! Vui lòng kiểm tra email để xác nhận tài khoản.',
      detailuser: { username, fullname, email, phone },
    });
  } catch (error) {
    logger.error('Lỗi khi đăng ký người dùng', { error: error.message, stack: error.stack, username: req.body.username });
    if (req.file?.filename) await deleteUserImage(req.file.filename);

    return res.status(400).json({
      errCode: 1,
      message: error.message || 'Có lỗi xảy ra khi đăng ký người dùng. Vui lòng thử lại sau.',
      detailuser: null,
    });
  }
};

const getEmailVerifyUserAPI = async (req, res) => {
  try {
    const { token } = req.query;

    if (!token) {
      logger.warn('Xác nhận email thất bại: Thiếu token');
      return res.render('verifyEmail', {
        message: 'Token xác nhận không hợp lệ!',
      });
    }

    const user = await userModel.confirmUserAPI(token);
    logger.info('Xác nhận email người dùng thành công', { token: `${token.substring(0, 10)}...` });

    return res.render('verifyEmail', {
      message: 'Xác nhận email thành công! Bạn có thể đăng nhập.',
    });
  } catch (error) {
    logger.error('Lỗi khi xác nhận email', { error: error.message, stack: error.stack });
    return res.render('verifyEmail', {
      message: error.message || 'Có lỗi xảy ra khi xác nhận email. Vui lòng thử lại.',
    });
  }
};

const addGoogleUserAPI = async (req, res) => {
  try {
    const { googleId, email, fullname } = req.body;
    logger.info('Yêu cầu đăng nhập/đăng ký Google', { email, googleId });

    if (!googleId || !email) {
      logger.warn('Đăng nhập Google thất bại: Thiếu thông tin bắt buộc', { email });
      return res.status(400).json({
        errCode: 1,
        message: 'Google ID và email là bắt buộc!',
        detailuser: null,
      });
    }

    const result = await userModel.addGoogleUserAPI(googleId, email, fullname);
    if (!result) {
      logger.error('Thêm/Cập nhật người dùng Google thất bại tại Model', { email });
      return res.status(400).json({
        errCode: 1,
        message: 'Thêm/cập nhật người dùng thất bại, vui lòng thử lại.',
        detailuser: null,
      });
    }

    const payload = {
      userId: result.user_id,
      username: result.username,
      role: result.role || 0,
      fullname: result.fullname,
      avatar: result.avatar,
    };

    const refreshToken = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '7d' });

    res.cookie('jwt', refreshToken, getCookieOptions());

    const accessToken = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '15m' });

    logger.info('Đăng nhập Google thành công', { username: result.username, email });
    return res.status(200).json({
      errCode: 0,
      message: 'Thêm/cập nhật người dùng thành công!',
      detailuser: result,
      accessToken,
    });
  } catch (error) {
    logger.error('Lỗi khi thêm/cập nhật người dùng Google', { error: error.message, stack: error.stack, email: req.body.email });
    return res.status(400).json({
      errCode: 1,
      message: error.message || 'Có lỗi xảy ra khi xử lý người dùng. Vui lòng thử lại sau.',
      detailuser: null,
    });
  }
};

const deleteUserImage = (filename) => {
  if (!filename) return;
  try {
    const filePath = path.resolve(`images/useravatar/${filename}`);
    if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        logger.info('Đã xóa ảnh avatar người dùng', { filename });
    }
  } catch (error) {
    logger.error('Lỗi khi xóa ảnh avatar', { error: error.message, filename });
  }
};

const updateUserAPI = async (req, res) => {
  try {
      const {
          username,
          fullname,
          email,
          phone,
          address,
          sex,
          dateOfBirth,
          role,
          status,
          provider,
      } = req.body;

      if (!username) {
          logger.warn('API Cập nhật người dùng thất bại: Thiếu username');
          throw new Error("Thiếu thông tin bắt buộc: username.");
      }

      const oldUser = await userModel.getUserByUsername(username);
      if (!oldUser) {
          logger.warn('API Cập nhật người dùng thất bại: Người dùng không tồn tại', { username });
          throw new Error("Người dùng không tồn tại.");
      }

      let newAvatar = oldUser.avatar;
      if (req.file) {
          newAvatar = req.file.filename;
          if (oldUser.avatar && newAvatar !== oldUser.avatar) {
              await deleteUserImage(oldUser.avatar);
          }
      }

      const updateFields = {
          username,
          fullname: fullname || oldUser.fullname,
          email: email || oldUser.email,
          phone: phone || oldUser.phone,
          address: address || oldUser.address,
          sex: sex || oldUser.sex,
          dateOfBirth: dateOfBirth || oldUser.dateOfBirth,
          role: role !== undefined ? role : oldUser.role,
          status: status || oldUser.status,
          provider: provider || oldUser.provider,
          avatar: newAvatar,
      };

      const updatedUser = await userModel.updateUserAPI(username, updateFields);
      logger.info('API Cập nhật người dùng thành công', { username });

      try {
        const userId = oldUser.user_id || oldUser.id;
        if (userId) {
          await notificationModel.createNotification({
            user_id: userId,
            title: 'Cập nhật thông tin cá nhân',
            message: 'Thông tin tài khoản của bạn đã được cập nhật thành công.',
            type: 'account',
            created_by: 'system',
            link: `/account/${username}`
          });
        }
      } catch (notiErr) {
        logger.error('Lỗi khi gửi thông báo cập nhật thông tin cho User', { error: notiErr.message, username });
      }

      return res.status(200).json({
          errCode: 0,
          message: "Cập nhật người dùng thành công.",
          detailuser: updatedUser,
      });
  } catch (error) {
      logger.error("Lỗi cập nhật người dùng API", { error: error.message, stack: error.stack, body: req.body });
      if (req.file) {
          await deleteUserImage(req.file.filename);
      }
      return res.status(400).json({
          errCode: 1,
          message: error.message || 'Có lỗi xảy ra khi xử lý người dùng. Vui lòng thử lại sau.',
          detailuser: null,
      });
  }
};

const changePasswordAPI = async (req, res) => {
  try {
      const { oldPassword, newPassword, confirmPassword } = req.body;
      const username = req.user.username;

      if (!newPassword || !confirmPassword) {
          logger.warn('Đổi mật khẩu thất bại: Thiếu mật khẩu mới/xác nhận', { username });
          return res.status(400).json({
              errCode: 1,
              message: 'Vui lòng cung cấp mật khẩu mới và xác nhận mật khẩu!',
          });
      }

      if (newPassword !== confirmPassword) {
          logger.warn('Đổi mật khẩu thất bại: Mật khẩu xác nhận không khớp', { username });
          return res.status(400).json({
              errCode: 1,
              message: 'Mật khẩu mới và xác nhận mật khẩu không khớp!',
          });
      }

      if (newPassword.length < 6) {
          logger.warn('Đổi mật khẩu thất bại: Mật khẩu quá ngắn', { username });
          return res.status(400).json({
              errCode: 1,
              message: 'Mật khẩu mới phải có ít nhất 6 ký tự!',
          });
      }

      const user = await userModel.getUserByUsernameAPI(username);
      if (!user) {
          logger.warn('Đổi mật khẩu thất bại: Người dùng không tồn tại', { username });
          return res.status(404).json({
              errCode: 1,
              message: 'Người dùng không tồn tại!',
          });
      }

      if (user.password !== 'google-auth' && !oldPassword) {
          logger.warn('Đổi mật khẩu thất bại: Thiếu mật khẩu cũ', { username });
          return res.status(400).json({
              errCode: 1,
              message: 'Vui lòng cung cấp mật khẩu cũ!',
          });
      }

      const result = await userModel.changePasswordAPI(username, oldPassword, newPassword);
      logger.info('Đổi mật khẩu thành công', { username });

      return res.status(200).json({
          errCode: 0,
          message: result.message,
      });
  } catch (error) {
      logger.error('Lỗi khi đổi mật khẩu', { error: error.message, stack: error.stack, username: req.user?.username });
      return res.status(400).json({
          errCode: 1,
          message: error.message || 'Có lỗi xảy ra khi đổi mật khẩu. Vui lòng thử lại sau.',
      });
  }
};

const requestPasswordResetAPI = async (req, res) => {
  try {
      const { usernameOrEmail } = req.body;

      if (!usernameOrEmail) {
          logger.warn('Yêu cầu đặt lại MK thất bại: Không có username/email');
          return res.status(400).json({
              errCode: 1,
              message: 'Vui lòng cung cấp username hoặc email!',
          });
      }

      const result = await userModel.requestPasswordResetAPI(usernameOrEmail);
      logger.info('Yêu cầu đặt lại mật khẩu thành công', { usernameOrEmail });

      return res.status(200).json({
          errCode: 0,
          message: result.message,
      });
  } catch (error) {
      logger.error('Lỗi khi yêu cầu đặt lại mật khẩu', { error: error.message, stack: error.stack, usernameOrEmail: req.body.usernameOrEmail });
      return res.status(400).json({
          errCode: 1,
          message: error.message || 'Có lỗi xảy ra khi yêu cầu đặt lại mật khẩu. Vui lòng thử lại sau.',
      });
  }
};

const getResetPasswordAPI = async (req, res) => {
  try {
      const { token } = req.query;

      if (!token) {
          logger.warn('Render form đặt lại MK thất bại: Thiếu token');
          return res.render('resetPassword', {
              errorMessage: 'Liên kết không hợp lệ. Vui lòng thử lại!',
              successMessage: null,
              token: null,
          });
      }

      await userModel.verifyResetTokenAPI(token);

      return res.render('resetPassword', {
          errorMessage: null,
          successMessage: null,
          token,
      });
  } catch (error) {
      logger.error('Lỗi khi hiển thị form đặt lại mật khẩu', { error: error.message, stack: error.stack, token: req.query.token });
      return res.render('resetPassword', {
          errorMessage: error.message || 'Có lỗi xảy ra. Vui lòng thử lại sau!',
          successMessage: null,
          token: null,
      });
  }
};

const resetPasswordAPI = async (req, res) => {
  try {
      const { token, newPassword, confirmPassword } = req.body;

      if (!token || !newPassword || !confirmPassword) {
          logger.warn('Xác nhận đặt lại MK thất bại: Thiếu dữ liệu');
          return res.render('resetPassword', {
              errorMessage: 'Vui lòng cung cấp token, mật khẩu mới và xác nhận mật khẩu!',
              successMessage: null,
              token,
          });
      }

      if (newPassword !== confirmPassword) {
          logger.warn('Xác nhận đặt lại MK thất bại: Mật khẩu không khớp');
          return res.render('resetPassword', {
              errorMessage: 'Mật khẩu mới và xác nhận mật khẩu không khớp!',
              successMessage: null,
              token,
          });
      }

      if (newPassword.length < 6) {
          logger.warn('Xác nhận đặt lại MK thất bại: Mật khẩu quá ngắn');
          return res.render('resetPassword', {
              errorMessage: 'Mật khẩu mới phải có ít nhất 6 ký tự!',
              successMessage: null,
              token,
          });
      }

      const result = await userModel.resetPasswordAPI(token, newPassword);
      logger.info('Đặt lại mật khẩu thành công qua Token');

      return res.render('resetPassword', {
          errorMessage: null,
          successMessage: result.message,
          token: null,
      });
  } catch (error) {
      logger.error('Lỗi khi xử lý form đặt lại mật khẩu', { error: error.message, stack: error.stack });
      return res.render('resetPassword', {
          errorMessage: error.message || 'Có lỗi xảy ra khi đặt lại mật khẩu. Vui lòng thử lại sau!',
          token: req.body.token || null,
      });
  }
};

export default {
    userMiddlewareAPI,
    userLoginAPI,
    getAccountAPI,
    getdetailUserbyUsernameAPI,
    userLogoutAPI,
    refreshTokenAPI,
    addUserAPI,
    getEmailVerifyUserAPI,
    addGoogleUserAPI,
    updateUserAPI,
    changePasswordAPI,
    requestPasswordResetAPI,
    resetPasswordAPI,
    getResetPasswordAPI
};
import nodemailer from 'nodemailer';
import 'dotenv/config';
import logger from './logger.js';

// Lấy URL từ biến môi trường (Render)
const BACKEND_URL = process.env.BACKEND_URL;

const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 465,           // Bắt buộc giữ 465 cho môi trường cloud
  secure: true,        // Đi kèm với port 465
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// Xác nhận email
const sendVerificationEmail = async (email, verificationToken) => {
  try {
    // Dùng BACKEND_URL thay vì localhost
    const verificationUrl = `${BACKEND_URL}/api/v1/verifyemail?token=${verificationToken}`;
    
    const mailOptions = {
      from: `"ESHOP" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: 'Xác nhận email đăng ký',
      html: `
        <h3>Xác nhận tài khoản của bạn</h3>
        <p>Vui lòng nhấp vào liên kết dưới đây để xác nhận email (hết hạn sau 24 giờ):</p>
        <a href="${verificationUrl}">${verificationUrl}</a>
      `,
    };

    const info = await transporter.sendMail(mailOptions);
    logger.info('Verification email sent', { email, messageId: info.messageId });
    return info;
  } catch (error) {
    logger.error('Error sending verification email', { email, error: error.message });
    throw error;
  }
};

// Xác nhận đơn hàng
const sendOrderConfirmationEmail = async (email, orderId, userName, totalPrice, address, phone) => {
  try {
    const mailOptions = {
      from: `"ESHOP" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: 'Xác nhận đơn hàng thành công',
      html: `
        <h3>Xin chào ${userName},</h3>
        <p>Cảm ơn bạn đã đặt hàng tại ESHOP! Đơn hàng của bạn đã được ghi nhận với thông tin sau:</p>
        <ul>
          <li><strong>Mã đơn hàng:</strong> ${orderId}</li>
          <li><strong>Tổng giá trị:</strong> ${totalPrice.toFixed(2)} VND</li>
          <li><strong>Địa chỉ giao hàng:</strong> ${address}</li>
          <li><strong>Số điện thoại:</strong> ${phone}</li>
        </ul>
        <p>Chúng tôi sẽ xử lý đơn hàng và thông báo đến bạn sớm nhất. Nếu có thắc mắc, vui lòng liên hệ qua email này.</p>
        <p>Trân trọng,</p>
        <p>Đội ngũ ESHOP</p>
      `,
    };

    const info = await transporter.sendMail(mailOptions);
    logger.info('Order confirmation email sent', { email, orderId, messageId: info.messageId });
    return info;
  } catch (error) {
    logger.error('Error sending order confirmation email', { email, orderId, error: error.message });
    throw error;
  }
};

// Xác nhận ZaloPay
const sendZaloPayConfirmationEmail = async (email, orderId, userName, totalPrice, address, phone, paymentTime) => {
  try {
    const formattedPaymentTime = new Date(paymentTime).toLocaleString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
    });
    const mailOptions = {
      from: `"ESHOP" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: 'Xác nhận thanh toán đơn hàng qua ZaloPay',
      html: `
        <h3>Xin chào ${userName},</h3>
        <p>Thanh toán đơn hàng của bạn qua ZaloPay đã hoàn tất! Dưới đây là thông tin chi tiết:</p>
        <ul>
          <li><strong>Mã đơn hàng:</strong> ${orderId}</li>
          <li><strong>Tổng giá trị:</strong> ${totalPrice.toFixed(2)} VND</li>
          <li><strong>Phương thức thanh toán:</strong> ZaloPay</li>
          <li><strong>Thời gian thanh toán:</strong> ${formattedPaymentTime}</li>
          <li><strong>Địa chỉ giao hàng:</strong> ${address}</li>
          <li><strong>Số điện thoại:</strong> ${phone}</li>
        </ul>
        <p>Đơn hàng của bạn đang được xử lý. Chúng tôi sẽ thông báo khi đơn hàng được giao. Nếu có thắc mắc, vui lòng liên hệ qua email này.</p>
        <p>Trân trọng,</p>
        <p>Đội ngũ ESHOP</p>
      `,
    };

    const info = await transporter.sendMail(mailOptions);
    logger.info('ZaloPay confirmation email sent', { email, orderId, messageId: info.messageId });
    return info;
  } catch (error) {
    logger.error('Error sending ZaloPay confirmation email', { email, orderId, error: error.message });
    throw error;
  }
};

// Yêu cầu đặt lại mật khẩu
const sendPasswordResetEmail = async (email, resetToken) => {
  try {
    // Dùng BACKEND_URL thay vì localhost
    const resetUrl = `${BACKEND_URL}/api/v1/reset-password?token=${resetToken}`;
    
    const mailOptions = {
      from: `"ESHOP" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: 'Yêu cầu đặt lại mật khẩu',
      html: `
        <h3>Đặt lại mật khẩu</h3>
        <p>Bạn đã yêu cầu đặt lại mật khẩu. Vui lòng nhấp vào liên kết dưới đây để đặt lại mật khẩu (liên kết hết hạn sau 1 giờ):</p>
        <a href="${resetUrl}">${resetUrl}</a>
        <p>Nếu bạn không yêu cầu đặt lại mật khẩu, vui lòng bỏ qua email này.</p>
      `,
    };

    const info = await transporter.sendMail(mailOptions);
    logger.info('Password reset email sent', { email, messageId: info.messageId });
    return info;
  } catch (error) {
    logger.error('Error sending password reset email', { email, error: error.message });
    throw error;
  }
};

export { sendVerificationEmail, sendOrderConfirmationEmail, sendZaloPayConfirmationEmail, sendPasswordResetEmail };
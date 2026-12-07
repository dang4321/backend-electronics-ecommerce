import express from 'express';
import ProductController from '../controllers/ProductController.js';
import CategoryController from '../controllers/CategoryController.js';
import BrandController from '../controllers/BrandController.js';
import userMiddlewareController from '../controllers/userMiddlewareController.js';
import orderController from '../controllers/OrderController.js';
import VoucherController from '../controllers/VoucherController.js';
import StoreController from '../controllers/StoreController.js';
import NewsController from '../controllers/NewsController.js';
import upload from '../configs/upload.js';
import ReviewController from '../controllers/ReviewController.js';
import NotificationController from '../controllers/NotificationController.js';
import NotificationSettingController from '../controllers/NotificationSettingController.js';

import { getCollaborativeRecommendationsController, getProductBasedRecommendationsController, getPopularityBasedRecommendationsController } from '../controllers/RecommendController.js';

const router = express.Router();

const initAPIRoute = (app) => {

    // Sản phẩm trang chủ
    router.get('/latestproducts/:id', ProductController.getLatestProductsAPI);
    router.get('/latestproducts', ProductController.getLatestProductsAPI);
    router.get('/listlatestproduct', ProductController.listLatestProductAPI);

    // Chi tiết sản phẩm
    router.get('/productdetail/:id', ProductController.getProductDetailAPI);

    // Danh mục & Thương hiệu
    router.get('/listcategory', CategoryController.getAllCategoryAPI);
    router.get('/listbrand', BrandController.getAllBrandAPI);

    // Danh sách sản phẩm
    router.get('/listproduct', ProductController.listProductAPI);

    // Đăng nhập, Đăng xuất, Refresh Token
    router.post('/login', userMiddlewareController.userLoginAPI);
    router.get('/refresh-token', userMiddlewareController.refreshTokenAPI);
    // Bỏ middleware xác thực tại route /logout
    router.get('/logout', userMiddlewareController.userLogoutAPI);
    router.get('/account', userMiddlewareController.userMiddlewareAPI, userMiddlewareController.getAccountAPI);
    router.get('/detailuserbyusername/:username', userMiddlewareController.userMiddlewareAPI, userMiddlewareController.getdetailUserbyUsernameAPI);

    // Đơn hàng & ZaloPay
    router.post('/addorder', userMiddlewareController.userMiddlewareAPI, orderController.addOrderAPI);
    router.post('/zalopay-callback', orderController.zalopayCallback);
    router.get('/query-zalopay/:app_trans_id', orderController.queryOrderStatus);
    router.get('/listorder/', userMiddlewareController.userMiddlewareAPI, orderController.listOrderAPI);
    router.get('/orderdetail/:orderid', userMiddlewareController.userMiddlewareAPI, orderController.getDetailOrderbyIdAPI);

    // Voucher
    router.post('/applyvoucher', VoucherController.applyVoucherAPI);

    // Vị trí cửa hàng
    router.get('/liststore', StoreController.getAllStoresAPI);

    // Đăng ký & Xác thực Email
    router.post('/register/', userMiddlewareController.addUserAPI);
    router.get('/verifyemail', userMiddlewareController.getEmailVerifyUserAPI);

    // Đăng nhập Google
    router.post('/google', userMiddlewareController.addGoogleUserAPI);

    // Tin tức
    router.get('/latestnews', NewsController.getLatestNewsAPI);
    router.get('/listnews', NewsController.listNewsAPI);
    router.get('/detailnews/:newsid', NewsController.getNewsByIdAPI);

    // Cập nhật người dùng & Quên mật khẩu
    router.patch('/updateuser', userMiddlewareController.userMiddlewareAPI, upload('useravatar').single('avatar'), userMiddlewareController.updateUserAPI);
    router.post('/change-password', userMiddlewareController.userMiddlewareAPI, userMiddlewareController.changePasswordAPI);
    router.post('/request-password-reset', userMiddlewareController.requestPasswordResetAPI);
    router.get('/reset-password', userMiddlewareController.getResetPasswordAPI);
    router.post('/reset-password', userMiddlewareController.resetPasswordAPI);

    // Gợi ý sản phẩm
    router.get('/recommend/collaborative/:username?', getCollaborativeRecommendationsController);
    router.get('/recommend/product-based/:productId', getProductBasedRecommendationsController);
    router.get('/recommend/popularity-based', getPopularityBasedRecommendationsController);

    // Đánh giá sản phẩm
    router.post('/review', userMiddlewareController.userMiddlewareAPI, ReviewController.addReviewAPI);
    router.put('/review', userMiddlewareController.userMiddlewareAPI, ReviewController.updateReviewAPI);
    router.get('/reviews/:product_id', ReviewController.getReviewsByProductAPI);
    router.get('/user-review', userMiddlewareController.userMiddlewareAPI, ReviewController.getUserReviewAPI);
    router.get('/latestreviews', ReviewController.getLatestReviewsAPI);

    // Thông báo người dùng
    router.get('/user-notifications', userMiddlewareController.userMiddlewareAPI, NotificationController.getUserNotificationsAPI);
    router.get('/user-notifications/unread-count', userMiddlewareController.userMiddlewareAPI, NotificationController.getUnreadCountAPI);
    router.patch('/user-notifications/read/:id', userMiddlewareController.userMiddlewareAPI, NotificationController.markReadAPI);
    router.patch('/user-notifications/read-all', userMiddlewareController.userMiddlewareAPI, NotificationController.markAllReadAPI);

    // Cài đặt thông báo
    router.get('/user-notification-settings', userMiddlewareController.userMiddlewareAPI, NotificationSettingController.getUserSettingsAPI);
    router.patch('/user-notification-settings', userMiddlewareController.userMiddlewareAPI, NotificationSettingController.updateUserSettingsAPI);

    return app.use('/api/v1', router);
};

export default initAPIRoute;
import { Review } from '../models/reviewModel.js';
import { Order } from '../models/orderModel.js';
import { OrderDetail } from '../models/orderdetailModel.js';
import { User } from '../models/userModel.js';
import { Product } from '../models/productModel.js';
import notificationModel from '../models/notificationModel.js';
import { Op, fn, col } from 'sequelize';
import logger from '../configs/logger.js';

const addReviewAPI = async (req, res) => {
  const { order_id, product_id, username, rating, comment } = req.body;
  logger.info('Yêu cầu thêm đánh giá', { body: req.body });

  // Validate inputs
  if (!username) {
    logger.warn('Thêm đánh giá thất bại: Tên người dùng trống');
    return res.status(400).json({
      errCode: 1,
      message: 'Tên người dùng không được cung cấp.',
    });
  }

  if (!product_id) {
    logger.warn('Thêm đánh giá thất bại: ID sản phẩm trống');
    return res.status(400).json({
      errCode: 1,
      message: 'ID sản phẩm không được cung cấp.',
    });
  }

  if (!order_id) {
    logger.warn('Thêm đánh giá thất bại: ID đơn hàng trống');
    return res.status(400).json({
      errCode: 1,
      message: 'ID đơn hàng không được cung cấp.',
    });
  }

  try {
    const user = await User.findOne({
      where: { username },
    });

    if (!user) {
      logger.warn('Thêm đánh giá thất bại: Người dùng không tồn tại', { username });
      return res.status(400).json({
        errCode: 1,
        message: 'Người dùng không tồn tại.',
      });
    }

    const user_id = user.user_id;

    const order = await Order.findOne({
      where: { order_id, user_id, status: 'delivered', status_payment: 'paid' },
    });

    if (!order) {
      logger.warn('Thêm đánh giá thất bại: Đơn hàng không hợp lệ', { order_id, user_id });
      return res.status(400).json({
        errCode: 1,
        message: 'Không thể đánh giá: Đơn hàng không hợp lệ hoặc chưa hoàn tất.',
      });
    }

    const orderDetail = await OrderDetail.findOne({
      where: { order_id, product_id },
    });

    if (!orderDetail) {
      logger.warn('Thêm đánh giá thất bại: Sản phẩm không thuộc đơn hàng', { order_id, product_id });
      return res.status(400).json({
        errCode: 1,
        message: 'Sản phẩm không thuộc đơn hàng này.',
      });
    }

    const existingReview = await Review.findOne({
      where: { order_id, product_id, user_id },
    });

    if (existingReview) {
      logger.warn('Thêm đánh giá thất bại: Đã đánh giá trước đó', { order_id, product_id, user_id });
      return res.status(400).json({
        errCode: 1,
        message: 'Bạn đã đánh giá sản phẩm này cho đơn hàng này.',
      });
    }

    const review = await Review.create({
      user_id,
      product_id,
      order_id,
      rating,
      comment,
    });

    await OrderDetail.update(
      { isReviewed: true },
      { where: { order_id, product_id } }
    );

    //XỬ LÝ THÔNG BÁO TỰ ĐỘNG KHI THÊM ĐÁNH GIÁ
    try {
      // 1. Thông báo cho KHÁCH HÀNG (Dẫn đường dẫn chính xác tới /detailproduct/:id)
      await notificationModel.createNotification({
        user_id: user_id,
        title: 'Cảm ơn bạn đã đánh giá!',
        message: `Bạn vừa gửi đánh giá (${rating}⭐) cho sản phẩm thuộc đơn hàng #${order_id}. Cảm ơn phản hồi của bạn!`,
        type: 'account',
        created_by: 'system',
        link: `/detailproduct/${product_id}` // 🟢 Đã cập nhật đúng Route frontend
      });

      // 2. Thông báo cho QUẢN TRỊ VIÊN (Admin Dashboard)
      await notificationModel.createNotification({
        user_id: null,
        title: 'Đánh giá sản phẩm mới',
        message: `Khách hàng ${user.fullname || user.username} (ID: #${user_id}) vừa gửi đánh giá (${rating}⭐) cho sản phẩm (ID: #${product_id}) thuộc đơn hàng #${order_id}.`,
        type: 'system',
        created_by: 'system',
        link: `/listreviews?product=${product_id}`
      });
    } catch (notiErr) {
      logger.error('Lỗi gửi thông báo khi thêm đánh giá', { error: notiErr.message, user_id, product_id });
    }

    logger.info('Thêm đánh giá thành công', { review_id: review.review_id, user_id, product_id });
    return res.status(200).json({
      errCode: 0,
      message: 'Đánh giá đã được gửi thành công!',
      data: review,
    });
  } catch (error) {
    logger.error('Lỗi trong addReviewAPI', { error: error.message, stack: error.stack, body: req.body });
    return res.status(500).json({
      errCode: 1,
      message: 'Có lỗi xảy ra khi gửi đánh giá.',
    });
  }
};

const updateReviewAPI = async (req, res) => {
  const { order_id, product_id, username, rating, comment } = req.body;

  if (!username) {
    logger.warn('Cập nhật đánh giá thất bại: Tên người dùng trống');
    return res.status(400).json({
      errCode: 1,
      message: 'Tên người dùng không được cung cấp.',
    });
  }

  if (!product_id) {
    logger.warn('Cập nhật đánh giá thất bại: ID sản phẩm trống');
    return res.status(400).json({
      errCode: 1,
      message: 'ID sản phẩm không được cung cấp.',
    });
  }

  if (!order_id) {
    logger.warn('Cập nhật đánh giá thất bại: ID đơn hàng trống');
    return res.status(400).json({
      errCode: 1,
      message: 'ID đơn hàng không được cung cấp.',
    });
  }

  try {
    const user = await User.findOne({
      where: { username },
    });

    if (!user) {
      logger.warn('Cập nhật đánh giá thất bại: Người dùng không tồn tại', { username });
      return res.status(400).json({
        errCode: 1,
        message: 'Người dùng không tồn tại.',
      });
    }

    const user_id = user.user_id;

    const existingReview = await Review.findOne({
      where: { order_id, product_id, user_id },
    });

    if (!existingReview) {
      logger.warn('Cập nhật đánh giá thất bại: Không tìm thấy đánh giá', { order_id, product_id, user_id });
      return res.status(400).json({
        errCode: 1,
        message: 'Không tìm thấy đánh giá để cập nhật.',
      });
    }

    await Review.update(
      { rating, comment, updated_at: new Date() },
      { where: { order_id, product_id, user_id } }
    );

    const updatedReview = await Review.findOne({
      where: { order_id, product_id, user_id },
    });

    //XỬ LÝ THÔNG BÁO TỰ ĐỘNG KHI CẬP NHẬT ĐÁNH GIÁ
    try {
      // 1. Thông báo cho KHÁCH HÀNG (Dẫn đường dẫn chính xác tới /detailproduct/:id)
      await notificationModel.createNotification({
        user_id: user_id,
        title: 'Cập nhật đánh giá thành công',
        message: `Đánh giá của bạn cho sản phẩm thuộc đơn hàng #${order_id} đã được cập nhật.`,
        type: 'account',
        created_by: 'system',
        link: `/detailproduct/${product_id}` // 🟢 Đã cập nhật đúng Route frontend
      });

      // 2. Thông báo cho ADMIN
      await notificationModel.createNotification({
        user_id: null,
        title: 'Cập nhật đánh giá sản phẩm',
        message: `Khách hàng ${user.fullname || user.username} vừa chỉnh sửa đánh giá (${rating}⭐) cho sản phẩm (ID: #${product_id}).`,
        type: 'system',
        created_by: 'system',
        link: `/listreviews?product=${product_id}`
      });
    } catch (notiErr) {
      logger.error('Lỗi gửi thông báo khi cập nhật đánh giá', { error: notiErr.message, user_id, product_id });
    }

    logger.info('Cập nhật đánh giá thành công', { review_id: updatedReview.review_id, user_id, product_id });
    return res.status(200).json({
      errCode: 0,
      message: 'Đánh giá đã được cập nhật thành công!',
      data: updatedReview,
    });
  } catch (error) {
    logger.error('Lỗi trong updateReviewAPI', { error: error.message, stack: error.stack, body: req.body });
    return res.status(500).json({
      errCode: 1,
      message: 'Có lỗi xảy ra khi cập nhật đánh giá.',
    });
  }
};

const getReviewsByProductAPI = async (req, res) => {
  const { product_id } = req.params;

  try {
    const reviews = await Review.findAll({
      where: { product_id },
      include: [
        {
          model: User,
          attributes: ['username', 'fullname', 'avatar'],
        },
      ],
      order: [['created_at', 'DESC']],
    });

    return res.status(200).json({
      errCode: 0,
      data: reviews,
    });
  } catch (error) {
    logger.error('Lỗi trong getReviewsByProductAPI', { error: error.message, stack: error.stack, product_id });
    return res.status(500).json({
      errCode: 1,
      message: 'Có lỗi xảy ra khi lấy đánh giá.',
    });
  }
};

const getUserReviewAPI = async (req, res) => {
  const { order_id, product_id, username } = req.query;

  try {
    const user = await User.findOne({
      where: { username },
    });

    if (!user) {
      logger.warn('getUserReviewAPI thất bại: Người dùng không tồn tại', { username });
      return res.status(400).json({
        errCode: 1,
        message: 'Người dùng không tồn tại.',
      });
    }

    const user_id = user.user_id;

    const review = await Review.findOne({
      where: { order_id, product_id, user_id },
      include: [
        {
          model: User,
          attributes: ['username', 'fullname', 'avatar'],
        },
      ],
    });

    return res.status(200).json({
      errCode: 0,
      data: review || null,
    });
  } catch (error) {
    logger.error('Lỗi trong getUserReviewAPI', { error: error.message, stack: error.stack, query: req.query });
    return res.status(500).json({
      errCode: 1,
      message: 'Có lỗi xảy ra khi lấy đánh giá.',
    });
  }
};

const getLatestReviewsAPI = async (req, res) => {
  try {
    const reviews = await Review.findAll({
      limit: 4,
      include: [
        {
          model: User,
          attributes: ['username', 'fullname', 'avatar'],
        },
        {
          model: Product,
          attributes: ['product_id', 'name'],
        },
      ],
      order: [['created_at', 'DESC']],
    });

    return res.status(200).json({
      errCode: 0,
      message: 'Lấy đánh giá mới nhất thành công!',
      data: reviews,
    });
  } catch (error) {
    logger.error('Lỗi trong getLatestReviewsAPI', { error: error.message, stack: error.stack });
    return res.status(500).json({
      errCode: 1,
      message: 'Có lỗi xảy ra khi lấy đánh giá mới nhất.',
    });
  }
};

const listReviews = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = 5;
    const offset = (page - 1) * limit;
    const searchKeyword = req.query.search || '';
    const productFilter = req.query.product || '';
    const ratingFilter = req.query.rating || '';
    const sortOption = req.query.sort || 'created_at_desc';
    const message = req.query.message || '';

    const queryOptions = {
      where: {},
      include: [
        { model: User, attributes: ['username', 'fullname'] },
        { model: Product, attributes: ['name'] },
        { model: Order, attributes: ['order_id'] },
      ],
    };

    if (searchKeyword) {
      queryOptions.where[Op.or] = [
        { comment: { [Op.like]: `%${searchKeyword}%` } },
        { '$User.username$': { [Op.like]: `%${searchKeyword}%` } },
        { '$User.fullname$': { [Op.like]: `%${searchKeyword}%` } },
      ];
    }

    if (productFilter) {
      queryOptions.where.product_id = productFilter;
    }

    if (ratingFilter) {
      queryOptions.where.rating = ratingFilter;
    }

    queryOptions.offset = offset;
    queryOptions.limit = limit;

    switch (sortOption) {
      case 'rating_asc':
        queryOptions.order = [['rating', 'ASC']];
        break;
      case 'rating_desc':
        queryOptions.order = [['rating', 'DESC']];
        break;
      case 'created_at_asc':
        queryOptions.order = [['created_at', 'ASC']];
        break;
      default:
        queryOptions.order = [['created_at', 'DESC']];
    }

    const reviews = await Review.findAll(queryOptions);
    const totalReviews = await Review.count({
      where: queryOptions.where,
      include: queryOptions.include,
    });
    const totalPages = Math.ceil(totalReviews / limit);

    let selectedProductName = '';
    if (productFilter) {
      const product = await Product.findOne({
        where: { product_id: productFilter },
        attributes: ['name'],
      });
      selectedProductName = product ? product.name : '';
    }

    res.render('home', {
      data: {
        title: 'Danh sách Đánh giá',
        page: 'listReviews',
        rows: reviews,
        currentPage: page,
        totalPages,
        message,
        search: searchKeyword,
        sort: sortOption,
        selectedProduct: productFilter,
        selectedProductName,
        selectedRating: ratingFilter,
      },
    });
  } catch (error) {
    logger.error('Lỗi trong listReviews', { error: error.message, stack: error.stack, query: req.query });
    res.status(500).send('Lỗi khi tải danh sách đánh giá.');
  }
};

const deleteReview = async (req, res) => {
  try {
    const { review_id } = req.body;
    
    const reviewToDelete = await Review.findOne({ where: { review_id } });

    if (!reviewToDelete) {
      logger.warn('Xóa đánh giá thất bại: Không tìm thấy đánh giá', { review_id });
      return res.redirect('/listreviews?message=' + encodeURIComponent('Không tìm thấy đánh giá để xóa'));
    }

    const targetUserId = reviewToDelete.user_id;
    const targetProductId = reviewToDelete.product_id;

    const result = await Review.destroy({ where: { review_id } });

    if (result) {
      logger.info('Xóa đánh giá thành công', { review_id });

      //1. GỬI THÔNG BÁO CHO USER (Chuyển đường dẫn sang /detailproduct/:id)
      if (targetUserId) {
        try {
          await notificationModel.createNotification({
            user_id: targetUserId,
            title: 'Đánh giá của bạn đã bị xóa',
            message: `Đánh giá của bạn cho sản phẩm (ID: #${targetProductId}) đã bị quản trị viên gỡ bỏ do vi phạm tiêu chuẩn cộng đồng.`,
            type: 'account',
            created_by: 'admin',
            link: `/detailproduct/${targetProductId}` // 🟢 Đã cập nhật đúng Route frontend
          });
        } catch (notiErr) {
          logger.error('Lỗi khi gửi thông báo xóa đánh giá cho User', { error: notiErr.message, review_id, targetUserId });
        }
      }

      //2. GỬI THÔNG BÁO HỆ THỐNG CHO ADMIN
      try {
        await notificationModel.createNotification({
          user_id: null,
          title: 'Xóa đánh giá sản phẩm',
          message: `Admin đã xóa đánh giá ID #${review_id} (thuộc sản phẩm ID: #${targetProductId}, User ID: #${targetUserId}).`,
          type: 'system',
          created_by: 'admin',
          link: '/listreviews'
        });
      } catch (notiErr) {
        logger.error('Lỗi khi gửi thông báo xóa đánh giá cho Admin', { error: notiErr.message, review_id });
      }

      res.redirect('/listreviews?message=' + encodeURIComponent('Xóa đánh giá thành công'));
    } else {
      res.redirect('/listreviews?message=' + encodeURIComponent('Không tìm thấy đánh giá để xóa'));
    }
  } catch (error) {
    logger.error('Lỗi trong deleteReview', { error: error.message, stack: error.stack, body: req.body });
    res.redirect('/listreviews?message=' + encodeURIComponent('Xóa đánh giá thất bại'));
  }
};

const statsTopRatedProducts = async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 5;
    const page = parseInt(req.query.page) || 1;
    const offset = (page - 1) * limit;

    const topRatedProducts = await Review.findAll({
      attributes: [
        'product_id',
        [fn('AVG', col('rating')), 'average_rating'],
        [fn('COUNT', col('review_id')), 'review_count'],
      ],
      include: [
        {
          model: Product,
          attributes: ['name', 'product_img'],
        },
      ],
      group: ['product_id', 'Product.product_id'],
      order: [[fn('AVG', col('rating')), 'DESC']],
      limit,
      offset,
    });

    const totalProducts = await Review.count({
      attributes: ['product_id'],
      group: ['product_id'],
    });
    const totalPages = Math.ceil(totalProducts.length / limit);

    res.render('home', {
      data: {
        title: 'Thống kê Sản phẩm Đánh giá Cao',
        page: 'statsTopRatedProducts',
        rows: topRatedProducts,
        currentPage: page,
        totalPages,
        limit,
      },
    });
  } catch (error) {
    logger.error('Lỗi trong statsTopRatedProducts', { error: error.message, stack: error.stack, query: req.query });
    res.status(500).send('Lỗi khi thống kê sản phẩm theo đánh giá.');
  }
};

const searchReviewProducts = async (req, res) => {
  try {
    const { query } = req.query;

    const products = await Product.findAll({
      where: {
        name: { [Op.like]: `%${query}%` },
      },
      attributes: ['product_id', 'name'],
      limit: 10,
      order: [['name', 'ASC']],
    });

    return res.status(200).json({
      errCode: 0,
      data: products,
    });
  } catch (error) {
    logger.error('Lỗi trong searchReviewProducts', { error: error.message, stack: error.stack, query: req.query });
    return res.status(500).json({
      errCode: 1,
      message: 'Có lỗi xảy ra khi tìm kiếm sản phẩm.',
    });
  }
};

export default {
  addReviewAPI,
  updateReviewAPI,
  getReviewsByProductAPI,
  getUserReviewAPI,
  getLatestReviewsAPI,
  listReviews,
  deleteReview,
  statsTopRatedProducts,
  searchReviewProducts,
};
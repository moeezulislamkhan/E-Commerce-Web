const asyncHandler = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");
const adminService = require("../services/adminService");

exports.dashboard = asyncHandler(async (req, res) => {
  sendSuccess(res, await adminService.dashboard());
});

exports.listProducts = asyncHandler(async (req, res) => {
  sendSuccess(res, await adminService.listProducts(req.query));
});

exports.createProduct = asyncHandler(async (req, res) => {
  const product = await adminService.createProduct(req.body);
  sendSuccess(res, { product }, "Product created", 201);
});

exports.getProduct = asyncHandler(async (req, res) => {
  sendSuccess(res, { product: await adminService.getProduct(req.params.id) });
});

exports.updateProduct = asyncHandler(async (req, res) => {
  const product = await adminService.updateProduct(req.params.id, req.body);
  sendSuccess(res, { product }, "Product updated");
});

exports.deleteProduct = asyncHandler(async (req, res) => {
  const result = await adminService.deleteProduct(req.params.id);
  sendSuccess(res, result, result.softDeleted ? "Product deactivated because it has order history" : "Product deleted");
});

exports.updateStock = asyncHandler(async (req, res) => {
  sendSuccess(res, { product: await adminService.updateStock(req.params.id, req.body.stock_quantity) }, "Stock updated");
});

exports.updateFeatured = asyncHandler(async (req, res) => {
  sendSuccess(res, { product: await adminService.updateFeatured(req.params.id, req.body.is_featured) }, "Featured status updated");
});

exports.addProductImages = asyncHandler(async (req, res) => {
  if (!req.files?.length) {
    const AppError = require("../utils/AppError");
    throw new AppError(422, "At least one image is required", "VALIDATION_ERROR");
  }
  try {
    const images = await adminService.addProductImages(req.params.id, req.files || []);
    sendSuccess(res, { images }, "Product images uploaded", 201);
  } catch (error) {
    for (const file of req.files || []) adminService.removeUploadedFile(`/uploads/products/${file.filename}`);
    throw error;
  }
});

exports.deleteProductImage = asyncHandler(async (req, res) => {
  await adminService.deleteProductImage(req.params.id, req.params.imageId);
  sendSuccess(res, null, "Product image deleted");
});

exports.setPrimaryImage = asyncHandler(async (req, res) => {
  await adminService.setPrimaryImage(req.params.id, req.params.imageId);
  sendSuccess(res, null, "Primary image updated");
});

exports.reorderProductImages = asyncHandler(async (req, res) => {
  await adminService.reorderProductImages(req.params.id, req.body.imageIds);
  sendSuccess(res, null, "Product images reordered");
});

exports.listCategories = asyncHandler(async (req, res) => {
  sendSuccess(res, await adminService.listCategories(req.query));
});

exports.createCategory = asyncHandler(async (req, res) => {
  sendSuccess(res, { category: await adminService.createCategory(req.body) }, "Category created", 201);
});

exports.getCategory = asyncHandler(async (req, res) => {
  sendSuccess(res, { category: await adminService.getCategory(req.params.id) });
});

exports.updateCategory = asyncHandler(async (req, res) => {
  sendSuccess(res, { category: await adminService.updateCategory(req.params.id, req.body) }, "Category updated");
});

exports.deleteCategory = asyncHandler(async (req, res) => {
  await adminService.deleteCategory(req.params.id);
  sendSuccess(res, null, "Category deleted");
});

exports.listOrders = asyncHandler(async (req, res) => {
  sendSuccess(res, await adminService.listOrders(req.query));
});

exports.getOrder = asyncHandler(async (req, res) => {
  sendSuccess(res, { order: await adminService.getOrder(req.params.id) });
});

exports.updateOrderStatus = asyncHandler(async (req, res) => {
  await adminService.updateOrderStatus(req.params.id, req.body.status, req.session.userId);
  sendSuccess(res, { order: await adminService.getOrder(req.params.id) }, "Order status updated");
});

exports.updatePaymentStatus = asyncHandler(async (req, res) => {
  await adminService.updatePaymentStatus(req.params.id, req.body.payment_status, req.session.userId);
  sendSuccess(res, { order: await adminService.getOrder(req.params.id) }, "Payment status updated");
});

exports.listUsers = asyncHandler(async (req, res) => {
  sendSuccess(res, await adminService.listUsers(req.query));
});

exports.getUser = asyncHandler(async (req, res) => {
  sendSuccess(res, { user: await adminService.getUser(req.params.id) });
});

exports.updateUserRole = asyncHandler(async (req, res) => {
  await adminService.updateUserRole(req.params.id, req.body.role, req.session.userId);
  sendSuccess(res, { user: await adminService.getUser(req.params.id) }, "User role updated");
});

exports.setUserActive = asyncHandler(async (req, res) => {
  await adminService.setUserActive(req.params.id, req.body.is_active, req.session.userId);
  sendSuccess(res, { user: await adminService.getUser(req.params.id) }, "User activation updated");
});

exports.listMessages = asyncHandler(async (req, res) => {
  sendSuccess(res, await adminService.listMessages(req.query));
});

exports.markMessageRead = asyncHandler(async (req, res) => {
  await adminService.setMessageRead(req.params.id, req.body.is_read);
  sendSuccess(res, null, "Contact message updated");
});

exports.deleteMessage = asyncHandler(async (req, res) => {
  await adminService.deleteMessage(req.params.id);
  sendSuccess(res, null, "Contact message deleted");
});

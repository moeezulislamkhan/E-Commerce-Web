const asyncHandler = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");
const orderService = require("../services/orderService");

exports.create = asyncHandler(async (req, res) => {
  const order = await orderService.createOrder(req.session.userId, req.body);
  sendSuccess(res, { order }, "Order placed", 201);
});

exports.list = asyncHandler(async (req, res) => {
  const orders = await orderService.listOrders(req.session.userId, req.query.page, req.query.limit);
  sendSuccess(res, orders);
});

exports.get = asyncHandler(async (req, res) => {
  const order = await orderService.getOrder(req.session.userId, req.params.id);
  sendSuccess(res, { order });
});

exports.cancel = asyncHandler(async (req, res) => {
  await orderService.cancelOrder(req.session.userId, req.params.id);
  sendSuccess(res, null, "Order cancelled");
});

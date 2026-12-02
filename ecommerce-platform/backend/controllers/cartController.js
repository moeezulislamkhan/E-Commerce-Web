const asyncHandler = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");
const cartService = require("../services/cartService");

exports.getCart = asyncHandler(async (req, res) => {
  const cart = await cartService.getCart(req);
  sendSuccess(res, cart);
});

exports.addItem = asyncHandler(async (req, res) => {
  await cartService.addItem(req, req.body.productId, req.body.quantity);
  const cart = await cartService.getCart(req);
  sendSuccess(res, cart, "Cart item added");
});

exports.setItem = asyncHandler(async (req, res) => {
  await cartService.setItem(req, req.params.productId, req.body.quantity);
  const cart = await cartService.getCart(req);
  sendSuccess(res, cart, "Cart item updated");
});

exports.removeItem = asyncHandler(async (req, res) => {
  await cartService.removeItem(req, req.params.productId);
  const cart = await cartService.getCart(req);
  sendSuccess(res, cart, "Cart item removed");
});

exports.clearCart = asyncHandler(async (req, res) => {
  await cartService.clearCart(req);
  const cart = await cartService.getCart(req);
  sendSuccess(res, cart, "Cart cleared");
});

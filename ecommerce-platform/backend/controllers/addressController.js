const asyncHandler = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");
const addressService = require("../services/addressService");

exports.list = asyncHandler(async (req, res) => {
  const result = await addressService.list(req.session.userId, req.query.page, req.query.limit);
  sendSuccess(res, result);
});

exports.create = asyncHandler(async (req, res) => {
  const address = await addressService.create(req.session.userId, req.body);
  sendSuccess(res, { address }, "Address created", 201);
});

exports.update = asyncHandler(async (req, res) => {
  const address = await addressService.update(req.session.userId, req.params.id, req.body);
  sendSuccess(res, { address }, "Address updated");
});

exports.remove = asyncHandler(async (req, res) => {
  await addressService.remove(req.session.userId, req.params.id);
  sendSuccess(res, null, "Address deleted");
});

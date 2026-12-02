const asyncHandler = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/response");
const catalogService = require("../services/catalogService");

exports.listCategories = asyncHandler(async (req, res) => {
  const categories = await catalogService.categoryTree();
  sendSuccess(res, { categories });
});

exports.getCategory = asyncHandler(async (req, res) => {
  const category = await catalogService.getCategoryBySlug(req.params.slug);
  sendSuccess(res, { category });
});

exports.listProducts = asyncHandler(async (req, res) => {
  const result = await catalogService.listProducts({
    page: req.query.page,
    limit: req.query.limit,
    category: req.query.category,
    search: req.query.q,
    minPrice: req.query.minPrice,
    maxPrice: req.query.maxPrice,
    inStock: req.query.inStock,
    featured: req.query.featured,
    sort: req.query.sort
  });
  sendSuccess(res, result);
});

exports.featuredProducts = asyncHandler(async (req, res) => {
  const items = await catalogService.listFeatured();
  sendSuccess(res, { items });
});

exports.getProduct = asyncHandler(async (req, res) => {
  const product = await catalogService.getProductDetail(req.params.slug);
  sendSuccess(res, { product });
});

exports.listReviews = asyncHandler(async (req, res) => {
  const result = await catalogService.listReviews(
    req.params.slug,
    req.query.page,
    req.query.limit
  );
  sendSuccess(res, result);
});

exports.createReview = asyncHandler(async (req, res) => {
  const review = await catalogService.createReview(req.params.slug, req.session.userId, {
    rating: req.body.rating,
    title: req.body.title,
    body: req.body.body
  });
  sendSuccess(res, { review }, "Review submitted", 201);
});

import mongoose from 'mongoose';
import Product, { computeEffectivePrice } from '../models/Product.js';
import Category from '../models/Category.js';
import Order from '../models/Order.js';
import ProductInteraction from '../models/ProductInteraction.js';
import RestockAlert from '../models/RestockAlert.js';
import StockMovement from '../models/StockMovement.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { success } from '../utils/response.js';
import { toSlug } from '../utils/slug.js';
import { destroyImage } from '../services/cloudinaryService.js';
import { writeAudit } from '../services/auditService.js';
import { subscribeRestockAlert, checkAndTriggerRestockAlerts } from '../services/restockService.js';
import { paginateWithCursor } from '../utils/cursorPagination.js';
import serverCache from '../utils/cache.js';

export const PRODUCT_CARD_FIELDS = 'name slug brand thumbnail bannerImage regularPrice salePrice currency productType featured popular newArrival sortOrder ratingAverage reviewCount shortDescription stock allowUnlimitedStock lowStockThreshold variants._id variants.name variants.regularPrice variants.salePrice variants.stock variants.active variants.unlimitedStock variants.duration variants.region variants.platform customFields.name customFields.required customFields.type category soldQuantity createdAt';

export const PRODUCT_TYPE_LABELS = {
  subscription: 'Streaming / Subscription',
  game_topup: 'Game Top-Up',
  game_license: 'Game Key / License',
  game: 'Game',
  software_license: 'Software License',
  software: 'Software',
  gift_card: 'Gift Card / Voucher',
  digital_account: 'Digital Account',
  account: 'Account',
  license: 'License',
  'digital-product': 'Digital Product',
  tool: 'Tool',
  other: 'Other',
};

export const formatProductTypeLabel = (type) => {
  const key = String(type || '').trim();
  if (!key) return 'Other';
  if (PRODUCT_TYPE_LABELS[key]) return PRODUCT_TYPE_LABELS[key];
  return key
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
};

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const resolveCategoryId = async (rawCategory, adminMode = false) => {
  const rawCat = String(rawCategory || '').trim();
  if (!rawCat) return null;

  const normalized = rawCat.toLowerCase();
  const catCacheKey = `category_lookup:${adminMode ? 'admin' : 'public'}:${normalized}`;
  const cachedId = serverCache.get(catCacheKey);
  if (cachedId) return cachedId;

  const statusConstraint = adminMode ? {} : { status: 'active' };
  let category = null;

  if (mongoose.isValidObjectId(rawCat)) {
    category = await Category.findOne({ _id: rawCat, ...statusConstraint }).select('_id').lean();
  }
  if (!category) {
    category = await Category.findOne({ slug: normalized, ...statusConstraint }).select('_id').lean();
  }
  if (!category) {
    category = await Category.findOne({
      name: { $regex: new RegExp(`^${escapeRegex(rawCat)}$`, 'i') },
      ...statusConstraint,
    })
      .select('_id')
      .lean();
  }

  if (category?._id) {
    const idStr = String(category._id);
    serverCache.set(catCacheKey, idStr, 300, ['categories']);
    return idStr;
  }

  return '';
};

export const buildProductQuery = async (query, adminMode = false) => {
  const filter = adminMode ? {} : { status: 'active' };
  const andConditions = [];

  if (adminMode && query.status && query.status !== 'all') {
    filter.status = query.status;
  }
  if (query.q) {
    filter.$text = { $search: String(query.q).trim() };
  }
  if (query.category) {
    const categoryId = await resolveCategoryId(query.category, adminMode);
    filter.category = categoryId ? new mongoose.Types.ObjectId(categoryId) : new mongoose.Types.ObjectId();
  }
  const type = String(query.productType || query.type || '').trim();
  if (type) filter.productType = type;
  if (query.brand) filter.brand = { $regex: new RegExp(`^${escapeRegex(String(query.brand).trim())}$`, 'i') };
  if (query.region) filter['variants.region'] = { $regex: new RegExp(escapeRegex(String(query.region).trim()), 'i') };
  if (query.platform) filter['variants.platform'] = { $regex: new RegExp(escapeRegex(String(query.platform).trim()), 'i') };
  if (query.featured) filter.featured = query.featured === 'true';
  if (query.popular) filter.popular = query.popular === 'true';
  if (query.availability === 'in_stock') {
    andConditions.push({
      $or: [
        { allowUnlimitedStock: true },
        { stock: { $gt: 0 } },
        { variants: { $elemMatch: { $or: [{ unlimitedStock: true }, { stock: { $gt: 0 } }], active: true } } },
      ],
    });
  }
  if (query.availability === 'out_of_stock') {
    andConditions.push(
      { allowUnlimitedStock: { $ne: true } },
      { stock: { $lte: 0 } },
      { variants: { $not: { $elemMatch: { $or: [{ unlimitedStock: true }, { stock: { $gt: 0 } }], active: true } } } },
    );
  }
  if (andConditions.length) {
    filter.$and = andConditions;
  }
  return filter;
};

const sortMap = {
  newest: { createdAt: -1 },
  order: { sortOrder: 1, createdAt: -1 },
  popular: { soldQuantity: -1, createdAt: -1 },
  price_asc: { effectivePrice: 1, createdAt: -1 },
  price_desc: { effectivePrice: -1, createdAt: -1 },
  discount: { effectivePrice: 1, regularPrice: -1 },
};

let effectivePriceBackfillPromise = null;
export const ensureEffectivePricesBackfilled = async () => {
  if (serverCache.get('products:effective_price_ready')) return;
  if (!effectivePriceBackfillPromise) {
    effectivePriceBackfillPromise = (async () => {
      const missing = await Product.find({ effectivePrice: { $exists: false } })
        .select('regularPrice salePrice variants.regularPrice variants.salePrice variants.active')
        .lean();
      if (missing.length) {
        await Product.bulkWrite(
          missing.map((doc) => ({
            updateOne: {
              filter: { _id: doc._id },
              update: { $set: { effectivePrice: computeEffectivePrice(doc) } },
            },
          })),
          { ordered: false },
        );
      }
      serverCache.set('products:effective_price_ready', true, 3600, ['products']);
    })().finally(() => {
      effectivePriceBackfillPromise = null;
    });
  }
  await effectivePriceBackfillPromise;
};

const addStockStatus = (product) => {
  if (product.allowUnlimitedStock) {
    product.stockStatus = 'in_stock';
    return product;
  }
  if (product.variants?.length) {
    const hasUnlimited = product.variants.some((v) => v.active && v.unlimitedStock);
    if (hasUnlimited) {
      product.stockStatus = 'in_stock';
      return product;
    }
  }
  const stock = product.variants?.length
    ? product.variants.reduce((sum, variant) => sum + (variant.active ? Number(variant.stock || 0) : 0), 0)
    : Number(product.stock || 0);
  product.stockStatus = stock <= 0 ? 'out_of_stock' : stock <= Number(product.lowStockThreshold || 0) ? 'low_stock' : 'in_stock';
  return product;
};

const buildListCacheKey = (query = {}) => {
  const normalized = Object.entries(query)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .sort(([a], [b]) => a.localeCompare(b));
  return `products:list:${JSON.stringify(normalized)}`;
};

const list = (adminMode = false) => asyncHandler(async (req, res) => {
  const { page, limit: limitParam, sort, minPrice, maxPrice, cursor, direction } = req.query;
  const cacheKey = !adminMode ? buildListCacheKey(req.query) : null;
  if (cacheKey) {
    const cached = serverCache.get(cacheKey);
    if (cached) return success(res, cached);
  }

  const filter = await buildProductQuery(req.query, adminMode);
  const limit = Math.min(100, Math.max(1, Number(limitParam || 20)));
  const needsComputedPrice =
    minPrice !== undefined ||
    maxPrice !== undefined ||
    sort === 'price_asc' ||
    sort === 'price_desc' ||
    sort === 'discount';

  if (needsComputedPrice) {
    await ensureEffectivePricesBackfilled();
    const priceMatch = {};
    if (minPrice !== undefined) priceMatch.$gte = Number(minPrice);
    if (maxPrice !== undefined) priceMatch.$lte = Number(maxPrice);
    if (Object.keys(priceMatch).length) filter.effectivePrice = priceMatch;

    const currentPage = Math.max(1, Number(page || 1));
    const [data, total] = await Promise.all([
      Product.find(filter)
        .select(adminMode ? undefined : PRODUCT_CARD_FIELDS)
        .populate('category', 'name slug image')
        .sort(sortMap[sort] || sortMap.newest)
        .skip((currentPage - 1) * limit)
        .limit(limit)
        .lean({ virtuals: true }),
      Product.countDocuments(filter),
    ]);
    data.forEach(addStockStatus);
    const payload = { data, meta: { page: currentPage, limit, total, pages: Math.ceil(total / limit) } };
    if (cacheKey) serverCache.set(cacheKey, payload, 60, ['products']);
    return success(res, payload);
  }

  if (!adminMode && !cursor && !page) {
    const data = await Product.find(filter)
      .select(PRODUCT_CARD_FIELDS)
      .populate('category', 'name slug image')
      .sort(sortMap[sort] || sortMap.newest)
      .limit(limit)
      .lean({ virtuals: true });
    data.forEach(addStockStatus);
    const payload = { data, meta: { limit, count: data.length } };
    if (cacheKey) serverCache.set(cacheKey, payload, 60, ['products']);
    return success(res, payload);
  }

  if (cursor || adminMode || !page) {
    const result = await paginateWithCursor(Product, filter, {
      limit,
      cursor,
      direction,
      select: adminMode ? undefined : PRODUCT_CARD_FIELDS,
      populate: { path: 'category', select: 'name slug image' },
      virtuals: true,
      includeTotal: adminMode || Boolean(req.query.includeTotal),
    });
    result.data.forEach(addStockStatus);
    if (cacheKey) serverCache.set(cacheKey, result, 60, ['products']);
    return success(res, result);
  }

  const currentPage = Math.max(1, Number(page || 1));
  const [data, total] = await Promise.all([
    Product.find(filter)
      .select(adminMode ? undefined : PRODUCT_CARD_FIELDS)
      .populate('category', 'name slug image')
      .sort(sortMap[sort] || sortMap.newest)
      .skip((currentPage - 1) * limit)
      .limit(limit)
      .lean({ virtuals: true }),
    Product.countDocuments(filter),
  ]);
  data.forEach(addStockStatus);
  const payload = { data, meta: { page: currentPage, limit, total, pages: Math.ceil(total / limit) } };
  if (cacheKey) serverCache.set(cacheKey, payload, 60, ['products']);
  return success(res, payload);
});

export const listProducts = list(false);
export const listAdminProducts = list(true);

const IN_STOCK_EXPR = {
  $or: [
    { $eq: ['$allowUnlimitedStock', true] },
    { $gt: ['$stock', 0] },
    {
      $gt: [
        {
          $size: {
            $filter: {
              input: { $ifNull: ['$variants', []] },
              as: 'v',
              cond: {
                $and: [
                  { $ne: ['$$v.active', false] },
                  { $or: [{ $eq: ['$$v.unlimitedStock', true] }, { $gt: ['$$v.stock', 0] }] },
                ],
              },
            },
          },
        },
        0,
      ],
    },
  ],
};

export const getProductFilters = asyncHandler(async (req, res) => {
  const rawCategory = String(req.query.category || '').trim().toLowerCase();
  const cacheKey = `products:filters:${rawCategory || 'all'}`;
  const cached = serverCache.get(cacheKey);
  if (cached) return success(res, { data: cached });

  await ensureEffectivePricesBackfilled();

  const [activeCategories, categoryCountsRaw, resolvedCategoryId] = await Promise.all([
    Category.find({ status: 'active' })
      .select('name slug description image displayOrder')
      .sort({ displayOrder: 1, name: 1 })
      .lean(),
    Product.aggregate([
      { $match: { status: 'active' } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]),
    rawCategory ? resolveCategoryId(rawCategory, false) : Promise.resolve(null),
  ]);

  const countByCategoryId = new Map(
    categoryCountsRaw.map((entry) => [String(entry._id), Number(entry.count || 0)]),
  );

  const categories = activeCategories.map((cat) => ({
    _id: cat._id,
    name: cat.name,
    slug: cat.slug,
    description: cat.description || '',
    image: cat.image || null,
    productCount: countByCategoryId.get(String(cat._id)) || 0,
  }));

  const scopeMatch = { status: 'active' };
  if (rawCategory) {
    scopeMatch.category = resolvedCategoryId
      ? new mongoose.Types.ObjectId(resolvedCategoryId)
      : new mongoose.Types.ObjectId();
  }

  const [facetResult] = await Product.aggregate([
    { $match: scopeMatch },
    {
      $facet: {
        productTypes: [
          { $match: { productType: { $exists: true, $nin: [null, ''] } } },
          { $group: { _id: '$productType', count: { $sum: 1 } } },
          { $sort: { count: -1, _id: 1 } },
        ],
        brands: [
          { $match: { brand: { $exists: true, $nin: [null, ''] } } },
          { $group: { _id: { $trim: { input: '$brand' } }, count: { $sum: 1 } } },
          { $match: { _id: { $ne: '' } } },
          { $sort: { count: -1, _id: 1 } },
        ],
        platforms: [
          { $unwind: '$variants' },
          { $match: { 'variants.active': { $ne: false }, 'variants.platform': { $exists: true, $nin: [null, ''] } } },
          { $group: { _id: { platform: { $trim: { input: '$variants.platform' } }, productId: '$_id' } } },
          { $match: { '_id.platform': { $ne: '' } } },
          { $group: { _id: '$_id.platform', count: { $sum: 1 } } },
          { $sort: { count: -1, _id: 1 } },
        ],
        regions: [
          { $unwind: '$variants' },
          { $match: { 'variants.active': { $ne: false }, 'variants.region': { $exists: true, $nin: [null, ''] } } },
          { $group: { _id: { region: { $trim: { input: '$variants.region' } }, productId: '$_id' } } },
          { $match: { '_id.region': { $ne: '' } } },
          { $group: { _id: '$_id.region', count: { $sum: 1 } } },
          { $sort: { count: -1, _id: 1 } },
        ],
        summary: [
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              inStock: { $sum: { $cond: [IN_STOCK_EXPR, 1, 0] } },
              minPrice: { $min: '$effectivePrice' },
              maxPrice: { $max: '$effectivePrice' },
            },
          },
        ],
      },
    },
  ]);

  const summary = facetResult?.summary?.[0] || { total: 0, inStock: 0, minPrice: 0, maxPrice: 0 };
  const total = Number(summary.total || 0);
  const inStock = Number(summary.inStock || 0);

  const data = {
    categories,
    productTypes: (facetResult?.productTypes || []).map((entry) => ({
      value: entry._id,
      label: formatProductTypeLabel(entry._id),
      count: Number(entry.count || 0),
    })),
    brands: (facetResult?.brands || []).map((entry) => ({
      value: entry._id,
      label: entry._id,
      count: Number(entry.count || 0),
    })),
    platforms: (facetResult?.platforms || []).map((entry) => ({
      value: entry._id,
      label: entry._id,
      count: Number(entry.count || 0),
    })),
    regions: (facetResult?.regions || []).map((entry) => ({
      value: entry._id,
      label: entry._id,
      count: Number(entry.count || 0),
    })),
    availability: {
      total,
      in_stock: inStock,
      out_of_stock: Math.max(0, total - inStock),
    },
    priceRange: {
      min: Number(summary.minPrice || 0),
      max: Number(summary.maxPrice || 0),
    },
  };

  serverCache.set(cacheKey, data, 120, ['products', 'categories']);
  return success(res, { data });
});

export const suggestions = asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return success(res, { data: [] });
  const cacheKey = `products:suggestions:${q.toLowerCase()}`;
  const cached = serverCache.get(cacheKey);
  if (cached) return success(res, { data: cached });

  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const data = await Product.find({ status: 'active', name: { $regex: `^${escaped}`, $options: 'i' } })
    .select('name slug thumbnail regularPrice salePrice productType')
    .limit(8)
    .lean();
  serverCache.set(cacheKey, data, 60, ['products']);
  return success(res, { data });
});

export const getProduct = asyncHandler(async (req, res) => {
  const key = String(req.params.slugOrId || '').trim().toLowerCase();
  const cacheKey = `products:detail:${key}`;
  const cached = serverCache.get(cacheKey);
  if (cached) return success(res, { data: cached });

  const filter = mongoose.isValidObjectId(req.params.slugOrId)
    ? { _id: req.params.slugOrId, status: 'active' }
    : { slug: req.params.slugOrId, status: 'active' };
  const product = await Product.findOne(filter).populate('category', 'name slug image').lean({ virtuals: true });
  if (!product) throw new ApiError(404, 'Product not found');
  delete product.purchasePrice;
  delete product.costPrice;
  if (product.variants?.length) {
    product.variants.forEach((v) => {
      delete v.purchasePrice;
      delete v.costPrice;
    });
  }
  serverCache.set(cacheKey, product, 120, ['products']);
  return success(res, { data: product });
});

export const getAdminProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id).populate('category', 'name slug').lean({ virtuals: true });
  if (!product) throw new ApiError(404, 'Product not found');
  return success(res, { data: product });
});

export const createProduct = asyncHandler(async (req, res) => {
  const category = await Category.findOne({ _id: req.body.category, status: { $ne: 'archived' } });
  if (!category) throw new ApiError(400, 'Category is unavailable');
  const product = await Product.create({ ...req.body, slug: toSlug(req.body.slug || req.body.name) });
  const initialMovements = [];
  if (product.stock > 0) initialMovements.push({ product: product._id, previousStock: 0, quantityChanged: product.stock, newStock: product.stock, purchasePrice: product.purchasePrice || 0, reason: 'Initial product stock', changedBy: req.user._id });
  for (const variant of product.variants) {
    if (variant.stock > 0) initialMovements.push({ product: product._id, variantId: variant._id, previousStock: 0, quantityChanged: variant.stock, newStock: variant.stock, purchasePrice: variant.purchasePrice || variant.costPrice || 0, reason: 'Initial plan stock', changedBy: req.user._id });
  }
  if (initialMovements.length) await StockMovement.insertMany(initialMovements);
  serverCache.invalidateTags(['products', 'home']);
  await writeAudit(req, 'product_created', 'Product', product._id, { name: product.name });
  return success(res, { status: 201, message: 'Product created successfully', data: product });
});

export const updateProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw new ApiError(404, 'Product not found');
  const oldImages = [product.thumbnail?.publicId, ...(product.galleryImages || []).map((i) => i.publicId), product.bannerImage?.publicId].filter(Boolean);
  const previousBaseStock = product.stock;
  const previousVariantStocks = new Map(product.variants.map((variant) => [String(variant._id), variant.stock]));
  Object.assign(product, { ...req.body, slug: toSlug(req.body.slug || req.body.name) });
  await product.save();
  const movements = [];
  if (product.stock !== previousBaseStock) movements.push({ product: product._id, previousStock: previousBaseStock, quantityChanged: product.stock - previousBaseStock, newStock: product.stock, purchasePrice: product.purchasePrice || 0, reason: 'Product stock changed from product editor', changedBy: req.user._id });
  for (const variant of product.variants) {
    const previous = previousVariantStocks.get(String(variant._id)) ?? 0;
    if (variant.stock !== previous) {
      movements.push({ product: product._id, variantId: variant._id, previousStock: previous, quantityChanged: variant.stock - previous, newStock: variant.stock, purchasePrice: variant.purchasePrice || variant.costPrice || 0, reason: previousVariantStocks.has(String(variant._id)) ? 'Plan stock changed from product editor' : 'Plan created with initial stock', changedBy: req.user._id });
      if (variant.stock > previous) {
        checkAndTriggerRestockAlerts(product._id, variant._id).catch(() => {});
      }
    }
  }
  if (product.stock > previousBaseStock) {
    checkAndTriggerRestockAlerts(product._id).catch(() => {});
  }
  if (movements.length) await StockMovement.insertMany(movements);
  const nextImages = new Set([product.thumbnail?.publicId, ...(product.galleryImages || []).map((i) => i.publicId), product.bannerImage?.publicId].filter(Boolean));
  await Promise.all(oldImages.filter((id) => !nextImages.has(id)).map(destroyImage));
  serverCache.invalidateTags(['products', 'home']);
  await writeAudit(req, 'product_updated', 'Product', product._id, { name: product.name, stockMovements: movements.length });
  return success(res, { message: 'Product updated successfully', data: product });
});

export const deleteProduct = asyncHandler(async (req, res) => {
  const isPermanent = req.query.permanent === 'true' || req.query.force === 'true';
  const product = await Product.findById(req.params.id);
  if (!product) throw new ApiError(404, 'Product not found');

  if (isPermanent) {
    const pendingOrders = await Order.countDocuments({
      'items.productId': product._id,
      status: { $in: ['pending', 'processing'] },
    });
    if (pendingOrders > 0) {
      throw new ApiError(
        400,
        `Cannot permanently delete "${product.name}" because it is associated with ${pendingOrders} pending/processing order(s). Please fulfill or cancel these orders first, or archive the product instead.`
      );
    }

    const imagesToClean = [
      product.thumbnail?.publicId,
      ...(product.galleryImages || []).map((img) => img?.publicId),
      product.bannerImage?.publicId,
    ].filter(Boolean);

    await Promise.allSettled(imagesToClean.map(destroyImage));

    await Promise.allSettled([
      ProductInteraction.deleteMany({ product: product._id }),
      RestockAlert.deleteMany({ product: product._id }),
      StockMovement.deleteMany({ product: product._id }),
    ]);

    await Product.deleteOne({ _id: product._id });
    serverCache.invalidateTags(['products', 'home']);
    await writeAudit(req, 'product_deleted', 'Product', product._id, { name: product.name, permanent: true });
    return success(res, { message: 'Product permanently deleted successfully' });
  }

  product.status = 'archived';
  await product.save();
  serverCache.invalidateTags(['products', 'home']);
  await writeAudit(req, 'product_archived', 'Product', product._id, { name: product.name });
  return success(res, { message: 'Product archived successfully' });
});

export const archiveProduct = deleteProduct;

export const createRestockAlert = asyncHandler(async (req, res) => {
  const { email, variantId } = req.body;
  const product = await Product.findById(req.params.id);
  if (!product) throw new ApiError(404, 'Product not found');

  const alert = await subscribeRestockAlert({
    productId: product._id,
    variantId: variantId || null,
    email,
    userId: req.user?._id || null,
  });

  return success(res, {
    status: 201,
    message: 'We will notify you immediately once this item is back in stock!',
    data: alert,
  });
});

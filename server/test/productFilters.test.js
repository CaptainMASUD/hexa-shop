import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Category from '../src/models/Category.js';
import Product from '../src/models/Product.js';
import serverCache from '../src/utils/cache.js';
import { productQuerySchema } from '../src/validations/schemas.js';
import {
  buildProductQuery,
  formatProductTypeLabel,
  getProductFilters,
  resolveCategoryId,
} from '../src/controllers/productController.js';

test('productQuerySchema accepts real filter params and ignores empty minPrice/maxPrice', () => {
  const parsed = productQuerySchema.parse({
    category: 'streaming',
    type: 'game_topup',
    brand: 'Netflix',
    platform: 'PC',
    region: 'Global',
    availability: 'in_stock',
    minPrice: '',
    maxPrice: '',
    sort: 'price_asc',
  });

  assert.equal(parsed.category, 'streaming');
  assert.equal(parsed.type, 'game_topup');
  assert.equal(parsed.brand, 'Netflix');
  assert.equal(parsed.platform, 'PC');
  assert.equal(parsed.region, 'Global');
  assert.equal(parsed.availability, 'in_stock');
  assert.equal(parsed.minPrice, undefined);
  assert.equal(parsed.maxPrice, undefined);
  assert.equal(parsed.sort, 'price_asc');
});

test('formatProductTypeLabel maps backend productType enums to user-friendly labels', () => {
  assert.equal(formatProductTypeLabel('game_topup'), 'Game Top-Up');
  assert.equal(formatProductTypeLabel('software_license'), 'Software License');
  assert.equal(formatProductTypeLabel('gift_card'), 'Gift Card / Voucher');
  assert.equal(formatProductTypeLabel('digital_account'), 'Digital Account');
  assert.equal(formatProductTypeLabel('subscription'), 'Streaming / Subscription');
  assert.equal(formatProductTypeLabel('custom_addon'), 'Custom Addon');
});

test('resolveCategoryId matches slug case-insensitively and scopes public queries to active categories', async () => {
  serverCache.clear();
  const catId = new mongoose.Types.ObjectId();
  const queries = [];
  const origFindOne = Category.findOne;

  Category.findOne = (q) => {
    queries.push(q);
    return {
      select() { return this; },
      async lean() {
        return q.slug === 'streaming' && q.status === 'active' ? { _id: catId } : null;
      },
    };
  };

  try {
    const resolved = await resolveCategoryId('  Streaming  ', false);
    assert.equal(resolved, String(catId));
    assert.deepEqual(queries[0], { slug: 'streaming', status: 'active' });

    const productFilter = await buildProductQuery(
      { category: 'Streaming', type: 'subscription', brand: 'Netflix', availability: 'in_stock' },
      false,
    );
    assert.equal(productFilter.status, 'active');
    assert.equal(String(productFilter.category), String(catId));
    assert.equal(productFilter.productType, 'subscription');
    assert.ok(productFilter.brand.$regex instanceof RegExp);
    assert.ok(Array.isArray(productFilter.$and));
  } finally {
    Category.findOne = origFindOne;
    serverCache.clear();
  }
});

test('getProductFilters returns real backend categories, product types, brands, platforms, regions and availability', async () => {
  serverCache.clear();
  serverCache.set('products:effective_price_ready', true, 3600, ['products']);

  const streamingId = new mongoose.Types.ObjectId();
  const gamingId = new mongoose.Types.ObjectId();

  const origCatFind = Category.find;
  const origProdAggregate = Product.aggregate;

  Category.find = () => ({
    select() { return this; },
    sort() { return this; },
    async lean() {
      return [
        { _id: streamingId, name: 'Streaming', slug: 'streaming', description: 'Streaming plans', displayOrder: 1 },
        { _id: gamingId, name: 'Gaming', slug: 'gaming', description: 'Game top-ups', displayOrder: 2 },
      ];
    },
  });

  let aggCall = 0;
  Product.aggregate = async () => {
    aggCall += 1;
    if (aggCall === 1) {
      return [
        { _id: streamingId, count: 3 },
        { _id: gamingId, count: 5 },
      ];
    }
    return [
      {
        productTypes: [
          { _id: 'game_topup', count: 5 },
          { _id: 'subscription', count: 3 },
        ],
        brands: [
          { _id: 'Netflix', count: 3 },
          { _id: 'Moonton', count: 2 },
        ],
        platforms: [{ _id: 'Mobile', count: 5 }],
        regions: [{ _id: 'Global', count: 8 }],
        summary: [{ total: 8, inStock: 7, minPrice: 120, maxPrice: 1490 }],
      },
    ];
  };

  let responsePayload = null;
  const res = {
    status() { return this; },
    json(body) {
      responsePayload = body;
      return this;
    },
  };

  try {
    await getProductFilters({ query: {} }, res, (err) => {
      if (err) throw err;
    });

    assert.equal(responsePayload.success, true);
    const { data } = responsePayload;
    assert.equal(data.categories.length, 2);
    assert.equal(data.categories[0].slug, 'streaming');
    assert.equal(data.categories[0].productCount, 3);
    assert.equal(data.categories[1].slug, 'gaming');
    assert.equal(data.categories[1].productCount, 5);
    assert.deepEqual(data.productTypes, [
      { value: 'game_topup', label: 'Game Top-Up', count: 5 },
      { value: 'subscription', label: 'Streaming / Subscription', count: 3 },
    ]);
    assert.deepEqual(data.brands, [
      { value: 'Netflix', label: 'Netflix', count: 3 },
      { value: 'Moonton', label: 'Moonton', count: 2 },
    ]);
    assert.deepEqual(data.platforms, [{ value: 'Mobile', label: 'Mobile', count: 5 }]);
    assert.deepEqual(data.regions, [{ value: 'Global', label: 'Global', count: 8 }]);
    assert.deepEqual(data.availability, { total: 8, in_stock: 7, out_of_stock: 1 });
    assert.deepEqual(data.priceRange, { min: 120, max: 1490 });
  } finally {
    Category.find = origCatFind;
    Product.aggregate = origProdAggregate;
    serverCache.clear();
  }
});

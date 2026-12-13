import test from 'node:test';
import assert from 'node:assert/strict';
import Product from '../src/models/Product.js';
import StockMovement from '../src/models/StockMovement.js';

test('Product schema stores purchasePrice and synchronizes with costPrice', async () => {
  const p = new Product({
    name: 'Test Netflix Subscription',
    slug: 'test-netflix-subscription',
    category: '64d2f0a1b2c3d4e5f6a7b8c9',
    regularPrice: 300,
    salePrice: 250,
    purchasePrice: 180,
    variants: [
      {
        name: '1 Month Shared',
        regularPrice: 300,
        salePrice: 250,
        purchasePrice: 180,
      },
    ],
  });

  await p.validate();

  assert.equal(p.purchasePrice, 180);
  assert.equal(p.costPrice, 180);
  assert.equal(p.variants[0].purchasePrice, 180);
  assert.equal(p.variants[0].costPrice, 180);

  // Profit calculations
  const profit = p.salePrice - p.purchasePrice;
  const margin = Math.round((profit / p.salePrice) * 100);
  assert.equal(profit, 70);
  assert.equal(margin, 28);
});

test('StockMovement schema validates purchasePrice', async () => {
  const sm = new StockMovement({
    product: '64d2f0a1b2c3d4e5f6a7b8c9',
    previousStock: 10,
    quantityChanged: 50,
    newStock: 60,
    purchasePrice: 175,
    reason: 'Restock batch #42',
  });

  await sm.validate();
  assert.equal(sm.purchasePrice, 175);
  assert.equal(sm.quantityChanged, 50);
});

test('Product pre-validate computes effectivePrice from active variants and base prices', async () => {
  const variantProd = new Product({
    name: 'Canva Pro',
    slug: 'canva-pro-test',
    category: '64d2f0a1b2c3d4e5f6a7b8c9',
    regularPrice: 999,
    salePrice: 0,
    variants: [
      { name: 'Inactive Cheap', regularPrice: 50, salePrice: 0, active: false },
      { name: '3 Months', regularPrice: 400, salePrice: 350, active: true },
      { name: '1 Year', regularPrice: 900, salePrice: 750, active: true },
    ],
  });
  await variantProd.validate();
  assert.equal(variantProd.effectivePrice, 350);

  const singleProd = new Product({
    name: 'Gift Card',
    slug: 'gift-card-test',
    category: '64d2f0a1b2c3d4e5f6a7b8c9',
    regularPrice: 500,
    salePrice: 420,
  });
  await singleProd.validate();
  assert.equal(singleProd.effectivePrice, 420);
});

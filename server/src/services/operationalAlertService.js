import Product from '../models/Product.js';
import InventoryItem from '../models/InventoryItem.js';
import Notification from '../models/Notification.js';
import serverCache from '../utils/cache.js';

const recentCutoff = () => new Date(Date.now() - 12 * 3600000);
const ALERT_CHECK_CACHE_KEY = 'admin_operational_alerts:checked';

export const ensureAdminOperationalAlerts = async () => {
  // Run operational alert scan at most once every 5 minutes instead of on every notification poll
  if (serverCache.get(ALERT_CHECK_CACHE_KEY)) return;
  serverCache.set(ALERT_CHECK_CACHE_KEY, true, 300, ['alerts']);

  const now = new Date();
  const soon = new Date(now.getTime() + 7 * 86400000);
  const cutoff = recentCutoff();

  const [products, expiring, recentAlerts] = await Promise.all([
    Product.find({ status: 'active' }).select('name stock variants.active variants.stock lowStockThreshold').lean(),
    InventoryItem.find({ status: 'available', expiresAt: { $ne: null, $gte: now, $lte: soon } })
      .populate('product', 'name')
      .limit(50)
      .lean(),
    Notification.find({
      audience: 'admin',
      type: { $in: ['out_of_stock', 'low_stock', 'inventory_expiry'] },
      createdAt: { $gte: cutoff },
    })
      .select('type metadata.productId metadata.inventoryItemId')
      .lean(),
  ]);

  const seenProducts = new Set();
  const seenInventory = new Set();
  for (const alert of recentAlerts) {
    if (alert.metadata?.productId) {
      seenProducts.add(`${alert.type}:${String(alert.metadata.productId)}`);
    }
    if (alert.metadata?.inventoryItemId) {
      seenInventory.add(`${alert.type}:${String(alert.metadata.inventoryItemId)}`);
    }
  }

  const toInsert = [];

  for (const p of products) {
    const stock = p.variants?.some((v) => v.active)
      ? p.variants.filter((v) => v.active).reduce((s, v) => s + Number(v.stock || 0), 0)
      : Number(p.stock || 0);
    if (stock <= Number(p.lowStockThreshold || 5)) {
      const type = stock <= 0 ? 'out_of_stock' : 'low_stock';
      const dedupeKey = `${type}:${String(p._id)}`;
      if (!seenProducts.has(dedupeKey)) {
        seenProducts.add(dedupeKey);
        toInsert.push({
          audience: 'admin',
          type,
          title: stock <= 0 ? 'Product out of stock' : 'Low stock alert',
          message: `${p.name} has ${stock} unit(s) available.`,
          link: '/admin/inventory',
          metadata: { productId: p._id, stock },
        });
      }
    }
  }

  for (const item of expiring) {
    const dedupeKey = `inventory_expiry:${String(item._id)}`;
    if (!seenInventory.has(dedupeKey)) {
      seenInventory.add(dedupeKey);
      toInsert.push({
        audience: 'admin',
        type: 'inventory_expiry',
        title: 'Digital inventory expires soon',
        message: `${item.product?.name || 'Inventory item'} expires on ${new Date(item.expiresAt).toLocaleDateString()}.`,
        link: '/admin/inventory',
        metadata: { inventoryItemId: item._id, productId: item.product?._id },
      });
    }
  }

  if (toInsert.length) {
    await Notification.insertMany(toInsert, { ordered: false }).catch(() => {});
  }
};

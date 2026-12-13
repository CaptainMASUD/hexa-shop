import mongoose from 'mongoose';
import connectDatabase from '../src/config/db.js';
import Product, { computeEffectivePrice } from '../src/models/Product.js';
import Order from '../src/models/Order.js';
import User from '../src/models/User.js';
import Category from '../src/models/Category.js';
import Banner from '../src/models/Banner.js';
import Bundle from '../src/models/Bundle.js';
import Promotion from '../src/models/Promotion.js';
import Coupon from '../src/models/Coupon.js';
import CouponUsage from '../src/models/CouponUsage.js';
import CouponUserUsage from '../src/models/CouponUserUsage.js';
import Cart from '../src/models/Cart.js';
import Notification from '../src/models/Notification.js';
import Subscription from '../src/models/Subscription.js';
import SupportTicket from '../src/models/SupportTicket.js';
import InventoryItem from '../src/models/InventoryItem.js';
import StockMovement from '../src/models/StockMovement.js';
import PaymentMethod from '../src/models/PaymentMethod.js';
import Review from '../src/models/Review.js';
import RefundRequest from '../src/models/RefundRequest.js';
import RestockAlert from '../src/models/RestockAlert.js';
import FraudBlock from '../src/models/FraudBlock.js';
import WalletTransaction from '../src/models/WalletTransaction.js';
import WalletCreditPackage from '../src/models/WalletCreditPackage.js';
import WalletCreditPurchase from '../src/models/WalletCreditPurchase.js';
import AffiliatePayout from '../src/models/AffiliatePayout.js';
import ActivityLog from '../src/models/ActivityLog.js';
import AuditLog from '../src/models/AuditLog.js';
import Session from '../src/models/Session.js';
import Role from '../src/models/Role.js';

const MODELS = [
  Product, Order, User, Category, Banner, Bundle, Promotion, Coupon, CouponUsage,
  CouponUserUsage, Cart, Notification, Subscription, SupportTicket, InventoryItem,
  StockMovement, PaymentMethod, Review, RefundRequest, RestockAlert, FraudBlock,
  WalletTransaction, WalletCreditPackage, WalletCreditPurchase, AffiliatePayout,
  ActivityLog, AuditLog, Session, Role,
];

async function run() {
  await connectDatabase();

  // 1. Backfill effectivePrice on any legacy Product docs before syncing indexes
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
    console.log(`Backfilled effectivePrice on ${missing.length} product(s).`);
  }

  // 2. Sync all model indexes in MongoDB
  for (const Model of MODELS) {
    await Model.syncIndexes();
    console.log(`Synced indexes for ${Model.modelName}`);
  }

  await mongoose.disconnect();
  console.log('All indexes synced successfully.');
}

run().catch((err) => {
  console.error('Index sync failed:', err);
  process.exit(1);
});

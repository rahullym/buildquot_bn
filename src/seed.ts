import 'dotenv/config';
import argon2 from 'argon2';
import { eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { subscriptionPlans, users } from './db/schema.js';

async function seed() {
  const plans = [
    {
      code: 'buyer_free',
      name: 'Buyer Free',
      audience: 'buyer' as const,
      billingPeriod: 'monthly' as const,
      price: '0',
      features: ['Up to 3 RFQs / month', 'Basic supplier search'],
      rfqLimit: 3,
    },
    {
      code: 'buyer_pro',
      name: 'Buyer Pro',
      audience: 'buyer' as const,
      billingPeriod: 'monthly' as const,
      price: '299',
      features: ['Unlimited RFQs', 'AI quote comparison', 'Priority support'],
      rfqLimit: null,
    },
    {
      code: 'buyer_pro_yearly',
      name: 'Buyer Pro (Yearly)',
      audience: 'buyer' as const,
      billingPeriod: 'yearly' as const,
      price: '2990',
      features: ['Unlimited RFQs', 'AI quote comparison', 'Priority support', '2 months free'],
      rfqLimit: null,
    },
    {
      code: 'supplier_free',
      name: 'Supplier Free',
      audience: 'supplier' as const,
      billingPeriod: 'monthly' as const,
      price: '0',
      features: ['Up to 5 quotes / month', 'Basic profile'],
      quoteLimit: 5,
    },
    {
      code: 'supplier_pro',
      name: 'Supplier Pro',
      audience: 'supplier' as const,
      billingPeriod: 'monthly' as const,
      price: '499',
      features: ['Unlimited quotes', 'Verified badge', 'Priority RFQ alerts'],
      quoteLimit: null,
    },
    {
      code: 'supplier_pro_yearly',
      name: 'Supplier Pro (Yearly)',
      audience: 'supplier' as const,
      billingPeriod: 'yearly' as const,
      price: '4990',
      features: ['Unlimited quotes', 'Verified badge', 'Priority RFQ alerts', '2 months free'],
      quoteLimit: null,
    },
  ];

  for (const p of plans) {
    await db.insert(subscriptionPlans).values(p).onConflictDoNothing({ target: subscriptionPlans.code });
  }

  const adminEmail = 'admin@buildquot.ae';
  const [existing] = await db.select().from(users).where(eq(users.email, adminEmail));
  if (!existing) {
    await db.insert(users).values({
      email: adminEmail,
      passwordHash: await argon2.hash('admin12345'),
      role: 'admin',
      name: 'Platform Admin',
    });
  }

  console.log('seed complete');
  process.exit(0);
}

seed().catch((e) => {
  console.error(e);
  process.exit(1);
});

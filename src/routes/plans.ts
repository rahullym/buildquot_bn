import { Router } from 'express';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.js';
import { subscriptionPlans, subscriptions } from '../db/schema.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const plansRouter = Router();

plansRouter.get('/', async (req, res) => {
  const audience = req.query.audience as 'buyer' | 'supplier' | undefined;
  const rows = audience
    ? await db
        .select()
        .from(subscriptionPlans)
        .where(and(eq(subscriptionPlans.audience, audience), eq(subscriptionPlans.isActive, true)))
    : await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.isActive, true));
  res.json(rows);
});

const planUpsert = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  audience: z.enum(['buyer', 'supplier']),
  billingPeriod: z.enum(['monthly', 'yearly']),
  price: z.number().nonnegative(),
  currency: z.string().default('AED'),
  features: z.array(z.string()).default([]),
  rfqLimit: z.number().int().nullable().optional(),
  quoteLimit: z.number().int().nullable().optional(),
  isActive: z.boolean().optional(),
});

plansRouter.post('/', requireAuth, requireRole('admin'), async (req, res) => {
  const parsed = planUpsert.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const [row] = await db
    .insert(subscriptionPlans)
    .values({ ...parsed.data, price: parsed.data.price.toString() })
    .returning();
  res.status(201).json(row);
});

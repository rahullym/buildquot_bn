import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.js';
import { subscriptionPlans, subscriptions, users } from '../db/schema.js';
import { requireAuth } from '../middleware/auth.js';

export const subscriptionsRouter = Router();

subscriptionsRouter.use(requireAuth);

subscriptionsRouter.get('/me', async (req, res) => {
  const rows = await db
    .select({
      id: subscriptions.id,
      status: subscriptions.status,
      currentPeriodStart: subscriptions.currentPeriodStart,
      currentPeriodEnd: subscriptions.currentPeriodEnd,
      cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
      plan: subscriptionPlans,
    })
    .from(subscriptions)
    .leftJoin(subscriptionPlans, eq(subscriptions.planId, subscriptionPlans.id))
    .where(eq(subscriptions.userId, req.auth!.userId))
    .orderBy(desc(subscriptions.createdAt));
  res.json(rows[0] ?? null);
});

const subscribeSchema = z.object({ planId: z.number().int() });

subscriptionsRouter.post('/subscribe', async (req, res) => {
  if (req.auth!.role === 'admin') return res.status(400).json({ error: 'admins do not subscribe' });
  const parsed = subscribeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const [plan] = await db
    .select()
    .from(subscriptionPlans)
    .where(eq(subscriptionPlans.id, parsed.data.planId));
  if (!plan || !plan.isActive) return res.status(404).json({ error: 'plan not found' });
  if (plan.audience !== req.auth!.role)
    return res.status(400).json({ error: `plan is for ${plan.audience}s` });

  const now = new Date();
  const periodEnd = new Date(now);
  if (plan.billingPeriod === 'yearly') periodEnd.setFullYear(periodEnd.getFullYear() + 1);
  else periodEnd.setMonth(periodEnd.getMonth() + 1);

  const [row] = await db
    .insert(subscriptions)
    .values({
      userId: req.auth!.userId,
      planId: plan.id,
      status: 'active',
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
    })
    .returning();
  res.status(201).json(row);
});

subscriptionsRouter.post('/cancel', async (req, res) => {
  const [current] = await db
    .select()
    .from(subscriptions)
    .where(and(eq(subscriptions.userId, req.auth!.userId), eq(subscriptions.status, 'active')))
    .orderBy(desc(subscriptions.createdAt));
  if (!current) return res.status(404).json({ error: 'no active subscription' });
  const [updated] = await db
    .update(subscriptions)
    .set({ cancelAtPeriodEnd: true })
    .where(eq(subscriptions.id, current.id))
    .returning();
  res.json(updated);
});

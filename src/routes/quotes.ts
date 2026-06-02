import { Router } from 'express';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.js';
import { quotes, quoteItems, rfqs, suppliers } from '../db/schema.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const quotesRouter = Router();

quotesRouter.use(requireAuth);

quotesRouter.get('/', async (req, res) => {
  const rfqIdParam = req.query.rfqId ? Number(req.query.rfqId) : undefined;

  if (req.auth!.role === 'admin') {
    const rows = rfqIdParam
      ? await db.select().from(quotes).where(eq(quotes.rfqId, rfqIdParam))
      : await db.select().from(quotes);
    return res.json(rows);
  }

  if (req.auth!.role === 'buyer') {
    // quotes on RFQs the buyer owns
    const myRfqs = await db
      .select({ id: rfqs.id })
      .from(rfqs)
      .where(eq(rfqs.buyerId, req.auth!.userId));
    const ids = myRfqs.map((r) => r.id);
    if (!ids.length) return res.json([]);
    const filter = rfqIdParam
      ? and(inArray(quotes.rfqId, ids), eq(quotes.rfqId, rfqIdParam))
      : inArray(quotes.rfqId, ids);
    return res.json(await db.select().from(quotes).where(filter));
  }

  // supplier — only their own quotes
  const [supplier] = await db
    .select()
    .from(suppliers)
    .where(eq(suppliers.userId, req.auth!.userId));
  if (!supplier) return res.json([]);
  const filter = rfqIdParam
    ? and(eq(quotes.supplierId, supplier.id), eq(quotes.rfqId, rfqIdParam))
    : eq(quotes.supplierId, supplier.id);
  res.json(await db.select().from(quotes).where(filter));
});

quotesRouter.get('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const [quote] = await db.select().from(quotes).where(eq(quotes.id, id));
  if (!quote) return res.status(404).json({ error: 'not found' });
  const items = await db.select().from(quoteItems).where(eq(quoteItems.quoteId, id));
  res.json({ ...quote, items });
});

const quoteSchema = z.object({
  rfqId: z.number().int(),
  total: z.number().nonnegative(),
  currency: z.string().default('AED'),
  deliveryDays: z.number().int().nonnegative().optional(),
  validUntil: z.string().optional(),
  notes: z.string().optional(),
  items: z
    .array(
      z.object({
        rfqItemId: z.number().int().optional(),
        description: z.string().min(1),
        quantity: z.number().positive(),
        unitPrice: z.number().nonnegative(),
        notes: z.string().optional(),
      })
    )
    .default([]),
});

quotesRouter.post('/', requireRole('supplier'), async (req, res) => {
  const parsed = quoteSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const [supplier] = await db
    .select()
    .from(suppliers)
    .where(eq(suppliers.userId, req.auth!.userId));
  if (!supplier) return res.status(400).json({ error: 'supplier profile missing' });

  const [quote] = await db
    .insert(quotes)
    .values({
      rfqId: parsed.data.rfqId,
      supplierId: supplier.id,
      total: parsed.data.total.toString(),
      currency: parsed.data.currency,
      deliveryDays: parsed.data.deliveryDays,
      validUntil: parsed.data.validUntil,
      notes: parsed.data.notes,
      status: 'submitted',
      submittedAt: new Date(),
    })
    .returning();

  if (parsed.data.items.length) {
    await db.insert(quoteItems).values(
      parsed.data.items.map((it) => ({
        quoteId: quote.id,
        rfqItemId: it.rfqItemId,
        description: it.description,
        quantity: it.quantity.toString(),
        unitPrice: it.unitPrice.toString(),
        notes: it.notes,
      }))
    );
  }
  res.status(201).json(quote);
});

const statusSchema = z.object({
  status: z.enum(['shortlisted', 'accepted', 'rejected']),
});

quotesRouter.patch('/:id/status', requireRole('buyer'), async (req, res) => {
  const id = Number(req.params.id);
  const parsed = statusSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const [quote] = await db.select().from(quotes).where(eq(quotes.id, id));
  if (!quote) return res.status(404).json({ error: 'not found' });
  const [rfq] = await db.select().from(rfqs).where(eq(rfqs.id, quote.rfqId));
  if (rfq.buyerId !== req.auth!.userId) return res.status(403).json({ error: 'forbidden' });
  const [updated] = await db
    .update(quotes)
    .set({ status: parsed.data.status })
    .where(eq(quotes.id, id))
    .returning();
  res.json(updated);
});

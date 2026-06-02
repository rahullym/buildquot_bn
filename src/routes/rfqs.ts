import { Router } from 'express';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.js';
import { rfqs, rfqItems, rfqInvites, suppliers } from '../db/schema.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const rfqsRouter = Router();

rfqsRouter.use(requireAuth);

rfqsRouter.get('/', async (req, res) => {
  if (req.auth!.role === 'admin') {
    return res.json(await db.select().from(rfqs));
  }
  if (req.auth!.role === 'buyer') {
    return res.json(await db.select().from(rfqs).where(eq(rfqs.buyerId, req.auth!.userId)));
  }
  // supplier — only RFQs they were invited to
  const [supplier] = await db
    .select()
    .from(suppliers)
    .where(eq(suppliers.userId, req.auth!.userId));
  if (!supplier) return res.json([]);
  const invites = await db
    .select({ rfqId: rfqInvites.rfqId })
    .from(rfqInvites)
    .where(eq(rfqInvites.supplierId, supplier.id));
  const ids = invites.map((i) => i.rfqId);
  if (!ids.length) return res.json([]);
  res.json(await db.select().from(rfqs).where(inArray(rfqs.id, ids)));
});

rfqsRouter.get('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const [rfq] = await db.select().from(rfqs).where(eq(rfqs.id, id));
  if (!rfq) return res.status(404).json({ error: 'not found' });
  const items = await db.select().from(rfqItems).where(eq(rfqItems.rfqId, id));
  res.json({ ...rfq, items });
});

const rfqSchema = z.object({
  projectId: z.number().int().optional(),
  title: z.string().min(1),
  description: z.string().optional(),
  category: z.string().optional(),
  status: z.enum(['draft', 'open', 'closed', 'awarded', 'cancelled']).optional(),
  dueDate: z.string().datetime().optional(),
  items: z
    .array(
      z.object({
        description: z.string().min(1),
        category: z.string().optional(),
        quantity: z.number().positive(),
        unit: z.string().optional(),
        notes: z.string().optional(),
      })
    )
    .default([]),
});

rfqsRouter.post('/', requireRole('buyer'), async (req, res) => {
  const parsed = rfqSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const [rfq] = await db
    .insert(rfqs)
    .values({
      buyerId: req.auth!.userId,
      projectId: parsed.data.projectId,
      title: parsed.data.title,
      description: parsed.data.description,
      category: parsed.data.category,
      status: parsed.data.status,
      dueDate: parsed.data.dueDate ? new Date(parsed.data.dueDate) : undefined,
    })
    .returning();

  if (parsed.data.items.length) {
    await db.insert(rfqItems).values(
      parsed.data.items.map((it) => ({
        rfqId: rfq.id,
        description: it.description,
        category: it.category,
        quantity: it.quantity.toString(),
        unit: it.unit,
        notes: it.notes,
      }))
    );
  }
  res.status(201).json(rfq);
});

const inviteSchema = z.object({ supplierIds: z.array(z.number().int()).min(1) });

rfqsRouter.post('/:id/invite', requireRole('buyer'), async (req, res) => {
  const id = Number(req.params.id);
  const parsed = inviteSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const [rfq] = await db.select().from(rfqs).where(eq(rfqs.id, id));
  if (!rfq || rfq.buyerId !== req.auth!.userId) return res.status(404).json({ error: 'not found' });
  await db
    .insert(rfqInvites)
    .values(parsed.data.supplierIds.map((sid) => ({ rfqId: id, supplierId: sid })))
    .onConflictDoNothing();
  res.status(201).json({ ok: true });
});

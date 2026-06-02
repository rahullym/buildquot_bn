import { Router } from 'express';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.js';
import { suppliers, users } from '../db/schema.js';
import { requireAuth } from '../middleware/auth.js';

export const suppliersRouter = Router();

suppliersRouter.get('/', async (_req, res) => {
  const rows = await db
    .select({
      id: suppliers.id,
      userId: suppliers.userId,
      disciplines: suppliers.disciplines,
      rating: suppliers.rating,
      ratingCount: suppliers.ratingCount,
      verified: suppliers.verified,
      about: suppliers.about,
      name: users.name,
      company: users.company,
    })
    .from(suppliers)
    .leftJoin(users, eq(suppliers.userId, users.id));
  res.json(rows);
});

suppliersRouter.get('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const [row] = await db
    .select({
      id: suppliers.id,
      userId: suppliers.userId,
      disciplines: suppliers.disciplines,
      rating: suppliers.rating,
      ratingCount: suppliers.ratingCount,
      verified: suppliers.verified,
      about: suppliers.about,
      name: users.name,
      company: users.company,
    })
    .from(suppliers)
    .leftJoin(users, eq(suppliers.userId, users.id))
    .where(eq(suppliers.id, id));
  if (!row) return res.status(404).json({ error: 'not found' });
  res.json(row);
});

const profileSchema = z.object({
  disciplines: z.array(z.string()).optional(),
  about: z.string().optional(),
});

suppliersRouter.patch('/me', requireAuth, async (req, res) => {
  if (req.auth!.role !== 'supplier') return res.status(403).json({ error: 'forbidden' });
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const [row] = await db
    .update(suppliers)
    .set(parsed.data)
    .where(eq(suppliers.userId, req.auth!.userId))
    .returning();
  res.json(row);
});

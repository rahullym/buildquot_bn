import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.js';
import { notifications } from '../db/schema.js';
import { requireAuth } from '../middleware/auth.js';

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get('/', async (req, res) => {
  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, req.auth!.userId))
    .orderBy(desc(notifications.createdAt));
  res.json(rows);
});

notificationsRouter.post('/:id/read', async (req, res) => {
  const id = Number(req.params.id);
  const [row] = await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.id, id), eq(notifications.userId, req.auth!.userId)))
    .returning();
  if (!row) return res.status(404).json({ error: 'not found' });
  res.json(row);
});

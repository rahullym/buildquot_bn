import { Router } from 'express';
import { eq, and } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.js';
import { projects } from '../db/schema.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const projectsRouter = Router();

projectsRouter.use(requireAuth);

projectsRouter.get('/', async (req, res) => {
  const rows =
    req.auth!.role === 'admin'
      ? await db.select().from(projects)
      : await db.select().from(projects).where(eq(projects.ownerId, req.auth!.userId));
  res.json(rows);
});

projectsRouter.get('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const [row] = await db.select().from(projects).where(eq(projects.id, id));
  if (!row) return res.status(404).json({ error: 'not found' });
  if (req.auth!.role !== 'admin' && row.ownerId !== req.auth!.userId)
    return res.status(403).json({ error: 'forbidden' });
  res.json(row);
});

const projectSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  status: z.enum(['draft', 'active', 'on_hold', 'completed', 'cancelled']).optional(),
  budget: z.number().nonnegative().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

projectsRouter.post('/', requireRole('buyer'), async (req, res) => {
  const parsed = projectSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const [row] = await db
    .insert(projects)
    .values({
      ownerId: req.auth!.userId,
      name: parsed.data.name,
      description: parsed.data.description,
      status: parsed.data.status,
      budget: parsed.data.budget?.toString(),
      startDate: parsed.data.startDate,
      endDate: parsed.data.endDate,
    })
    .returning();
  res.status(201).json(row);
});

projectsRouter.delete('/:id', requireRole('buyer', 'admin'), async (req, res) => {
  const id = Number(req.params.id);
  await db
    .delete(projects)
    .where(
      req.auth!.role === 'admin'
        ? eq(projects.id, id)
        : and(eq(projects.id, id), eq(projects.ownerId, req.auth!.userId))
    );
  res.status(204).end();
});

import { Router } from 'express';
import argon2 from 'argon2';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.js';
import { users, suppliers } from '../db/schema.js';
import { signToken, requireAuth } from '../middleware/auth.js';

export const authRouter = Router();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  role: z.enum(['buyer', 'supplier']),
  name: z.string().min(1),
  company: z.string().optional(),
  phone: z.string().optional(),
  disciplines: z.array(z.string()).optional(),
});

authRouter.post('/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const { email, password, role, name, company, phone, disciplines } = parsed.data;

  const existing = await db.select().from(users).where(eq(users.email, email));
  if (existing.length) return res.status(409).json({ error: 'email already registered' });

  const passwordHash = await argon2.hash(password);
  const [user] = await db
    .insert(users)
    .values({ email, passwordHash, role, name, company, phone })
    .returning();

  if (role === 'supplier') {
    await db.insert(suppliers).values({ userId: user.id, disciplines: disciplines ?? [] });
  }

  const token = signToken({ userId: user.id, role: user.role });
  res.cookie('token', token, { httpOnly: true, sameSite: 'lax', maxAge: 7 * 24 * 3600 * 1000 });
  res.status(201).json({ id: user.id, email: user.email, role: user.role, name: user.name });
});

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

authRouter.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const [user] = await db.select().from(users).where(eq(users.email, parsed.data.email));
  if (!user || !(await argon2.verify(user.passwordHash, parsed.data.password))) {
    return res.status(401).json({ error: 'invalid credentials' });
  }
  const token = signToken({ userId: user.id, role: user.role });
  res.cookie('token', token, { httpOnly: true, sameSite: 'lax', maxAge: 7 * 24 * 3600 * 1000 });
  res.json({ id: user.id, email: user.email, role: user.role, name: user.name });
});

authRouter.post('/logout', (_req, res) => {
  res.clearCookie('token');
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const [user] = await db.select().from(users).where(eq(users.id, req.auth!.userId));
  if (!user) return res.status(404).json({ error: 'not found' });
  res.json({ id: user.id, email: user.email, role: user.role, name: user.name, company: user.company });
});

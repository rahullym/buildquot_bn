import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { authRouter } from './routes/auth.js';
import { plansRouter } from './routes/plans.js';
import { subscriptionsRouter } from './routes/subscriptions.js';
import { projectsRouter } from './routes/projects.js';
import { rfqsRouter } from './routes/rfqs.js';
import { quotesRouter } from './routes/quotes.js';
import { suppliersRouter } from './routes/suppliers.js';
import { notificationsRouter } from './routes/notifications.js';
import { errorHandler } from './middleware/error.js';

const app = express();

app.use(
  cors({
    origin: process.env.CORS_ORIGIN?.split(',') ?? ['http://localhost:3000'],
    credentials: true,
  })
);
app.use(express.json());
app.use(cookieParser());

app.get('/health', (_req, res) => res.json({ ok: true }));
app.use('/api/auth', authRouter);
app.use('/api/plans', plansRouter);
app.use('/api/subscriptions', subscriptionsRouter);
app.use('/api/projects', projectsRouter);
app.use('/api/rfqs', rfqsRouter);
app.use('/api/quotes', quotesRouter);
app.use('/api/suppliers', suppliersRouter);
app.use('/api/notifications', notificationsRouter);

app.use(errorHandler);

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => {
  console.log(`backend listening on http://localhost:${port}`);
});

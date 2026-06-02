import {
  pgTable,
  serial,
  text,
  timestamp,
  numeric,
  integer,
  boolean,
  pgEnum,
  jsonb,
  date,
  primaryKey,
} from 'drizzle-orm/pg-core';

export const userRoleEnum = pgEnum('user_role', ['buyer', 'supplier', 'admin']);
export const planAudienceEnum = pgEnum('plan_audience', ['buyer', 'supplier']);
export const billingPeriodEnum = pgEnum('billing_period', ['monthly', 'yearly']);
export const subscriptionStatusEnum = pgEnum('subscription_status', [
  'trialing',
  'active',
  'past_due',
  'canceled',
  'expired',
]);
export const projectStatusEnum = pgEnum('project_status', [
  'draft',
  'active',
  'on_hold',
  'completed',
  'cancelled',
]);
export const rfqStatusEnum = pgEnum('rfq_status', [
  'draft',
  'open',
  'closed',
  'awarded',
  'cancelled',
]);
export const inviteStatusEnum = pgEnum('invite_status', [
  'invited',
  'viewed',
  'declined',
  'quoted',
]);
export const quoteStatusEnum = pgEnum('quote_status', [
  'draft',
  'submitted',
  'shortlisted',
  'accepted',
  'rejected',
  'withdrawn',
]);
export const notificationTypeEnum = pgEnum('notification_type', [
  'rfq_invite',
  'quote_submitted',
  'quote_accepted',
  'quote_rejected',
  'subscription',
  'system',
]);

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: userRoleEnum('role').notNull(),
  name: text('name'),
  company: text('company'),
  phone: text('phone'),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const subscriptionPlans = pgTable('subscription_plans', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  audience: planAudienceEnum('audience').notNull(),
  billingPeriod: billingPeriodEnum('billing_period').notNull(),
  price: numeric('price', { precision: 12, scale: 2 }).notNull(),
  currency: text('currency').default('AED').notNull(),
  features: jsonb('features').$type<string[]>().default([]).notNull(),
  rfqLimit: integer('rfq_limit'),
  quoteLimit: integer('quote_limit'),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const subscriptions = pgTable('subscriptions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  planId: integer('plan_id').references(() => subscriptionPlans.id).notNull(),
  status: subscriptionStatusEnum('status').notNull(),
  currentPeriodStart: timestamp('current_period_start').notNull(),
  currentPeriodEnd: timestamp('current_period_end').notNull(),
  cancelAtPeriodEnd: boolean('cancel_at_period_end').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const suppliers = pgTable('suppliers', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull().unique(),
  disciplines: jsonb('disciplines').$type<string[]>().default([]).notNull(),
  rating: numeric('rating', { precision: 3, scale: 2 }).default('0'),
  ratingCount: integer('rating_count').default(0).notNull(),
  verified: boolean('verified').default(false).notNull(),
  about: text('about'),
});

export const projects = pgTable('projects', {
  id: serial('id').primaryKey(),
  ownerId: integer('owner_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  name: text('name').notNull(),
  description: text('description'),
  status: projectStatusEnum('status').default('draft').notNull(),
  budget: numeric('budget', { precision: 14, scale: 2 }),
  startDate: date('start_date'),
  endDate: date('end_date'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const rfqs = pgTable('rfqs', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id').references(() => projects.id, { onDelete: 'cascade' }),
  buyerId: integer('buyer_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  title: text('title').notNull(),
  description: text('description'),
  category: text('category'),
  status: rfqStatusEnum('status').default('draft').notNull(),
  dueDate: timestamp('due_date'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const rfqItems = pgTable('rfq_items', {
  id: serial('id').primaryKey(),
  rfqId: integer('rfq_id').references(() => rfqs.id, { onDelete: 'cascade' }).notNull(),
  description: text('description').notNull(),
  category: text('category'),
  quantity: numeric('quantity', { precision: 12, scale: 2 }).notNull(),
  unit: text('unit'),
  notes: text('notes'),
});

export const rfqInvites = pgTable(
  'rfq_invites',
  {
    rfqId: integer('rfq_id').references(() => rfqs.id, { onDelete: 'cascade' }).notNull(),
    supplierId: integer('supplier_id').references(() => suppliers.id, { onDelete: 'cascade' }).notNull(),
    status: inviteStatusEnum('status').default('invited').notNull(),
    invitedAt: timestamp('invited_at').defaultNow().notNull(),
  },
  (t) => ({ pk: primaryKey({ columns: [t.rfqId, t.supplierId] }) })
);

export const quotes = pgTable('quotes', {
  id: serial('id').primaryKey(),
  rfqId: integer('rfq_id').references(() => rfqs.id, { onDelete: 'cascade' }).notNull(),
  supplierId: integer('supplier_id').references(() => suppliers.id, { onDelete: 'cascade' }).notNull(),
  total: numeric('total', { precision: 14, scale: 2 }).default('0').notNull(),
  currency: text('currency').default('AED').notNull(),
  deliveryDays: integer('delivery_days'),
  validUntil: date('valid_until'),
  notes: text('notes'),
  status: quoteStatusEnum('status').default('draft').notNull(),
  submittedAt: timestamp('submitted_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const quoteItems = pgTable('quote_items', {
  id: serial('id').primaryKey(),
  quoteId: integer('quote_id').references(() => quotes.id, { onDelete: 'cascade' }).notNull(),
  rfqItemId: integer('rfq_item_id').references(() => rfqItems.id, { onDelete: 'set null' }),
  description: text('description').notNull(),
  quantity: numeric('quantity', { precision: 12, scale: 2 }).default('1').notNull(),
  unitPrice: numeric('unit_price', { precision: 12, scale: 2 }).default('0').notNull(),
  notes: text('notes'),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  type: notificationTypeEnum('type').notNull(),
  title: text('title').notNull(),
  body: text('body'),
  payload: jsonb('payload'),
  readAt: timestamp('read_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

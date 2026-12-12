import { z } from 'zod';

/** Treats empty strings from HTML forms as "not provided". */
const blankToUndefined = (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value);
const optionalText = (schema) => z.preprocess(blankToUndefined, schema.optional());

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

/** Money is always an integer number of minor units (e.g. paise): 12050 = 120.50. */
export const money = z
  .number({ invalid_type_error: 'Amount must be a number' })
  .int('Amount must be an integer number of minor units (e.g. 12050 for 120.50)')
  .positive('Amount must be greater than zero')
  .max(100_000_000_00, 'Amount is too large');

export const idParams = z.object({ id: objectId });

export const pagination = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

// ---- Users -------------------------------------------------------------------------

const userFields = {
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60),
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  phone: optionalText(z.string().trim().regex(/^\+?[0-9\s-]{7,20}$/, 'Invalid phone number')),
  bio: optionalText(z.string().trim().max(200)),
  imageUri: optionalText(z.string().trim().url('Image must be a valid URL')),
};

export const createUserBody = z.object(userFields).strict();
export const updateUserBody = z
  .object(userFields)
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0, 'Nothing to update');

export const listUsersQuery = z.object({ search: optionalText(z.string().trim().max(60)) });

export const userExpensesQuery = pagination.extend({ with: optionalText(objectId) });

// ---- Groups ------------------------------------------------------------------------

const groupFields = {
  title: z.string().trim().min(2, 'Title must be at least 2 characters').max(80),
  description: optionalText(z.string().trim().max(300)),
  imageUri: optionalText(z.string().trim().url('Image must be a valid URL')),
};

export const createGroupBody = z
  .object({ ...groupFields, members: z.array(objectId).min(1, 'Add at least one member').max(50) })
  .strict();

export const updateGroupBody = z
  .object(groupFields)
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0, 'Nothing to update');

export const addMembersBody = z.object({ members: z.array(objectId).min(1).max(50) }).strict();

export const memberParams = z.object({ id: objectId, userId: objectId });

export const listGroupsQuery = z.object({ member: optionalText(objectId) });

// ---- Expenses ----------------------------------------------------------------------

const participant = z
  .object({
    user: objectId,
    amount: z.number().int('Share must be an integer number of minor units').nonnegative().optional(),
    percent: z.number().min(0).max(100).optional(),
  })
  .strict();

export const expenseBody = z
  .object({
    title: z.string().trim().min(1, 'Title is required').max(100),
    amount: money,
    currency: optionalText(z.string().trim().length(3).toUpperCase()),
    paidBy: objectId,
    splitType: z.enum(['EQUAL', 'EXACT', 'PERCENTAGE']),
    participants: z.array(participant).min(1, 'Add at least one participant').max(50),
    group: z.preprocess(blankToUndefined, objectId.nullable().optional()),
    notes: optionalText(z.string().trim().max(500)),
    date: optionalText(z.coerce.date()),
  })
  .strict();

export const updateExpenseBody = expenseBody.extend({
  version: z.number().int().nonnegative({ message: 'version is required for edits' }),
});

// ---- Settlements -------------------------------------------------------------------

export const createSettlementBody = z
  .object({
    from: objectId,
    to: objectId,
    amount: money,
    currency: optionalText(z.string().trim().length(3).toUpperCase()),
    group: z.preprocess(blankToUndefined, objectId.nullable().optional()),
    note: optionalText(z.string().trim().max(200)),
    date: optionalText(z.coerce.date()),
  })
  .strict()
  .refine((body) => body.from !== body.to, { message: 'A user cannot pay themselves', path: ['to'] });

export const listSettlementsQuery = pagination.extend({
  user: optionalText(objectId),
  group: optionalText(objectId),
});

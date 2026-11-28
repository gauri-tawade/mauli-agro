import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { customers, roles, users } from './schema.ts';

export async function getOrCreateUser(params: {
  uid: string;
  email?: string;
  name?: string;
  mobile?: string | null;
}) {
  const cleanEmail = (params.email || '').trim().toLowerCase();
  const cleanName = (params.name || cleanEmail.split('@')[0] || 'Mauli Buyer').trim().slice(0, 120);

  try {
    // Check if an existing account matches by email (e.g. migrating/linking customer or admin)
    if (cleanEmail) {
      const existingByEmail = await db
        .select()
        .from(users)
        .where(eq(users.email, cleanEmail))
        .limit(1);

      if (existingByEmail.length > 0) {
        const existing = existingByEmail[0];
        if (existing.uid !== params.uid) {
          const updated = await db
            .update(users)
            .set({
              uid: params.uid,
              name: existing.name || cleanName,
              updatedAt: new Date(),
            })
            .where(eq(users.id, existing.id))
            .returning();
          return updated[0];
        }
        return existing;
      }
    }

    const customerRole = await db.select({ id: roles.id }).from(roles).where(eq(roles.name, 'customer')).limit(1);

    const result = await db
      .insert(users)
      .values({
        uid: params.uid,
        roleId: customerRole[0]?.id ?? null,
        email: cleanEmail,
        name: cleanName,
        mobile: params.mobile ?? null,
        role: 'customer',
        businessType: 'Trader',
        district: 'Hingoli',
        permissions: { crm: false, rates: false, cms: false, products: false, users: false },
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: cleanEmail,
          name: cleanName,
          updatedAt: new Date(),
        },
      })
      .returning();

    const userRow = result[0];

    // Ensure matching B2B customer profile exists if mobile is present
    if (userRow && userRow.mobile) {
      await db
        .insert(customers)
        .values({
          userId: userRow.id,
          name: userRow.name,
          mobile: userRow.mobile,
          email: userRow.email,
          businessType: userRow.businessType,
          companyName: userRow.companyName,
          gstNumber: userRow.gstNumber,
          district: userRow.district || 'Hingoli',
          taluka: userRow.taluka,
          pincode: userRow.pincode,
        })
        .onConflictDoNothing({ target: customers.mobile });
    }

    return userRow;
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getUserById(id: number) {
  try {
    const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed in getUserById:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getUserByUid(uid: string) {
  try {
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed in getUserByUid:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

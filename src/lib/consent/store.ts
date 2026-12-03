import { buildConsentRows, type ConsentInput } from "./logic";

// Minimal structural type of the supabase client used here, so tests can fake it.
type Result = PromiseLike<{ error: unknown }>;
export type ConsentDb = {
  from(table: string): {
    insert(rows: unknown): Result;
    update(values: unknown): { eq(column: string, value: string): Result };
  };
};

export async function writeConsents(
  db: ConsentDb,
  args: {
    userId: string;
    contactId: string;
    packageId: string;
    currency: string;
    consents: ConsentInput;
    nowIso: string;
  },
): Promise<void> {
  const { error: insertError } = await db.from("consent_records").insert(
    buildConsentRows({ ...args, contactId: args.contactId }),
  );
  if (insertError) throw new Error("Could not record consents");
  const { error: updateError } = await db
    .from("contacts")
    .update({
      payment_followup_consent: args.consents.payment_followup,
      service_messages_consent: args.consents.service_messages,
      consent_recorded_at: args.nowIso,
    })
    .eq("id", args.contactId);
  if (updateError) throw new Error("Could not update contact consents");
}

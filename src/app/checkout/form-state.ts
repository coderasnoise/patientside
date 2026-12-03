export type ConsentFormState = {
  fieldErrors?: { no_refund_immediate_start?: string };
  formError?: string;
  values?: { payment_followup: boolean; service_messages: boolean };
} | undefined;

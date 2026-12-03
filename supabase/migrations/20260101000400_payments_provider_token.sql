-- iyzico Checkout Form: the token returned by "initialize" identifies the payment when iyzico
-- calls our callback (which carries no user session). Only service_role writes payments.
alter table public.payments
  add column provider_token text unique,
  add column provider_conversation_id text,
  add column failure_reason text;

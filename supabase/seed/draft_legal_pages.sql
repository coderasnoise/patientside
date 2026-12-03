-- DRAFT LEGAL PAGE SKELETONS. NOT a migration: run by hand (SQL editor / psql) when wanted.
--
-- Creates or refreshes outlines for the legal pages with published = false, so they stay hidden (404)
-- until the owner publishes them in the panel. The texts below are NOT legal text: every section is a
-- placeholder for the lawyer. Re-running overwrites title/body of these four slugs ONLY while they are
-- still unpublished; a page that has been published (and edited) is never touched.

insert into public.site_pages (slug, title, body, published) values
  ('terms', 'Terms of service (DRAFT)', $draft$**DRAFT – NOT LEGAL ADVICE – DO NOT PUBLISH UNTIL REVIEWED**

## 1. Who we are

[to be written by the lawyer]

## 2. The service

[to be written by the lawyer]

## 3. Prices and payment

[to be written by the lawyer]

## 4. Start of service and no refunds

[to be written by the lawyer]

## 5. Your obligations

[to be written by the lawyer]

## 6. What we do not do (no medical advice, no clinic recommendations)

[to be written by the lawyer]

## 7. Liability

[to be written by the lawyer]

## 8. Changes to these terms

[to be written by the lawyer]

## 9. Governing law and disputes

[to be written by the lawyer]

## 10. Contact

[to be written by the lawyer]$draft$, false),
  ('privacy', 'Privacy policy (DRAFT)', $draft$**DRAFT – NOT LEGAL ADVICE – DO NOT PUBLISH UNTIL REVIEWED**

## 1. Who is responsible for your data

[to be written by the lawyer]

## 2. What data we collect

[to be written by the lawyer]

## 3. Why we use it and the legal basis

[to be written by the lawyer]

## 4. Health related information shared in messages

[to be written by the lawyer]

## 5. Who we share it with (processors)

[to be written by the lawyer]

## 6. International transfers

[to be written by the lawyer]

## 7. How long we keep it

[to be written by the lawyer]

## 8. Your rights

[to be written by the lawyer]

## 9. Deleting your account

[to be written by the lawyer]

## 10. Contact and complaints

[to be written by the lawyer]$draft$, false),
  ('cookies', 'Cookie policy (DRAFT)', $draft$**DRAFT – NOT LEGAL ADVICE – DO NOT PUBLISH UNTIL REVIEWED**

## 1. What cookies are

[to be written by the lawyer]

## 2. Strictly necessary cookies

[to be written by the lawyer]

## 3. Analytics cookies

[to be written by the lawyer]

## 4. Marketing cookies

[to be written by the lawyer]

## 5. How to change your choice

[to be written by the lawyer]

## 6. Contact

[to be written by the lawyer]$draft$, false),
  ('distance-sales', 'Distance sales agreement (DRAFT)', $draft$**DRAFT – NOT LEGAL ADVICE – DO NOT PUBLISH UNTIL REVIEWED**

## 1. Parties

[to be written by the lawyer]

## 2. Subject of the agreement

[to be written by the lawyer]

## 3. Price, currency and payment

[to be written by the lawyer]

## 4. Delivery and start of the service

[to be written by the lawyer]

## 5. Right of withdrawal and its exceptions

[to be written by the lawyer]

## 6. Complaints and dispute resolution

[to be written by the lawyer]

## 7. Contact

[to be written by the lawyer]$draft$, false)
on conflict (slug) do update
  set title = excluded.title,
      body = excluded.body
  where public.site_pages.published = false;

// Cache tags shared by the cached public reads and the admin actions that invalidate them.
export const PACKAGES_TAG = "packages";
export const PAGES_TAG = "site-pages";
export const pageTag = (slug: string) => `site-page:${slug}`;
export const REVIEWS_TAG = "reviews";

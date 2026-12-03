// iyzico's Checkout Form initialize schema marks these buyer/address fields as REQUIRED
// (buyer.identityNumber, buyer.registrationAddress, buyer.city, buyer.country, billingAddress.*).
// The docs we found do not describe foreign buyers or a "no ID" option (see docs/payments.md).
// Our patients are foreign, do not have a Turkish ID number and we do not collect an address,
// so we send these clearly named constants. ASSUMPTION: iyzico accepts them in sandbox and for our
// merchant account; confirm with iyzico before going live. Never put a real person's data here.
export const PLACEHOLDER_IDENTITY_NUMBER = "11111111111";
export const PLACEHOLDER_ADDRESS = "Not provided (international patient)";
export const PLACEHOLDER_CITY = "Istanbul";
export const PLACEHOLDER_COUNTRY = "Turkey";
export const PLACEHOLDER_ZIP = "34000";
export const PLACEHOLDER_NAME = "Patient";
export const PLACEHOLDER_SURNAME = "Patient";
export const PLACEHOLDER_IP = "127.0.0.1";
export const BASKET_CATEGORY = "Service";

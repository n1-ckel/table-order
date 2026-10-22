// Accounts allowed to set up new restaurants (must match firestore.rules).
export const PLATFORM_ADMINS = ['sattchit@gmail.com'];
export const canCreateRestaurant = (email) => PLATFORM_ADMINS.includes((email || '').toLowerCase());

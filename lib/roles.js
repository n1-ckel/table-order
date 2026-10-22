// Permissions a role can grant. Owner and admin accounts have all of them.
export const PERMS = ['kitchen', 'cancel', 'cashier', 'soldout'];

// "staff" accounts get their role's permissions. Older records used "kitchen"/"cashier";
// those have no permissions until the admin gives them a role. Anything else is an admin.
export const isAdminRole = (role) => !['staff', 'kitchen', 'cashier'].includes(role);

export const can = (staff, perm) => isAdminRole(staff.role) || (staff.perms || []).includes(perm);

// The screen a staff account should land on.
export const homeOf = (staff) =>
  isAdminRole(staff.role) ? '/admin' : can(staff, 'kitchen') ? '/kitchen' : can(staff, 'cashier') ? '/cashier' : null;

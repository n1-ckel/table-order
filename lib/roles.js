// Staff roles. kitchen and cashier accounts see only their own screen; everyone else
// (owner, admin, or an older record without a role) can use everything.
export const isLimited = (role) => role === 'kitchen' || role === 'cashier';
export const canUse = (role, screen) => !isLimited(role) || role === screen;
export const homeOf = (role) => (role === 'kitchen' ? '/kitchen' : role === 'cashier' ? '/cashier' : '/admin');

'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { toMillis } from './format';

// Every piece of interface text, in English and Burmese. Dish, category and restaurant names
// come from the menu itself (nameEn / nameMy). {name} placeholders are filled in by t().
const STR = {
  en: {
    // staff accounts and roles
    a_tabStaff: 'Staff',
    s_noAccess: "This account can't open this page",
    s_noAccessDesc: 'Your role gives you access to these screens:',
    s_noRole: "This account doesn't have a role yet. Ask the store's admin to give you one in Menu & settings → Staff.",
    so_button: 'Sold out list',
    so_title: 'Sold out dishes',
    so_desc: 'Mark a dish sold out when the kitchen runs out. Customers see it greyed out straight away.',
    st_accounts: 'Accounts',
    st_accountsDesc: 'Everyone who can log in to this restaurant, and exactly what they can do. Change a role from the dropdown.',
    st_add: 'Add an account',
    st_addDesc: 'Give this email and password to the staff member. They log in with it on their own device.',
    st_role: 'Role',
    st_adminOption: 'Admin (everything)',
    role_admin: 'Admin',
    role_owner: 'Owner',
    st_noRoleShort: 'No role',
    st_noEmail: 'Older account',
    st_you: 'you',
    st_addBtn: 'Create account',
    st_adding: 'Creating…',
    st_added: 'Account created for {email}.',
    st_remove: 'Remove',
    st_confirmRemove: 'Confirm remove',
    st_roles: 'Roles',
    st_rolesDesc: 'Tick what each role may do, then give people a role. Changes apply to everyone with that role straight away.',
    st_adminDesc: 'Same as the owner: every screen, sales, menu, QR codes, settings and staff accounts. Pick it from the Role dropdown.',
    st_newRole: '+ New role',
    st_newRoleName: 'New role',
    st_roleName: 'Role name',
    st_members: '{n} people',
    st_deleteRole: 'Delete role',
    st_confirmDeleteRoleN: 'Delete · {n} people lose access',
    perm_all: 'Everything',
    perm_none: 'No access',
    perm_kitchen: 'Kitchen screen',
    perm_kitchen_d: 'See orders, start preparing, mark served',
    perm_cancel: 'Cancel orders',
    perm_cancel_d: 'Cancel new orders from the kitchen screen',
    perm_cashier: 'Cashier screen',
    perm_cashier_d: 'See table bills, check out, print receipts',
    perm_soldout: 'Sold out',
    perm_soldout_d: 'Mark dishes sold out / back in stock (no price changes)',
    st_errEmail: 'That email address is not valid.',
    st_errPassword: 'The password needs at least 8 characters.',
    st_errExists: 'This email already has a login with a different password. Use its existing password, or a different email.',
    st_errSelf: "That's your own account.",
    st_errCreate: "Couldn't create the account ({code}).",
    st_errSignupOff: 'New logins are switched off in Firebase (Authentication → Sign-in method → Email/Password).',
    st_errFailed: "Couldn't save. Check your connection and try again.",
    st_errLoad: "Couldn't load staff accounts. The database rules may need updating.",
    // common
    table: 'Table',
    total: 'Total',
    loading: 'Loading…',
    logOut: 'Log out',
    back: 'Back',
    cancel: 'Cancel',
    ago_now: 'just now',
    ago_min: '{n} min ago',
    ago_h: '{h} h {m} min ago',
    st_new: 'New',
    st_preparing: 'Preparing',
    st_served: 'Served',

    // customer
    c_loadingMenu: 'Loading menu…',
    c_waitNet: 'Waiting for internet…',
    c_waitNetDesc: 'The menu will appear as soon as your phone is connected. You can also order with a staff member.',
    c_badQr: "This QR code doesn't work",
    c_badQrDesc: 'Please ask a staff member to take your order.',
    c_menuEmpty: "The menu isn't available right now. Please ask a staff member.",
    c_menuSections: 'Menu sections',
    c_outOfStock: 'Out of stock',
    c_items: '{n} items',
    c_item: '1 item',
    c_review: 'Review order',
    c_orderStatus: 'Order status',
    c_backToMenu: '← Back to menu',
    c_yourOrder: 'Your order',
    c_notSent: 'Not sent yet',
    c_each: '{price} each',
    c_note: 'Note for the kitchen',
    c_notePh: 'Less spicy, no coriander…',
    c_send: 'Send order',
    c_sendFail: "Your order didn't reach the kitchen. Please try again or tell a staff member.",
    c_sending: 'Sending… (waiting for internet)',
    c_stNew: 'Sent to kitchen',
    c_stPreparing: 'Being prepared',
    c_stServed: 'Served',
    c_stepSent: 'Sent',
    c_stepPreparing: 'Preparing',
    c_stepServed: 'Served',
    c_orderTotal: 'Order total',
    c_bill: 'Table bill',
    c_toPay: 'Total to pay',
    c_finished: "When you're finished",
    c_checkoutAsk: 'Ask a staff member to check out Table {n}.',
    c_payDefault: 'Please pay at the counter.',
    c_cancelled: 'One of your orders was cancelled by the restaurant. Please ask a staff member.',

    // staff: login and gate
    s_staffLogin: 'Staff login',
    s_email: 'Email',
    s_password: 'Password',
    s_showPw: 'Show password',
    s_hidePw: 'Hide password',
    s_logIn: 'Log in',
    s_loggingIn: 'Logging in…',
    s_accountsNote: 'Accounts are created by the owner in the Firebase console.',
    s_errCred: 'Email or password is wrong.',
    s_errEmail: 'That email address is not valid.',
    s_errTooMany: 'Too many attempts. Wait a few minutes and try again.',
    s_errNet: 'No internet connection. Check the Wi-Fi and try again.',
    s_errLogin: 'Could not log in. Try again.',
    s_noRestaurant: 'No restaurant linked to this account',
    s_noRestaurantDesc: 'Set up your restaurant first on the {link} page.',
    s_notLinked: "This login isn't part of any restaurant yet. Ask the restaurant's admin to add you in Menu & settings → Staff.",
    t_kitchen: 'Kitchen screen',
    t_cashier: 'Cashier',
    t_admin: 'Menu & settings',

    // kitchen
    k_inKitchen: 'In the kitchen',
    k_soundOn: 'Sound on',
    k_soundOff: 'Turn on sound',
    k_awake: 'Keep screen on',
    k_awakeFail: "This device won't keep the screen on automatically. Turn off auto-lock in its settings.",
    k_offline: 'No internet. Showing the last orders received; new orders will appear when the connection is back.',
    k_loadFail: "Can't load orders. Check that this account is linked to the restaurant.",
    k_loading: 'Loading orders…',
    k_noNew: 'No new orders.',
    k_noPrep: 'Nothing being prepared.',
    k_start: 'Start preparing',
    k_served: 'Mark served',
    k_updateFail: "Couldn't update that order. Try again.",
    k_priceDiff: 'Prices differ from menu · check total',
    x_priceFixed: 'Some order prices did not match the menu. This bill uses the menu prices.',

    // cashier
    x_openTables: 'Open tables',
    x_ready: 'Ready to check out',
    x_offline: 'No internet. Showing the last bills received; checkout needs a connection.',
    x_loading: 'Loading bills…',
    x_free: 'Free',
    x_orders: '{n} orders',
    x_order1: '1 order',
    x_inKitchen: '{n} in kitchen',
    x_allServed: 'all served',
    x_pick: 'Pick a table to see its bill and check it out.',
    x_noBills: 'No open bills. A table gets a bill as soon as it sends its first order.',
    x_billTitle: 'Table {n} bill',
    x_since: 'since {t}',
    x_orderLine: 'Order {t}',
    x_unserved: '{n} order(s) still in the kitchen. Checking out now includes them on the receipt.',
    x_checkout: 'Check out',
    x_confirm: 'Confirm · paid {amount}',
    x_checkingOut: 'Checking out…',
    x_changed: 'This bill changed while checking out (an order was added, cancelled or already paid). Check the bill and try again.',
    x_fail: "Couldn't check out this table. Check the connection and try again.",

    // receipt
    r_receipt: 'Receipt',
    r_date: 'Date',
    r_total: 'TOTAL',
    r_status: 'Status',
    r_paid: 'PAID',
    r_done: 'Done',
    r_print: 'Print receipt',

    // home
    h_tagline: 'QR table ordering',
    h_desc: 'Customers scan the code on their table to order. Staff use the links below.',

    // admin
    a_tabSales: 'Sales',
    a_tabMenu: 'Menu',
    a_tabQr: 'Table QR codes',
    a_tabSettings: 'Settings',
    a_setup: 'First-time setup',
    a_create: 'Create your restaurant',
    a_nameEn: 'Name (English)',
    a_nameMy: 'Name (Burmese)',
    a_rid: 'Restaurant ID (in the web address)',
    a_tables: 'Number of tables',
    a_ridHint: "Customer links will look like /r/{id}/t/1. The ID can't be changed later.",
    a_createErr: 'That restaurant ID is already taken, or the database rules are not published yet. Try a different ID.',
    a_enterName: 'Enter a restaurant name.',
    a_creating: 'Creating…',
    a_addItem: 'Add item',
    a_editItem: 'Edit item',
    a_desc: 'Description',
    a_photo: 'Photo',
    a_photoAdd: 'Add photo',
    a_photoChange: 'Change photo',
    a_photoRemove: 'Remove',
    a_photoHint: 'Shown as a square next to the dish. Any photo works; it is cropped to a square and made small automatically.',
    a_photoFail: "Couldn't read that photo. Try a JPG or PNG.",
    a_price: 'Price (Ks)',
    a_category: 'Category',
    a_categoryMy: 'Category (Burmese)',
    a_cost: 'Cost to make (Ks) · optional, staff only',
    a_costPh: 'What this dish costs you to make',
    a_needName: 'Add an English name and a price.',
    a_saveFail: "Couldn't save. Check your connection and try again.",
    a_saveChanges: 'Save changes',
    a_addToMenu: 'Add to menu',
    a_menuCount: 'Menu ({n})',
    a_menuEmpty: 'Your menu is empty. Add items with the form, or start from a sample Myanmar teahouse menu and edit it.',
    a_addSample: 'Add sample menu',
    a_sampleFail: "Couldn't add the sample menu. Try again.",
    a_soldOut: 'Sold out',
    a_backInStock: 'Back in stock',
    a_edit: 'Edit',
    a_delete: 'Delete',
    a_confirmDelete: 'Confirm delete',
    a_cost_line: 'cost {cost} · {pct}% margin',
    a_noCost: 'no cost set',
    a_qrDesc: 'Print these, cut them out and tape one to each table. Each code opens the menu for that table.',
    a_printQr: 'Print QR codes',
    a_openLink: 'Open link',
    a_settingsTitle: 'Restaurant settings',
    a_ownerOnly: 'Only the owner account can change these.',
    a_payNote: 'Payment instructions (shown on the bill)',
    a_ridLabel: 'Restaurant ID',
    a_saved: 'Saved.',
    a_settingsFail: "Couldn't save. Only the owner account can change settings.",
    a_saveSettings: 'Save settings',

    // sales dashboard
    d_today: 'Today',
    d_7d: 'Last 7 days',
    d_30d: 'Last 30 days',
    d_day: 'Day',
    d_month: 'Month',
    d_download: 'Download for Excel:',
    d_dlReceipts: 'Receipts',
    d_dlDishes: 'Sold dishes',
    d_dlCancelled: 'Cancelled orders',
    d_loadFail: "Couldn't load sales. Check your connection and that this account is staff.",
    d_loading: 'Loading sales…',
    d_sales: 'Sales',
    d_bills: 'Bills paid',
    d_avg: 'avg {amount}',
    d_cancelled: 'Cancelled',
    d_worth: 'worth {amount}',
    d_byHour: 'Sales by hour',
    d_byDay: 'Sales by day',
    d_highest: 'Highest: {amount}',
    d_noCheckouts: 'No checkouts in this period.',
    d_best: 'Best sellers',
    d_allCats: 'All categories',
    d_other: 'Other',
    d_dish: 'Dish',
    d_sold: 'Sold',
    d_noneSold: 'Nothing sold in this period.',
    d_noneInCat: 'No dishes in this category.',
    d_receipts: 'Receipts ({n})',
    d_search: 'Receipt no. or table',
    d_noMatch: 'No receipts match.',
    d_noReceipts: 'No receipts in this period.',
    d_loadingMore: 'Loading more…',
    d_cancelledTitle: 'Cancelled orders ({n})',
    d_colCancelled: 'Cancelled',
    d_colDishes: 'Dishes',
    d_colValue: 'Value',
    d_noCancelled: 'No cancelled orders in this period.',
  },

  my: {
    a_tabStaff: 'Staff',
    s_noAccess: 'ဤအကောင့်ဖြင့် ဤစာမျက်နှာကို ဖွင့်၍ မရပါ',
    s_noAccessDesc: 'သင့်တာဝန်ဖြင့် အောက်ပါ မျက်နှာပြင်များကို သုံးနိုင်သည်:',
    s_noRole: 'ဤအကောင့်တွင် တာဝန် မသတ်မှတ်ရသေးပါ။ Menu & settings → Staff တွင် တာဝန် သတ်မှတ်ပေးရန် ဆိုင်၏ admin ကို ပြောပါ။',
    so_button: 'ကုန်သွားသော ဟင်းလျာများ',
    so_title: 'ကုန်သွားသော ဟင်းလျာများ',
    so_desc: 'မီးဖိုချောင်တွင် ကုန်သွားပါက ကုန်သွားပြီဟု မှတ်ပါ။ ဖောက်သည်များ ချက်ချင်း မှိန်နေသည်ကို မြင်ရပါမည်။',
    st_accounts: 'အကောင့်များ',
    st_accountsDesc: 'ဤဆိုင်သို့ ဝင်ရောက်နိုင်သူ အားလုံးနှင့် ၎င်းတို့ လုပ်နိုင်သည့်အရာများ။ တာဝန်ကို dropdown မှ ပြောင်းပါ။',
    st_add: 'အကောင့် ထည့်ရန်',
    st_addDesc: 'ဤအီးမေးလ်နှင့် စကားဝှက်ကို ဝန်ထမ်းထံ ပေးပါ။ ၎င်းတို့၏ ကိုယ်ပိုင်စက်တွင် ဝင်ရောက်နိုင်ပါသည်။',
    st_role: 'တာဝန်',
    st_adminOption: 'Admin (အားလုံး)',
    role_admin: 'Admin',
    role_owner: 'ဆိုင်ပိုင်ရှင်',
    st_noRoleShort: 'တာဝန် မရှိ',
    st_noEmail: 'အကောင့်ဟောင်း',
    st_you: 'သင်',
    st_addBtn: 'အကောင့် ဖန်တီးရန်',
    st_adding: 'ဖန်တီးနေသည်…',
    st_added: '{email} အတွက် အကောင့် ဖန်တီးပြီးပါပြီ။',
    st_remove: 'ဖယ်ရှားရန်',
    st_confirmRemove: 'ဖယ်ရှားရန် အတည်ပြု',
    st_roles: 'တာဝန်များ',
    st_rolesDesc: 'တာဝန်တစ်ခုစီ လုပ်နိုင်သည့်အရာများကို အမှန်ခြစ်ပြီး လူများကို တာဝန် ပေးပါ။ ပြောင်းလဲမှုများသည် ထိုတာဝန်ရှိသူ အားလုံးအတွက် ချက်ချင်း သက်ရောက်သည်။',
    st_adminDesc: 'ဆိုင်ပိုင်ရှင်နှင့် တူညီသည်: မျက်နှာပြင် အားလုံး၊ အရောင်း၊ မီနူး၊ QR ကုဒ်၊ ဆက်တင်နှင့် ဝန်ထမ်း အကောင့်များ။',
    st_newRole: '+ တာဝန်အသစ်',
    st_newRoleName: 'တာဝန်အသစ်',
    st_roleName: 'တာဝန် အမည်',
    st_members: '{n} ဦး',
    st_deleteRole: 'တာဝန် ဖျက်ရန်',
    st_confirmDeleteRoleN: 'ဖျက်ရန် · {n} ဦး ဝင်ခွင့် ဆုံးရှုံးမည်',
    perm_all: 'အားလုံး',
    perm_none: 'ဝင်ခွင့် မရှိ',
    perm_kitchen: 'မီးဖိုချောင် မျက်နှာပြင်',
    perm_kitchen_d: 'မှာယူမှုများ ကြည့်ရန်၊ ပြင်ဆင်ရန်၊ ချပေးပြီးဟု မှတ်ရန်',
    perm_cancel: 'မှာယူမှု ပယ်ဖျက်ရန်',
    perm_cancel_d: 'မီးဖိုချောင် မျက်နှာပြင်မှ မှာယူမှုအသစ်များကို ပယ်ဖျက်ရန်',
    perm_cashier: 'ငွေကိုင် မျက်နှာပြင်',
    perm_cashier_d: 'စားပွဲ ငွေတောင်းခံလွှာ ကြည့်ရန်၊ ငွေရှင်းရန်၊ ပြေစာ ပုံနှိပ်ရန်',
    perm_soldout: 'ကုန်သွားပြီ',
    perm_soldout_d: 'ဟင်းလျာများကို ကုန်သွားပြီ / ပြန်ရပြီဟု မှတ်ရန် (ဈေးနှုန်း မပြောင်းနိုင်)',
    st_errEmail: 'အီးမေးလ် လိပ်စာ မမှန်ကန်ပါ။',
    st_errPassword: 'စကားဝှက်သည် အနည်းဆုံး စာလုံး ၈ လုံး ရှိရမည်။',
    st_errExists: 'ဤအီးမေးလ်တွင် အခြားစကားဝှက်ဖြင့် အကောင့် ရှိပြီးသား ဖြစ်သည်။ ယခင် စကားဝှက်ကို သုံးပါ သို့မဟုတ် အခြား အီးမေးလ် သုံးပါ။',
    st_errSelf: 'ဤသည်မှာ သင့်ကိုယ်ပိုင် အကောင့် ဖြစ်သည်။',
    st_errCreate: 'အကောင့် ဖန်တီး၍ မရပါ ({code})။',
    st_errSignupOff: 'Firebase တွင် အကောင့်အသစ် ဖန်တီးခြင်းကို ပိတ်ထားသည် (Authentication → Sign-in method → Email/Password)။',
    st_errFailed: 'သိမ်း၍ မရပါ။ အင်တာနက်ကို စစ်ပြီး ထပ်ကြိုးစားပါ။',
    st_errLoad: 'ဝန်ထမ်း အကောင့်များ ဖွင့်၍ မရပါ။ database rules ကို ပြင်ရန် လိုအပ်နိုင်သည်။',
    table: 'စားပွဲ',
    total: 'စုစုပေါင်း',
    loading: 'ဖွင့်နေသည်…',
    logOut: 'Log out',
    back: 'နောက်သို့',
    cancel: 'ပယ်ဖျက်ရန်',
    ago_now: 'ယခုလေးတင်',
    ago_min: '{n} မိနစ်က',
    ago_h: '{h} နာရီ {m} မိနစ်က',
    st_new: 'အသစ်',
    st_preparing: 'ပြင်ဆင်နေသည်',
    st_served: 'ချပေးပြီး',

    c_loadingMenu: 'မီနူး ဖွင့်နေသည်…',
    c_waitNet: 'အင်တာနက်ကို စောင့်နေသည်…',
    c_waitNetDesc: 'ဖုန်းတွင် အင်တာနက် ရသည်နှင့် မီနူး ပေါ်လာပါမည်။ ဝန်ထမ်းထံတွင်လည်း မှာယူနိုင်ပါသည်။',
    c_badQr: 'ဤ QR ကုဒ် အသုံးမပြုနိုင်ပါ',
    c_badQrDesc: 'ဝန်ထမ်းထံတွင် မှာယူပေးပါ။',
    c_menuEmpty: 'ယခု မီနူး မရနိုင်သေးပါ။ ဝန်ထမ်းကို မေးမြန်းပါ။',
    c_menuSections: 'မီနူး အမျိုးအစားများ',
    c_outOfStock: 'ကုန်သွားပါပြီ',
    c_items: '{n} ခု',
    c_item: '၁ ခု',
    c_review: 'မှာယူမှု စစ်ဆေးရန်',
    c_orderStatus: 'မှာယူမှု အခြေအနေ',
    c_backToMenu: '← မီနူးသို့ ပြန်သွားရန်',
    c_yourOrder: 'သင့်မှာယူမှု',
    c_notSent: 'မပို့ရသေးပါ',
    c_each: 'တစ်ခုလျှင် {price}',
    c_note: 'မီးဖိုချောင်အတွက် မှတ်ချက်',
    c_notePh: 'အစပ်လျှော့ပါ၊ နံနံပင် မထည့်ပါနှင့်…',
    c_send: 'မှာယူမည်',
    c_sendFail: 'သင့်မှာယူမှု မီးဖိုချောင်သို့ မရောက်ပါ။ ထပ်မံ ကြိုးစားပါ သို့မဟုတ် ဝန်ထမ်းကို ပြောပါ။',
    c_sending: 'ပို့နေသည်… (အင်တာနက် စောင့်နေသည်)',
    c_stNew: 'မီးဖိုချောင်သို့ ပို့ပြီး',
    c_stPreparing: 'ပြင်ဆင်နေသည်',
    c_stServed: 'ချပေးပြီး',
    c_stepSent: 'ပို့ပြီး',
    c_stepPreparing: 'ပြင်ဆင်နေ',
    c_stepServed: 'ချပေးပြီး',
    c_orderTotal: 'မှာယူမှု စုစုပေါင်း',
    c_bill: 'စားပွဲ ငွေတောင်းခံလွှာ',
    c_toPay: 'ပေးချေရမည့် စုစုပေါင်း',
    c_finished: 'စားသောက်ပြီးပါက',
    c_checkoutAsk: 'စားပွဲ {n} အတွက် ငွေရှင်းရန် ဝန်ထမ်းကို ပြောပါ။',
    c_payDefault: 'ကောင်တာတွင် ငွေပေးချေပါ။',
    c_cancelled: 'သင်၏ မှာယူမှုတစ်ခုကို ဆိုင်မှ ပယ်ဖျက်လိုက်ပါသည်။ ဝန်ထမ်းကို မေးမြန်းပါ။',

    s_staffLogin: 'ဝန်ထမ်း ဝင်ရောက်ရန်',
    s_email: 'အီးမေးလ်',
    s_password: 'စကားဝှက်',
    s_showPw: 'စကားဝှက် ပြရန်',
    s_hidePw: 'စကားဝှက် ဖျောက်ရန်',
    s_logIn: 'ဝင်ရန်',
    s_loggingIn: 'ဝင်နေသည်…',
    s_accountsNote: 'အကောင့်များကို ဆိုင်ပိုင်ရှင်က Firebase console တွင် ဖန်တီးပါသည်။',
    s_errCred: 'အီးမေးလ် သို့မဟုတ် စကားဝှက် မှားနေသည်။',
    s_errEmail: 'အီးမေးလ် လိပ်စာ မမှန်ကန်ပါ။',
    s_errTooMany: 'ကြိုးစားမှု များလွန်းသည်။ မိနစ်အနည်းငယ် စောင့်ပြီး ထပ်ကြိုးစားပါ။',
    s_errNet: 'အင်တာနက် မရှိပါ။ Wi-Fi ကို စစ်ပြီး ထပ်ကြိုးစားပါ။',
    s_errLogin: 'ဝင်၍ မရပါ။ ထပ်ကြိုးစားပါ။',
    s_noRestaurant: 'ဤအကောင့်နှင့် ချိတ်ထားသော ဆိုင် မရှိပါ',
    s_noRestaurantDesc: '{link} စာမျက်နှာတွင် ဆိုင်ကို အရင် ဖန်တီးပါ။',
    s_notLinked: 'ဤအကောင့်သည် မည်သည့်ဆိုင်နှင့်မျှ မချိတ်ရသေးပါ။ Menu & settings → Staff တွင် ထည့်ပေးရန် ဆိုင်၏ admin ကို ပြောပါ။',
    t_kitchen: 'Kitchen screen',
    t_cashier: 'Cashier',
    t_admin: 'Menu & settings',

    k_inKitchen: 'In the kitchen',
    k_soundOn: 'Sound on',
    k_soundOff: 'Turn on sound',
    k_awake: 'Keep screen on',
    k_awakeFail: 'ဤစက်သည် မျက်နှာပြင်ကို အလိုအလျောက် ဖွင့်မထားနိုင်ပါ။ ဆက်တင်တွင် auto-lock ကို ပိတ်ပါ။',
    k_offline: 'အင်တာနက် မရှိပါ။ နောက်ဆုံး ရရှိထားသော မှာယူမှုများကို ပြနေသည်။ အင်တာနက် ပြန်ရလျှင် မှာယူမှုအသစ်များ ပေါ်လာပါမည်။',
    k_loadFail: 'မှာယူမှုများ ဖွင့်၍ မရပါ။ ဤအကောင့်သည် ဆိုင်နှင့် ချိတ်ထားခြင်း ရှိမရှိ စစ်ပါ။',
    k_loading: 'မှာယူမှုများ ဖွင့်နေသည်…',
    k_noNew: 'မှာယူမှုအသစ် မရှိပါ။',
    k_noPrep: 'ပြင်ဆင်နေသည့် မှာယူမှု မရှိပါ။',
    k_start: 'စတင် ပြင်ဆင်ရန်',
    k_served: 'ချပေးပြီး',
    k_updateFail: 'မှာယူမှုကို ပြောင်း၍ မရပါ။ ထပ်ကြိုးစားပါ။',
    k_priceDiff: 'ဈေးနှုန်း မီနူးနှင့် မကိုက်ပါ · စုစုပေါင်းကို စစ်ပါ',
    x_priceFixed: 'မှာယူမှုအချို့၏ ဈေးနှုန်း မီနူးနှင့် မကိုက်ပါ။ ဤငွေတောင်းခံလွှာတွင် မီနူးဈေးနှုန်းကို သုံးထားသည်။',

    x_openTables: 'Open tables',
    x_ready: 'Ready to check out',
    x_offline: 'အင်တာနက် မရှိပါ။ နောက်ဆုံး ရရှိထားသော ငွေတောင်းခံလွှာများကို ပြနေသည်။ ငွေရှင်းရန် အင်တာနက် လိုအပ်သည်။',
    x_loading: 'ငွေတောင်းခံလွှာများ ဖွင့်နေသည်…',
    x_free: 'အားသည်',
    x_orders: 'မှာယူမှု {n} ခု',
    x_order1: 'မှာယူမှု ၁ ခု',
    x_inKitchen: 'မီးဖိုချောင်တွင် {n} ခု',
    x_allServed: 'အားလုံး ချပေးပြီး',
    x_pick: 'ငွေတောင်းခံလွှာ ကြည့်ရန်နှင့် ငွေရှင်းရန် စားပွဲကို ရွေးပါ။',
    x_noBills: 'ငွေတောင်းခံလွှာ မရှိသေးပါ။ စားပွဲတစ်ခုက ပထမဆုံး မှာယူသည်နှင့် ငွေတောင်းခံလွှာ ရှိလာပါမည်။',
    x_billTitle: 'စားပွဲ {n} ငွေတောင်းခံလွှာ',
    x_since: '{t} မှစ၍',
    x_orderLine: 'မှာယူမှု {t}',
    x_unserved: 'မှာယူမှု {n} ခု မီးဖိုချောင်တွင် ရှိနေဆဲ ဖြစ်သည်။ ယခု ငွေရှင်းပါက ပြေစာတွင် ပါဝင်ပါမည်။',
    x_checkout: 'ငွေရှင်းရန်',
    x_confirm: 'အတည်ပြုရန် · {amount} ပေးချေပြီး',
    x_checkingOut: 'ငွေရှင်းနေသည်…',
    x_changed: 'ငွေရှင်းနေစဉ် ငွေတောင်းခံလွှာ ပြောင်းလဲသွားသည် (မှာယူမှု ထပ်တိုး၊ ပယ်ဖျက် သို့မဟုတ် ငွေရှင်းပြီး)။ ငွေတောင်းခံလွှာကို စစ်ပြီး ထပ်ကြိုးစားပါ။',
    x_fail: 'ဤစားပွဲကို ငွေရှင်း၍ မရပါ။ အင်တာနက်ကို စစ်ပြီး ထပ်ကြိုးစားပါ။',

    r_receipt: 'ပြေစာ',
    r_date: 'ရက်စွဲ',
    r_total: 'စုစုပေါင်း',
    r_status: 'အခြေအနေ',
    r_paid: 'ပေးချေပြီး',
    r_done: 'ပြီးပါပြီ',
    r_print: 'ပြေစာ ပုံနှိပ်ရန်',

    h_tagline: 'QR ဖြင့် စားပွဲမှ မှာယူခြင်း',
    h_desc: 'ဖောက်သည်များသည် စားပွဲပေါ်ရှိ ကုဒ်ကို စကင်ဖတ်၍ မှာယူပါသည်။ ဝန်ထမ်းများသည် အောက်ပါ လင့်ခ်များကို သုံးပါ။',

    a_tabSales: 'Sales',
    a_tabMenu: 'Menu',
    a_tabQr: 'Table QR codes',
    a_tabSettings: 'Settings',
    a_setup: 'ပထမဆုံး စတင်ပြင်ဆင်ခြင်း',
    a_create: 'သင့်ဆိုင်ကို ဖန်တီးပါ',
    a_nameEn: 'အမည် (အင်္ဂလိပ်)',
    a_nameMy: 'အမည် (မြန်မာ)',
    a_rid: 'ဆိုင် ID (ဝဘ်လိပ်စာတွင် ပါမည်)',
    a_tables: 'စားပွဲ အရေအတွက်',
    a_ridHint: 'ဖောက်သည် လင့်ခ်များသည် /r/{id}/t/1 ပုံစံ ဖြစ်ပါမည်။ ID ကို နောက်မှ ပြောင်း၍ မရပါ။',
    a_createErr: 'ဤ ဆိုင် ID ကို သုံးပြီးသား ဖြစ်နေသည် သို့မဟုတ် database rules မထုတ်ပြန်ရသေးပါ။ အခြား ID ကို စမ်းပါ။',
    a_enterName: 'ဆိုင်အမည် ထည့်ပါ။',
    a_creating: 'ဖန်တီးနေသည်…',
    a_addItem: 'ဟင်းလျာ ထည့်ရန်',
    a_editItem: 'ဟင်းလျာ ပြင်ရန်',
    a_desc: 'ဖော်ပြချက်',
    a_photo: 'ဓာတ်ပုံ',
    a_photoAdd: 'ဓာတ်ပုံ ထည့်ရန်',
    a_photoChange: 'ဓာတ်ပုံ ပြောင်းရန်',
    a_photoRemove: 'ဖယ်ရှားရန်',
    a_photoHint: 'ဟင်းလျာဘေးတွင် စတုရန်းပုံဖြင့် ပြမည်။ မည်သည့်ဓာတ်ပုံမဆို သုံးနိုင်ပြီး အလိုအလျောက် စတုရန်းဖြတ်၍ သေးငယ်အောင် ပြုလုပ်ပေးမည်။',
    a_photoFail: 'ဓာတ်ပုံကို ဖတ်၍ မရပါ။ JPG သို့မဟုတ် PNG ကို စမ်းပါ။',
    a_price: 'ဈေးနှုန်း (ကျပ်)',
    a_category: 'အမျိုးအစား',
    a_categoryMy: 'အမျိုးအစား (မြန်မာ)',
    a_cost: 'ကုန်ကျစရိတ် (ကျပ်) · မထည့်လည်းရ၊ ဝန်ထမ်းသာ မြင်ရ',
    a_costPh: 'ဤဟင်းလျာ ပြုလုပ်ရန် ကုန်ကျငွေ',
    a_needName: 'အင်္ဂလိပ် အမည်နှင့် ဈေးနှုန်း ထည့်ပါ။',
    a_saveFail: 'သိမ်း၍ မရပါ။ အင်တာနက်ကို စစ်ပြီး ထပ်ကြိုးစားပါ။',
    a_saveChanges: 'ပြင်ဆင်ချက် သိမ်းရန်',
    a_addToMenu: 'မီနူးသို့ ထည့်ရန်',
    a_menuCount: 'မီနူး ({n})',
    a_menuEmpty: 'မီနူး ဗလာ ဖြစ်နေသည်။ ဖောင်ဖြင့် ဟင်းလျာ ထည့်ပါ သို့မဟုတ် နမူနာ လက်ဖက်ရည်ဆိုင် မီနူးမှ စတင်ပြီး ပြင်ပါ။',
    a_addSample: 'နမူနာ မီနူး ထည့်ရန်',
    a_sampleFail: 'နမူနာ မီနူး ထည့်၍ မရပါ။ ထပ်ကြိုးစားပါ။',
    a_soldOut: 'ကုန်သွားပြီ',
    a_backInStock: 'ပြန်ရပြီ',
    a_edit: 'ပြင်ရန်',
    a_delete: 'ဖျက်ရန်',
    a_confirmDelete: 'ဖျက်ရန် အတည်ပြု',
    a_cost_line: 'ကုန်ကျ {cost} · အမြတ် {pct}%',
    a_noCost: 'ကုန်ကျစရိတ် မထည့်ရသေး',
    a_qrDesc: 'ဤကုဒ်များကို ပုံနှိပ်၊ ဖြတ်ပြီး စားပွဲတစ်ခုစီတွင် ကပ်ပါ။ ကုဒ်တစ်ခုစီသည် ထိုစားပွဲ၏ မီနူးကို ဖွင့်ပေးပါသည်။',
    a_printQr: 'QR ကုဒ်များ ပုံနှိပ်ရန်',
    a_openLink: 'လင့်ခ် ဖွင့်ရန်',
    a_settingsTitle: 'ဆိုင် ဆက်တင်များ',
    a_ownerOnly: 'ဤအရာများကို ဆိုင်ပိုင်ရှင် အကောင့်သာ ပြောင်းနိုင်သည်။',
    a_payNote: 'ငွေပေးချေရန် ညွှန်ကြားချက် (ငွေတောင်းခံလွှာတွင် ပြမည်)',
    a_ridLabel: 'ဆိုင် ID',
    a_saved: 'သိမ်းပြီးပါပြီ။',
    a_settingsFail: 'သိမ်း၍ မရပါ။ ဆက်တင်များကို ဆိုင်ပိုင်ရှင် အကောင့်သာ ပြောင်းနိုင်သည်။',
    a_saveSettings: 'ဆက်တင် သိမ်းရန်',

    d_today: 'ယနေ့',
    d_7d: 'နောက်ဆုံး ၇ ရက်',
    d_30d: 'နောက်ဆုံး ၃၀ ရက်',
    d_day: 'ရက်',
    d_month: 'လ',
    d_download: 'Excel အတွက် ဒေါင်းလုဒ်:',
    d_dlReceipts: 'ပြေစာများ',
    d_dlDishes: 'ရောင်းရသော ဟင်းလျာများ',
    d_dlCancelled: 'ပယ်ဖျက်ထားသော မှာယူမှုများ',
    d_loadFail: 'အရောင်း ဖွင့်၍ မရပါ။ အင်တာနက်နှင့် ဤအကောင့်သည် ဝန်ထမ်း ဟုတ်မဟုတ် စစ်ပါ။',
    d_loading: 'အရောင်း ဖွင့်နေသည်…',
    d_sales: 'အရောင်း',
    d_bills: 'ငွေရှင်းပြီး ငွေတောင်းခံလွှာ',
    d_avg: 'ပျမ်းမျှ {amount}',
    d_cancelled: 'ပယ်ဖျက်',
    d_worth: 'တန်ဖိုး {amount}',
    d_byHour: 'နာရီအလိုက် အရောင်း',
    d_byDay: 'ရက်အလိုက် အရောင်း',
    d_highest: 'အများဆုံး: {amount}',
    d_noCheckouts: 'ဤကာလတွင် ငွေရှင်းမှု မရှိပါ။',
    d_best: 'အရောင်းရဆုံး',
    d_allCats: 'အမျိုးအစား အားလုံး',
    d_other: 'အခြား',
    d_dish: 'ဟင်းလျာ',
    d_sold: 'ရောင်းရ',
    d_noneSold: 'ဤကာလတွင် ရောင်းရမှု မရှိပါ။',
    d_noneInCat: 'ဤအမျိုးအစားတွင် ဟင်းလျာ မရှိပါ။',
    d_receipts: 'ပြေစာများ ({n})',
    d_search: 'ပြေစာ နံပါတ် သို့မဟုတ် စားပွဲ',
    d_noMatch: 'ကိုက်ညီသော ပြေစာ မရှိပါ။',
    d_noReceipts: 'ဤကာလတွင် ပြေစာ မရှိပါ။',
    d_loadingMore: 'ထပ်ဖွင့်နေသည်…',
    d_cancelledTitle: 'ပယ်ဖျက်ထားသော မှာယူမှုများ ({n})',
    d_colCancelled: 'ပယ်ဖျက်ချိန်',
    d_colDishes: 'ဟင်းလျာများ',
    d_colValue: 'တန်ဖိုး',
    d_noCancelled: 'ဤကာလတွင် ပယ်ဖျက်ထားသော မှာယူမှု မရှိပါ။',
  },
};

const LangCtx = createContext(null);

function fill(s, vars) {
  if (!vars) return s;
  return Object.entries(vars).reduce((acc, [k, v]) => acc.split(`{${k}}`).join(String(v)), s);
}

export function LangProvider({ children }) {
  const [lang, setLangState] = useState('en');

  // Remembered choice first; otherwise Burmese if the device is set to Burmese.
  useEffect(() => {
    let saved = null;
    try {
      saved = localStorage.getItem('lang');
    } catch {}
    const initial = saved === 'en' || saved === 'my' ? saved : (navigator.language || '').toLowerCase().startsWith('my') ? 'my' : 'en';
    setLangState(initial);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === 'my' ? 'my' : 'en';
  }, [lang]);

  const setLang = useCallback((l) => {
    setLangState(l);
    try {
      localStorage.setItem('lang', l);
    } catch {}
  }, []);

  const t = useCallback((key, vars) => fill(STR[lang][key] ?? STR.en[key] ?? key, vars), [lang]);

  return <LangCtx.Provider value={{ lang, setLang, t }}>{children}</LangCtx.Provider>;
}

export function useT() {
  return useContext(LangCtx) || { lang: 'en', setLang: () => {}, t: (k, v) => fill(STR.en[k] ?? k, v) };
}

// Locale for dates and times; Latin digits so numbers read the same in both languages.
export const locale = (lang) => (lang === 'my' ? 'my-MM-u-nu-latn' : 'en-GB');

// Restaurant, dish and category names in the chosen language, falling back to English.
export const pick = (lang, en, my) => (lang === 'my' && my ? my : en);

export function ago(ts, t) {
  const ms = toMillis(ts);
  const m = ms ? Math.floor((Date.now() - ms) / 60000) : 0;
  if (m < 1) return t('ago_now');
  if (m < 60) return t('ago_min', { n: m });
  return t('ago_h', { h: Math.floor(m / 60), m: m % 60 });
}

export function LangSwitch() {
  const { lang, setLang } = useT();
  const [theme, setTheme] = useState('light');
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  }, []);
  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('theme', next);
    } catch {}
  }
  return (
    <div className="prefs no-print">
      <div className="lang-switch" role="group" aria-label="Language / ဘာသာစကား">
        <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>
          EN
        </button>
        <button type="button" aria-pressed={lang === 'my'} onClick={() => setLang('my')} className="my">
          မြန်မာ
        </button>
      </div>
      <button type="button" className="theme-btn" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Light mode' : 'Dark mode'} title={theme === 'dark' ? 'Light mode' : 'Dark mode'}>
        {theme === 'dark' ? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>
        )}
      </button>
    </div>
  );
}

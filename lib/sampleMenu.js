// A starter menu the owner can load from the admin page, then edit.
const NOODLES = { category: 'Noodles & salads', categoryMy: 'ခေါက်ဆွဲ နှင့် အသုပ်' };
const RICE = { category: 'Rice dishes', categoryMy: 'ထမင်းဟင်း' };
const SNACKS = { category: 'Snacks', categoryMy: 'မုန့်' };
const DRINKS = { category: 'Drinks', categoryMy: 'အဖျော်ယမကာ' };

export const SAMPLE_MENU = [
  { ...NOODLES, nameMy: 'မုန့်ဟင်းခါး', nameEn: 'Mohinga', description: 'Fish broth with rice noodles and crispy fritters', price: 3500 },
  { ...NOODLES, nameMy: 'ရှမ်းခေါက်ဆွဲ', nameEn: 'Shan noodles', description: 'Rice noodles, chicken and tomato sauce', price: 4000 },
  { ...NOODLES, nameMy: 'အုန်းနို့ခေါက်ဆွဲ', nameEn: 'Ohn no khauk swè', description: 'Coconut chicken noodle soup', price: 4500 },
  { ...NOODLES, nameMy: 'လက်ဖက်သုပ်', nameEn: 'Tea leaf salad', description: 'Fermented tea leaves, beans, nuts, tomato', price: 4500 },
  { ...NOODLES, nameMy: 'နန်းကြီးသုပ်', nameEn: 'Nan gyi thoke', description: 'Thick rice noodles in chicken curry dressing', price: 4000 },
  { ...RICE, nameMy: 'ဒံပေါက်', nameEn: 'Dan bauk', description: 'Chicken biryani with mint salad', price: 8500 },
  { ...RICE, nameMy: 'ကြက်သားဟင်း နှင့် ထမင်း', nameEn: 'Chicken curry & rice', description: 'Comes with soup and vegetables', price: 7000 },
  { ...RICE, nameMy: 'ထမင်းကြော်', nameEn: 'Fried rice', description: 'With pe byar (peas) and fried egg', price: 5000 },
  { ...SNACKS, nameMy: 'ဆမူဆာသုပ်', nameEn: 'Samosa salad', description: 'Samosas in chickpea soup', price: 3000 },
  { ...SNACKS, nameMy: 'ပလာတာ', nameEn: 'Palata', description: 'Flaky flatbread with sugar or curry', price: 2000 },
  { ...DRINKS, nameMy: 'လက်ဖက်ရည်', nameEn: 'Milk tea', description: 'Strong, sweet, condensed milk', price: 1500 },
  { ...DRINKS, nameMy: 'သံပုရာရည်', nameEn: 'Fresh lime juice', description: '', price: 2000 },
  { ...DRINKS, nameMy: 'ရွှေရင်အေး', nameEn: 'Shwe yin aye', description: 'Coconut milk, sago and jelly dessert drink', price: 3000 },
];

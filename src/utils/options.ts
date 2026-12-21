export interface Option {
  text: string
  value: string
}

export const TYPES: Option[] = [
  { text: 'Weekly Meal 1st', value: 'week1' },
  { text: 'Weekly Meal 2nd', value: 'week2' },
  { text: 'Weekly Meal 3rd', value: 'week3' },
  { text: 'Weekly Meal 4th', value: 'week4' },
  { text: 'Weekly Meal 5th', value: 'week5' },
  { text: 'Ingredients', value: 'ingredients' },
  { text: 'Snack&Drink', value: 'snack_drink' },
  { text: 'Frozen food', value: 'frozen' },
  { text: 'Fruits', value: 'fruits' },
  { text: 'Household Items', value: 'household' },
  { text: 'Personal items', value: 'personal' }
]

export const STORES: Option[] = [
  { text: 'Tops', value: 'tops' },
  { text: 'BigC', value: 'bigc' },
  { text: 'Lotus', value: 'lotus' },
  { text: 'Go Wholesale', value: 'gowholesale' },
  { text: 'Nitori', value: 'nitori' },
  { text: 'Homepro', value: 'homepro' },
  { text: 'Tops online', value: 'topsonline' },
  { text: 'BigC online', value: 'bigconline' },
  { text: 'Lotus online', value: 'lotusonline' },
  { text: 'Market', value: 'market' },
  { text: '7-11', value: 'seven' },
  { text: 'Watson', value: 'watson' },
  { text: 'Makro', value: 'makro' },
  { text: 'Maxvalue', value: 'maxvalue' },
  { text: 'Donki', value: 'donki' },
  { text: 'FoodPanda', value: 'foodpanda' },
  { text: 'Grab', value: 'grab' },
  { text: 'B2S', value: 'b2s' },
  { text: 'Foodland', value: 'foodland' },
  { text: 'IKEA', value: 'ikea' },
  { text: 'Other', value: 'other' }
]

export function findOptionText(key: string, options: Option[]): string {
  return options.find((o) => o.value === key)?.text || ''
}

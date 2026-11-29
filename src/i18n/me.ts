// Montenegrin (Latin script, ijekavica). Same shape as en.ts: the type
// `Strings` makes the compiler report any missing or extra key.
// (Work in progress: only the number and date formats are Montenegrin so far.)

import { en, type Strings } from './en';

export const me: Strings = {
  ...en,
  dates: {
    ...en.dates,
    dayMonth: (day, month) => `${day}. ${month}`,
    dayMonthYear: (day, month, year) => `${day}. ${month} ${year}`,
    weekdayDate: (weekday, date) => `${weekday} ${date}`,
    homeDate: (weekday, day, month) => `${weekday}, ${day}. ${month}`,
    period: (from, to, month) => `${from}-${to}. ${month}`,
  },
  numbers: {
    thousandsSeparator: '.',
    decimalSeparator: ',',
    euro: (amount) => `${amount} €`,
  },
};

// All UI text lives here (English) and in me.ts (Montenegrin), never in
// components. me.ts must have exactly the same shape: its type is `Strings`,
// so the compiler reports any missing or extra key. Components do not import
// this file; they import `t` from src/i18n/index.ts, which picks the language.

export const en = {
  tabs: {
    home: 'Home',
    cows: 'Cows',
    milk: 'Milk',
    settings: 'Settings',
  },
  dates: {
    months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    monthsLong: [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ],
    // Index 0 = Sunday (same as JavaScript's getDay()).
    weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    today: 'Today',
    // How dates are put together. Other languages change the order and the
    // punctuation (Montenegrin writes "9. nov"), so the patterns live here too.
    dayMonth: (day: number, month: string) => `${day} ${month}`, // "9 Nov"
    dayMonthYear: (day: number, month: string, year: number) => `${day} ${month} ${year}`,
    weekdayDate: (weekday: string, date: string) => `${weekday} ${date}`, // "Mon 9 Nov"
    homeDate: (weekday: string, day: number, month: string) => `${weekday}, ${day} ${month}`,
    period: (from: number, to: number, month: string) => `${from}-${to} ${month}`, // "1-15 Nov"
  },
  // Number and money format: 3032 -> "3,032" and 2528.82 -> "€2,528.82".
  numbers: {
    thousandsSeparator: ',',
    decimalSeparator: '.',
    euro: (amount: string) => `€${amount}`,
  },
  // Breed names as stored in the database -> text shown on screen.
  breeds: { Simmental: 'Simmental', Holstein: 'Holstein' },
  common: {
    save: 'Save',
    cancel: 'Cancel',
    close: 'Close',
    loading: 'Loading…',
    dayAbbrev: 'Day',
    monthAbbrev: 'Month',
    yearAbbrev: 'Year',
    earlierDay: 'One day earlier',
    laterDay: 'One day later',
  },
  cows: {
    title: 'Cows',
    summary: (cows: number, milking: number, breeds: number) =>
      `${cows} ${cows === 1 ? 'cow' : 'cows'} · ${milking} milking · ${breeds} ${breeds === 1 ? 'breed' : 'breeds'}`,
    add: 'Add a cow',
    searchPlaceholder: 'Search by ear tag, e.g. 1042',
    searchLabel: 'Search by ear tag',
    emptyFiltered: 'No cow with that tag in this group.',
    emptyHerd: 'No cows yet. Tap + to add the first one.',
    notFound: 'This cow was not found.',
    filters: { all: 'All', milking: 'Milking', dry: 'Dry', pregnant: 'Pregnant', young: 'Young' },
    status: { milking: 'Milking', dry: 'Dry', young: 'Young' },
    note: {
      withdrawal: (date: string) => `Milk out of tank until ${date}`,
      heat: 'Heat expected today',
      calvingToday: 'Calving expected today',
      calvingOverdue: (n: number) => `Calving ${n} ${n === 1 ? 'day' : 'days'} overdue`,
      calvingIn: (n: number) => `Calving in ${n} ${n === 1 ? 'day' : 'days'}`,
      pregnantDue: (date: string) => `Pregnant · due ${date}`,
      mother: (tag: number) => `Mother #${tag}`,
      motherUnknown: 'Mother not recorded',
      notPregnant: 'Not pregnant',
    },
    age: {
      months: (n: number) => `${n} ${n === 1 ? 'month' : 'months'}`,
      years: (n: number) => `${n} ${n === 1 ? 'year' : 'years'}`,
    },
    rowLabel: (tag: number, breed: string, age: string, note: string) =>
      `Cow ${tag}, ${breed}, ${age}. ${note}`,
  },
  cowDetail: {
    back: 'All cows',
    earTag: 'Ear tag',
    breed: 'Breed',
    age: 'Age',
    calvings: 'Calvings',
    mother: 'Mother',
    noMother: '—',
    offspring: 'Calves',
    openCow: (tag: number) => `Open cow ${tag}`,
    recordCalving: 'Record calving',
    dryOff: 'Dry off',
    backToMilking: 'Back to milking',
    breedingTitle: 'Breeding',
    healthTitle: 'Health',
    historyTitle: 'History',
    historyEmpty: 'Nothing recorded yet.',
    pregnantAi: 'Pregnant · insemination (AI)',
    pregnantBull: 'Pregnant · bull',
    servedAndDue: (served: string, due: string) => `Served ${served} · due ${due}`,
    daysToCalving: (n: number): string => (n === 1 ? 'day to calving' : 'days to calving'),
    tooYoung: 'Too young to breed',
    tooYoungSub: 'First service at about 15 months',
    heatTitle: 'Heat expected today',
    heatSub: (lastCalving: string | null) =>
      lastCalving
        ? `Last calving ${lastCalving} · call the vet or use the bull`
        : 'Call the vet or use the bull',
    notPregnantSub: 'Watch for heat in the next 3 weeks',
    healthy: 'Healthy',
    healthyNoTreatments: 'No treatments in the last 30 days',
    healthyLastTreatment: (date: string, reason: string) => `Treated ${date} for ${reason}`,
    withdrawalTitle: 'Keep her milk out of the tank',
    withdrawalSub: (date: string, inText: string) => `Withdrawal period ends ${date}, ${inText}`,
    inDays: (n: number) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`),
    heatOrService: 'Heat or service',
    addTreatment: 'Add treatment',
    history: {
      ai: 'Inseminated (AI) by the vet', // AI is always done by the vet (docs/product.md)
      bull: 'Served by the bull',
      calved: (n: number) => `Calved, calving no. ${n}`,
      born: (mother: number | null) => (mother ? `Born to #${mother}` : 'Born on the farm'),
      treated: (reason: string) => `Treated for ${reason}`,
      heat: 'Heat seen',
    },
  },
  calvingForm: {
    title: 'Record calving',
    date: 'Calving date',
    hint: 'She is milking again after this. You can add the calf next.',
  },
  calfForm: {
    title: 'Register the calf',
    bornTo: (mother: number) => `Born to #${mother}`,
    later: 'No ear tag yet? Tap Not now and add the calf later with Add a cow.',
    skip: 'Not now',
  },
  serviceForm: {
    title: 'Heat or service',
    kind: 'What happened?',
    heat: 'Heat seen',
    served: 'Served',
    date: 'Date',
    method: 'Method',
    ai: 'AI (vet)',
    bull: 'Bull',
    willCalve: (date: string) => `Calving expected ${date}`,
  },
  treatmentForm: {
    title: 'Add treatment',
    date: 'Date',
    reason: 'What for?',
    reasonPlaceholder: 'e.g. Mastitis',
    reasonChips: ['Mastitis', 'Hoof', 'Vaccination', 'Antibiotics'],
    withdrawal: 'Milk withdrawal',
    noWithdrawal: 'None',
    withdrawalYes: 'Keep milk out until',
    withdrawalEnds: 'Withdrawal ends',
  },
  addCowForm: {
    title: 'Add a cow',
    earTag: 'Ear tag',
    earTagPlaceholder: 'e.g. 1047',
    breed: 'Breed',
    status: 'Group',
    birthDate: 'Birth date',
    motherTag: 'Mother ear tag (optional)',
    calvings: 'Calvings so far',
    errorTag: 'Enter the ear tag (digits only).',
    errorTagTaken: 'A cow with this ear tag already exists.',
    errorDate: 'Enter a real birth date, not in the future.',
    errorSave: 'Could not save. Please try again.',
  },
  settings: {
    title: 'Settings',
    subtitle: 'Used on the Home and Milk screens',
    language: 'Language',
    // Language names are always shown in their own language.
    languageNames: { me: 'Crnogorski', en: 'English' },
    farmName: 'Farm name',
    dairyName: 'Dairy name',
    price: 'Price per litre (EUR)',
    periodDays: 'Payment period (days)',
    save: 'Save settings',
    saved: 'Saved',
    errors: {
      name: 'Enter a name (up to 60 characters)',
      price: 'Enter a price like 0.42 (more than 0, up to 5)',
      periodDays: 'Enter a whole number of days, 1 to 31',
      saveFailed: 'Could not save. Try again.',
    },
    developer: {
      title: 'Developer',
      note: 'Only shown in development builds.',
      reset: 'Reset sample data',
      resetTitle: 'Reset sample data?',
      resetBody: 'All current data is deleted and the sample herd is created again.',
      empty: 'Start empty',
      emptyTitle: 'Start empty?',
      emptyBody: 'All cows, milk entries and payments are deleted. This cannot be undone.',
      confirm: 'Delete and continue',
    },
  },
  milk: {
    title: 'Milk',
    subtitle: (dairy: string, days: number) => `${dairy} collects daily · paid every ${days} days`,
    period: {
      label: (range: string) => `This period · ${range}`,
      soFar: (money: string) => `so far · about ${money}`,
      daysToPayday: (n: number): string => (n === 1 ? 'day to payday' : 'days to payday'),
      expectedBy: (date: string) => `Expected by ${date}`,
      expected: (litres: string, money: string) => `about ${litres} L · ${money}`,
      accessible: (litres: string, _litresCount: number, days: number) =>
        `${litres} litres so far, ${days} days to payday`,
    },
    tank: {
      title: (date: string) => `Today's tank · ${date}`,
      notLogged: 'Not logged yet',
      saved: 'Saved',
      worth: (money: string, price: string) => `worth ${money} at ${price} per litre`,
      save: "Save today's tank",
      update: "Update today's tank",
      less: '5 litres less',
      more: '5 litres more',
      typeExact: 'Tap the number to type an exact amount',
      litresLabel: 'Litres in the tank today',
      litresUnit: 'L',
    },
    chart: {
      title: 'Litres per day',
      average: (n: number) => `average ${n} L a day`,
      description: (from: number, to: number, month: string, logged: number, average: number) =>
        logged === 0
          ? `Litres collected each day from ${from} to ${to} ${month}. No days logged yet.`
          : `Litres collected each day from ${from} to ${to} ${month}. ${logged} ${logged === 1 ? 'day' : 'days'} logged, average ${average} litres.`,
    },
    breakdown: {
      title: 'Day by day',
      total: 'Total',
      headerLabel: (litres: string, _litresCount: number, money: string) =>
        `Day by day, total ${litres} litres, ${money}. Tap to show or hide the days.`,
      rowLabel: (date: string, litres: string, _litresCount: number, money: string) =>
        `${date}, ${litres} litres, ${money}`,
      rowEmpty: (date: string) => `${date}, not logged`,
    },
    payments: {
      title: 'Payments',
      empty: 'Finished periods will show up here.',
      stateUnpaid: 'Not paid yet',
      statePartial: (paid: string, due: string) => `Paid ${paid} of ${due}`,
      statePaid: (date: string) => `Paid ${date}`,
      statePaidSurplus: (date: string, surplus: string) => `Paid ${date} · ${surplus} extra`,
      owedLabel: (money: string) => `${money} still owed`,
      receivedLabel: (money: string) => `${money} received`,
      rowLabel: (range: string, litres: string, _litresCount: number, state: string, amount: string) =>
        `${range}, ${litres} litres, ${state}, ${amount}. Tap to open.`,
    },
    // The screen of one finished period.
    periodDetail: {
      back: 'Payments',
      notFound: 'This period was not found.',
      states: { unpaid: 'Not paid', partial: 'Partly paid', paid: 'Paid in full' } as Record<
        'unpaid' | 'partial' | 'paid', string
      >,
      litres: 'Litres',
      price: 'Price per litre',
      due: 'Amount due',
      summary: (due: string, received: string, remaining: string) =>
        `Due ${due} · received ${received} · remaining ${remaining}`,
      summarySettled: (due: string, received: string) => `Due ${due} · received ${received} · settled`,
      surplus: (money: string) => `The dairy paid ${money} more than the amount due.`,
      receivedTitle: 'Payments received',
      receivedEmpty: 'Nothing received yet.',
      receivedRow: (date: string, amount: string) => `${date}, ${amount}. Tap to edit.`,
      add: 'Add payment',
    },
    paymentForm: {
      title: 'Add payment',
      editTitle: 'Edit payment',
      period: (range: string, litres: string) => `${range} · ${litres} L`,
      amount: 'Amount received (€)',
      amountPlaceholder: 'e.g. 500.00',
      owed: (money: string) => `Still owed: ${money}`,
      errorAmount: 'Enter an amount greater than 0, with up to 2 decimals.',
      paidOn: 'Paid on',
      remove: 'Remove payment',
      removeTitle: 'Remove this payment?',
      removeBody: (date: string, amount: string) => `The payment of ${amount} from ${date} will be deleted.`,
      removeConfirm: 'Remove',
    },
  },
  home: {
    greeting: 'Good morning',
    subtitle: (farm: string, date: string) => (farm ? `${farm} · ${date}` : date),
    offline: 'Saved offline',
    milk: {
      label: (date: string) => `Milk · payday ${date}`,
      notLogged: 'Today not logged',
      logged: 'Logged',
      soFar: (money: string) => `so far this period · about ${money}`,
      delivered: (days: number, total: number) => `${days} of ${total} days delivered`,
      tapToLog: " · tap to log today's tank",
      accessible: (litres: string, _litresCount: number, daysToPayday: number, footer: string) =>
        `${litres} litres so far this period, ${daysToPayday} days to payday. ${footer}`,
    },
    herd: { cows: 'Cows', milking: 'Milking', dry: 'Dry', pregnant: 'Pregnant' },
    attention: {
      title: 'Needs attention',
      allCows: 'All cows',
      empty: 'Nothing needs attention today.',
      calvingDue: (date: string, method: string) => `Due ${date} · ${method}`,
      calvingPen: ' · move to calving pen',
      methodAi: 'AI',
      methodBull: 'bull',
      withdrawalTitle: 'Keep milk out of the tank',
      withdrawalSub: (date: string) => `Treatment withdrawal until ${date}`,
      heatTitle: 'Heat expected today',
      heatSub: 'Call the vet for AI, or use the bull',
      rowLabel: (tag: number, title: string, sub: string) => `Cow ${tag}. ${title}. ${sub}`,
    },
  },
};

export type Strings = typeof en;

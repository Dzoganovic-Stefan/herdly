// All UI text lives here, never in components, so Montenegrin can be added
// later as a second file (e.g. src/i18n/me.ts) with the same shape.
// Screens add their own sections to this object as they are built.

export const en = {
  tabs: {
    home: 'Home',
    cows: 'Cows',
    milk: 'Milk',
  },
  dates: {
    months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    // Index 0 = Sunday (same as JavaScript's getDay()).
    weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    today: 'Today',
  },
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
    breedingTitle: 'Breeding',
    healthTitle: 'Health',
    historyTitle: 'History',
    historyEmpty: 'Nothing recorded yet.',
    pregnantAi: 'Pregnant · insemination (AI)',
    pregnantBull: 'Pregnant · bull',
    servedAndDue: (served: string, due: string) => `Served ${served} · due ${due}`,
    daysToCalving: 'days to calving',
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
      ai: 'Inseminated (AI)',
      bull: 'Served by the bull',
      calved: (n: number) => `Calved, calving no. ${n}`,
      born: (mother: number | null) => (mother ? `Born to #${mother}` : 'Born on the farm'),
      treated: (reason: string) => `Treated for ${reason}`,
      heat: 'Heat seen',
    },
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
  // Placeholder text shown until each screen is built (build order steps 4-5).
  placeholder: {
    home: 'Home screen coming soon',
    milk: 'Milk screen coming soon',
  },
};

export type Strings = typeof en;

// Only English for now. When a second language exists, pick it here.
export const t: Strings = en;

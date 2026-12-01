// Montenegrin (Latin script, ijekavica). Same shape as en.ts: the type
// `Strings` makes the compiler report any missing or extra key.
//
// Grammar notes:
// - plural(n, one, few, many) picks the right form: 1 dan, 2 dana, 5 dana, 21 dan.
// - monthsLong holds the genitive form ("od 1. do 15. novembra"); `months` is
//   the short form used in dates ("9. nov").
// - Free text that the user typed (treatment reasons) cannot be declined, so
//   it is written after a colon: "Liječenje: mastitis".

import type { Strings } from './en';
import { plural } from './plural';

const days = (n: number) => `${n} ${plural(n, 'dan', 'dana', 'dana')}`;
const litres = (n: number) => `${plural(n, 'litar', 'litra', 'litara')}`;

export const me: Strings = {
  tabs: {
    // The tab bar shows only icons; these words are read out by screen readers.
    home: 'Početna',
    cows: 'Krave',
    milk: 'Mlijeko',
    settings: 'Podešavanja',
  },
  dates: {
    months: ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'avg', 'sep', 'okt', 'nov', 'dec'],
    monthsLong: [
      'januara', 'februara', 'marta', 'aprila', 'maja', 'juna',
      'jula', 'avgusta', 'septembra', 'oktobra', 'novembra', 'decembra',
    ],
    // Index 0 = Sunday (same as JavaScript's getDay()).
    weekdays: ['ned', 'pon', 'uto', 'sri', 'čet', 'pet', 'sub'],
    today: 'Danas',
    dayMonth: (day, month) => `${day}. ${month}`, // "9. nov"
    dayMonthYear: (day, month, year) => `${day}. ${month} ${year}`,
    weekdayDate: (weekday, date) => `${weekday} ${date}`, // "pon 9. nov"
    homeDate: (weekday, day, month) => `${weekday}, ${day}. ${month}`, // "pon, 9. nov"
    period: (from, to, month) => `${from}-${to}. ${month}`, // "1-15. nov"
  },
  numbers: {
    thousandsSeparator: '.',
    decimalSeparator: ',',
    euro: (amount) => `${amount} €`, // "2.528,82 €"
  },
  // Breed names as stored in the database -> text shown on screen.
  breeds: { Simmental: 'Simentalac', Holstein: 'Holštajn' },
  common: {
    save: 'Sačuvaj',
    cancel: 'Otkaži',
    close: 'Zatvori',
    loading: 'Učitavanje…',
    dayAbbrev: 'Dan',
    monthAbbrev: 'Mjesec',
    yearAbbrev: 'Godina',
    earlierDay: 'Jedan dan ranije',
    laterDay: 'Jedan dan kasnije',
  },
  cows: {
    title: 'Krave',
    summary: (cows, milking, breeds) =>
      `${cows} ${plural(cows, 'krava', 'krave', 'krava')} · muzne: ${milking} · ${breeds} ${plural(breeds, 'rasa', 'rase', 'rasa')}`,
    summaryEmpty: 'Još nema krava',
    add: 'Dodaj kravu',
    searchPlaceholder: 'Pretraga po ušnoj markici, npr. 1042',
    searchLabel: 'Pretraga po ušnoj markici',
    emptyGroup: 'Nema krava u ovoj grupi.',
    emptyFiltered: 'Nema krave s tom markicom u ovoj grupi.',
    emptyHerdTitle: 'Još nema krava',
    emptyHerd: 'Dodajte prvu kravu. Teljenja, liječenja i vođenja čuvaju se na ovom telefonu, i bez interneta.',
    emptyLeft: 'Nijedna životinja nije napustila stado.',
    notFound: 'Ova krava nije pronađena.',
    filters: { all: 'Sve', milking: 'Muzne', dry: 'Zasušene', pregnant: 'Steone', young: 'Podmladak', left: 'Napustile' },
    leftReason: { sold: 'Prodata', died: 'Uginula', other: 'Ostalo' },
    // Short on purpose: the badge sits in a crowded row of the cow list.
    status: { milking: 'Muzna', dry: 'Zasušena', young: 'Podmladak' },
    note: {
      withdrawal: (date) => `Mlijeko van tanka do ${date}`,
      heat: 'Očekuje se vođenje danas',
      calvingToday: 'Teljenje se očekuje danas',
      calvingOverdue: (n) => `Teljenje kasni ${days(n)}`,
      calvingIn: (n) => `Teljenje za ${days(n)}`,
      pregnantDue: (date) => `Steona · teljenje ${date}`,
      mother: (tag) => `Majka #${tag}`,
      motherUnknown: 'Majka nije upisana',
      notPregnant: 'Nije steona',
      left: (reason, date) => `Napustila stado · ${reason} ${date}`,
    },
    age: {
      months: (n) => `${n} ${plural(n, 'mjesec', 'mjeseca', 'mjeseci')}`,
      years: (n) => `${n} ${plural(n, 'godina', 'godine', 'godina')}`,
    },
    rowLabel: (tag, breed, age, note) => `Krava ${tag}, ${breed}, ${age}. ${note}`,
  },
  cowDetail: {
    back: 'Sve krave',
    earTag: 'Ušna markica',
    breed: 'Rasa',
    age: 'Starost',
    calvings: 'Teljenja',
    mother: 'Majka',
    noMother: '—',
    offspring: 'Telad',
    openCow: (tag) => `Otvori kravu ${tag}`,
    recordCalving: 'Upiši teljenje',
    editCow: 'Izmijeni kravu',
    removeFromHerd: 'Ukloni iz stada',
    leftTheHerd: 'Napustila stado',
    leftSub: (reason, date) => `${date} · ${reason}. Njena istorija je sačuvana.`,
    dryOff: 'Zasuši',
    backToMilking: 'Vrati u mužu',
    breedingTitle: 'Priplod',
    healthTitle: 'Zdravlje',
    historyTitle: 'Istorija',
    historyEmpty: 'Još ništa nije upisano.',
    pregnantAi: 'Steona · vještačko osjemenjivanje',
    pregnantBull: 'Steona · bik',
    // AI reads "Osjemenjena", a bull reads "Pripuštena": "pripust" means a natural service only.
    servedAndDue: (served, due, method) =>
      `${method === 'ai' ? 'Osjemenjena' : 'Pripuštena'} ${served} · teljenje ${due}`,
    daysToCalving: (n) => `${plural(n, 'dan', 'dana', 'dana')} do teljenja`,
    tooYoung: 'Premlada za priplod',
    tooYoungSub: 'Prvi priplod u starosti od oko 15 mjeseci',
    heatTitle: 'Očekuje se vođenje danas',
    heatSub: (lastCalving) =>
      lastCalving
        ? `Posljednje teljenje ${lastCalving} · pozovite veterinara ili koristite bika`
        : 'Pozovite veterinara ili koristite bika',
    notPregnantSub: 'Pratite vođenje u naredne 3 sedmice',
    healthy: 'Zdrava',
    healthyNoTreatments: 'Nema liječenja u posljednjih 30 dana',
    healthyLastTreatment: (date, reason) => `Liječena ${date}: ${reason}`,
    withdrawalTitle: 'Njeno mlijeko ne ide u tank',
    withdrawalSub: (date, inText) => `Karenca ističe ${date}, ${inText}`,
    inDays: (n) => (n === 0 ? 'danas' : n === 1 ? 'sjutra' : `za ${days(n)}`),
    heatOrService: 'Vođenje ili priplod',
    addTreatment: 'Dodaj liječenje',
    history: {
      ai: 'Vještački osjemenjena (veterinar)', // AI is always done by the vet (docs/product.md)
      bull: 'Pripust bikom',
      calved: (n) => `Otelila se, ${n}. teljenje`,
      born: (mother) => (mother ? `Rođena, majka #${mother}` : 'Rođena na farmi'),
      treated: (reason) => `Liječenje: ${reason}`,
      heat: 'Primijećeno vođenje',
      left: (reason) => `Napustila stado (${reason})`,
    },
  },
  calvingForm: {
    title: 'Upiši teljenje',
    date: 'Datum teljenja',
    hint: 'Nakon ovoga je opet muzna. Zatim možete upisati tele.',
  },
  calfForm: {
    title: 'Upiši tele',
    bornTo: (mother) => `Majka #${mother}`,
    later: 'Još nema ušne markice? Dodirnite Ne sada i dodajte tele kasnije preko Dodaj kravu.',
    skip: 'Ne sada',
  },
  removeForm: {
    title: (tag) => `Ukloni #${tag} iz stada`,
    reason: 'Zašto?',
    date: 'Datum',
    hint: 'Prelazi na listu Napustile. Njena istorija i telad ostaju u aplikaciji.',
    confirm: 'Ukloni iz stada',
  },
  serviceForm: {
    title: 'Vođenje ili priplod',
    kind: 'Šta se desilo?',
    heat: 'Primijećeno vođenje',
    served: 'Priplod',
    date: 'Datum',
    method: 'Način',
    ai: 'Vještačko (vet.)',
    bull: 'Bik',
    willCalve: (date) => `Teljenje se očekuje ${date}`,
  },
  treatmentForm: {
    title: 'Dodaj liječenje',
    date: 'Datum',
    reason: 'Zbog čega?',
    reasonPlaceholder: 'npr. Mastitis',
    reasonChips: ['Mastitis', 'Papak', 'Vakcinacija', 'Antibiotik'],
    withdrawal: 'Karenca za mlijeko',
    noWithdrawal: 'Nema',
    withdrawalYes: 'Mlijeko van tanka do',
    withdrawalEnds: 'Karenca ističe',
  },
  addCowForm: {
    title: 'Dodaj kravu',
    editTitle: 'Izmijeni kravu',
    earTag: 'Ušna markica',
    earTagPlaceholder: 'npr. 1047',
    breed: 'Rasa',
    status: 'Grupa',
    birthDate: 'Datum rođenja',
    motherTag: 'Ušna markica majke (nije obavezno)',
    calvings: 'Dosadašnja teljenja',
    errorTag: 'Unesite ušnu markicu (samo cifre).',
    errorTagLeft: 'Ova ušna markica pripadala je životinji koja je napustila stado. Markice se ne koriste ponovo.',
    errorMotherSelf: 'Krava ne može biti sama sebi majka.',
    errorTagTaken: 'Krava s ovom ušnom markicom već postoji.',
    errorDate: 'Unesite stvaran datum rođenja koji nije u budućnosti.',
    errorSave: 'Nije moguće sačuvati. Pokušajte ponovo.',
  },
  settings: {
    title: 'Podešavanja',
    subtitle: 'Koristi se na ekranima Početna i Mlijeko',
    language: 'Jezik',
    // Language names are always shown in their own language.
    languageNames: { me: 'Crnogorski', en: 'English' },
    farmName: 'Naziv farme',
    dairyName: 'Naziv mljekare',
    price: 'Cijena po litru (EUR)',
    periodDays: 'Period isplate (dani)',
    save: 'Sačuvaj podešavanja',
    saved: 'Sačuvano',
    errors: {
      name: 'Unesite naziv (do 60 znakova)',
      price: 'Unesite cijenu, npr. 0,42 (veću od 0, najviše 5)',
      periodDays: 'Unesite cijeli broj dana, od 1 do 31',
      saveFailed: 'Nije moguće sačuvati. Pokušajte ponovo.',
    },
    backup: {
      title: 'Rezervna kopija',
      note: 'Svi podaci su samo na ovom telefonu. Ako se telefon izgubi ili pokvari, nestaju. Povremeno sačuvajte kopiju na sigurno mjesto.',
      exportHeading: 'Sa telefona u fajl',
      exportButton: 'Sačuvaj kopiju podataka',
      exportNote: 'Pravi jedan fajl sa svim što je na ovom telefonu i nudi da ga pošaljete gdje želite (poruka, mejl, Drive). Na telefonu se ništa ne mijenja.',
      exporting: 'Pravim kopiju…',
      exportDone: (fileName) => `Kopija je napravljena: ${fileName}. Provjerite da je stigla na sigurno mjesto.`,
      exportFailed: 'Kopija nije napravljena. Pokušajte ponovo.',
      shareUnavailable: 'Ovaj telefon ne može slati fajlove iz aplikacije.',
      shareTitle: 'Sačuvaj kopiju Herdly podataka',
      importHeading: 'Iz fajla na telefon',
      importButton: 'Vrati podatke iz kopije',
      importNote: 'Izaberite kopiju koju ste ranije sačuvali. Ona ZAMJENJUJE sve na ovom telefonu onim što je u fajlu. Prvo ćete morati da potvrdite.',
      importing: 'Vraćam podatke…',
      counts: (cows, milkDays, payments) =>
        `${cows} ${plural(cows, 'krava', 'krave', 'krava')}, ${milkDays} ${plural(milkDays, 'dan', 'dana', 'dana')} mlijeka, ${payments} ${plural(payments, 'isplata', 'isplate', 'isplata')}`,
      confirmTitle: 'Zamijeniti sve na ovom telefonu?',
      confirmBody: (now, incoming, date) =>
        `Sve što je sada na ovom telefonu biće OBRISANO: ${now}.

Zamijeniće ga kopija od ${date}: ${incoming}.

Prije toga aplikacija sačuva kopiju onoga što je sada na telefonu, unutar aplikacije, da je možete poslati i poslije. Ta kopija nestaje ako se aplikacija obriše.`,
      confirmButton: 'Obriši i vrati',
      importDone: (date, safetyFile) =>
        `Podaci su vraćeni iz kopije od ${date}. Ono što je prije bilo na telefonu sačuvano je unutar aplikacije kao ${safetyFile}. Da je sačuvate, pošaljite je dugmetom ispod.`,
      safetyFailed: 'Prvo nije uspjelo da se sačuva kopija trenutnih podataka, pa ništa nije vraćeno. Na telefonu ništa nije promijenjeno.',
      safetyButton: 'Pošalji kopiju podataka od prije vraćanja',
      safetyNote: (fileName) => `Sačuvano unutar aplikacije: ${fileName}. Postoji samo na ovom telefonu; pošaljite je na sigurno mjesto ako vam može zatrebati.`,
      lastNever: 'Kopija još nije napravljena.',
      lastToday: 'Posljednja kopija: danas',
      lastDaysAgo: (n) => `Posljednja kopija: prije ${n} ${plural(n, 'dan', 'dana', 'dana')}`,
      importFailed: 'Vraćanje nije uspjelo. Podaci na telefonu su ostali kakvi su bili.',
      // Shown after the reason a file was refused.
      refusedSuffix: 'Na telefonu ništa nije promijenjeno.',
      problems: {
        unreadable: 'Fajl se ne može pročitati.',
        checkFailed: 'Fajl je pročitan, ali provjera nije uspjela unutar aplikacije. Greška je u aplikaciji, a ne u vašem fajlu.',
        diagnosticButton: 'Pošalji izvještaj o grešci',
        tooBig: 'Fajl je mnogo prevelik da bi bio Herdly kopija.',
        notJson: 'Fajl je oštećen ili nepotpun (možda nije do kraja sačuvan ili poslat).',
        notBackup: 'Ovo nije kopija Herdly podataka.',
        unknownFormat: 'Ovaj fajl je napravljen na način koji ova verzija aplikacije ne razumije.',
        newerSchema: (fileVersion, appVersion) =>
          `Ovu kopiju je napravila novija verzija aplikacije (verzija podataka ${fileVersion}; ova aplikacija ima ${appVersion}). Prvo ažurirajte aplikaciju.`,
        badTable: (table) => `U kopiji nedostaju podaci ili su pogrešni: ${table}.`,
        badRow: (table, row) => `U kopiji je pogrešan unos: ${table}, red ${row}.`,
        badLink: (table, row) => `U kopiji su unosi koji se ne slažu međusobno: ${table}, red ${row}.`,
      },
      // Names of the tables, for the messages above.
      tableNames: {
        settings: 'podešavanja',
        cows: 'krave',
        breeding_events: 'parenja',
        calvings: 'telenja',
        heat_events: 'bukanja',
        treatments: 'liječenja',
        milk_entries: 'dani mlijeka',
        milk_periods: 'periodi isplate',
        payments_received: 'primljene isplate',
      },
    },
    developer: {
      title: 'Za programere',
      note: 'Prikazuje se samo u razvojnim verzijama.',
      reset: 'Vrati probne podatke',
      resetTitle: 'Vratiti probne podatke?',
      resetBody: 'Svi trenutni podaci se brišu i ponovo se pravi probno stado.',
      empty: 'Počni od nule',
      emptyTitle: 'Početi od nule?',
      emptyBody: 'Sve krave, unosi mlijeka i isplate se brišu. Ovo se ne može poništiti.',
      confirm: 'Obriši i nastavi',
    },
  },
  // Shown instead of the app when the database could not be opened or updated
  // (src/components/StartupErrorScreen.tsx). Written for the family, no technical words.
  startup: {
    title: 'Herdly ne može da otvori vaše podatke',
    badData: 'Ažuriranje podataka nije počelo, jer neki upisani podaci ne prate nova pravila (na primjer datum koji ne postoji). Ništa nije promijenjeno: vaše krave, mlijeko i isplate su na svom mjestu. Pošaljite izvještaj o grešci. U njemu piše tačno koji su upisi u pitanju.',
    oldDataKept: 'Ažuriranje podataka nije uspjelo, pa je sve vraćeno kako je bilo prije ažuriranja. Vaše krave, mlijeko i isplate su na svom mjestu. Zatvorite aplikaciju i otvorite je ponovo. Ako se ovo ponovi, pošaljite izvještaj o grešci.',
    untouched: 'Ažuriranje podataka nije moglo da počne, a ništa nije promijenjeno. Provjerite ima li dovoljno slobodnog mjesta na telefonu, pa zatvorite aplikaciju i otvorite je ponovo. Ako se ovo ponovi, pošaljite izvještaj o grešci.',
    atRisk: 'Ažuriranje podataka nije uspjelo, a stare podatke nije bilo moguće vratiti. Ne brišite aplikaciju i ne brišite njene podatke. Pošaljite izvještaj o grešci i fajl s podacima da bi se moglo spasiti ono što je u njima.',
    unknown: 'Podaci se sada ne mogu otvoriti. Ništa nije obrisano. Ne brišite aplikaciju. Zatvorite je i otvorite ponovo; ako se ovo ponovi, pošaljite izvještaj o grešci i fajl s podacima.',
    reportButton: 'Pošalji izvještaj o grešci',
    databaseButton: 'Pošalji fajl s podacima',
    databaseNote: 'Fajl s podacima sadrži sve vaše krave i mlijeko. Pošaljite ga samo osobi kojoj vjerujete.',
    shareUnavailable: 'Ovaj telefon ne može slati fajlove iz aplikacije.',
    shareFailed: 'Slanje nije uspjelo. Pokušajte ponovo.',
    shareTitle: 'Herdly fajl s podacima',
    reportTitle: 'Herdly izvještaj o grešci',
  },
  milk: {
    title: 'Mlijeko',
    subtitle: (dairy, n) => `${dairy} preuzima svaki dan · isplata svakih ${days(n)}`,
    period: {
      label: (range) => `Ovaj period · ${range}`,
      soFar: (money) => `do sada · oko ${money}`,
      daysToPayday: (n) => `${plural(n, 'dan', 'dana', 'dana')} do isplate`,
      emptyTitle: 'Još nema upisanog mlijeka',
      emptySub: 'Dolje upišite današnji tank',
      accessibleEmpty: (n) => `Još nema upisanog mlijeka u ovom periodu, ${days(n)} do isplate`,
      expectedBy: (date) => `Očekivano do ${date}`,
      expected: (litresText, money) => `oko ${litresText} L · ${money}`,
      accessible: (litresText, litresCount, n) =>
        `${litresText} ${litres(litresCount)} do sada, ${days(n)} do isplate`,
    },
    tank: {
      title: (date) => `Današnji tank · ${date}`,
      notLogged: 'Još nije upisano',
      saved: 'Sačuvano',
      worth: (money, price) => `vrijedi ${money} po cijeni ${price} po litru`,
      save: 'Sačuvaj današnji tank',
      update: 'Izmijeni današnji tank',
      less: '5 litara manje',
      more: '5 litara više',
      typeExact: 'Dodirnite broj da upišete tačnu količinu',
      litresLabel: 'Litara u tanku danas',
      litresUnit: 'L',
    },
    chart: {
      title: 'Litara po danu',
      empty: 'Stubići se pojavljuju kako svakog dana upisujete tank.',
      average: (n) => `prosjek ${n} L dnevno`,
      description: (from, to, month, logged, average) =>
        logged === 0
          ? `Litara prikupljeno svakog dana od ${from}. do ${to}. ${month}. Još nijedan dan nije upisan.`
          : `Litara prikupljeno svakog dana od ${from}. do ${to}. ${month}. Upisano ${days(logged)}, prosjek ${average} ${litres(average)}.`,
    },
    breakdown: {
      title: 'Po danima',
      empty: 'Još ništa nije upisano',
      total: 'Ukupno',
      headerLabel: (litresText, litresCount, money) =>
        `Po danima, ukupno ${litresText} ${litres(litresCount)}, ${money}. Dodirnite da prikažete ili sakrijete dane.`,
      rowLabel: (date, litresText, litresCount, money) =>
        `${date}, ${litresText} ${litres(litresCount)}, ${money}`,
      rowEmpty: (date) => `${date}, nije upisano`,
    },
    payments: {
      title: 'Isplate',
      empty: 'Još nema završenih perioda. Kad period završi, ovdje se vidi šta vam mljekara duguje.',
      stateUnpaid: 'Još nije isplaćeno',
      statePartial: (paid, due) => `Isplaćeno ${paid} od ${due}`,
      statePaid: (date) => `Isplaćeno ${date}`,
      statePaidSurplus: (date, surplus) => `Isplaćeno ${date} · ${surplus} više`,
      owedLabel: (money) => `još se duguje ${money}`,
      receivedLabel: (money) => `primljeno ${money}`,
      rowLabel: (range, litresText, litresCount, state, amount) =>
        `${range}, ${litresText} ${litres(litresCount)}, ${state}, ${amount}. Dodirnite da otvorite.`,
    },
    // The screen of one finished period.
    periodDetail: {
      back: 'Isplate',
      notFound: 'Ovaj period nije pronađen.',
      states: { unpaid: 'Neisplaćeno', partial: 'Djelimično isplaćeno', paid: 'Isplaćeno u cijelosti' },
      litres: 'Litara',
      price: 'Cijena po litru',
      due: 'Iznos za isplatu',
      summary: (due, received, remaining) =>
        `Za isplatu ${due} · primljeno ${received} · preostalo ${remaining}`,
      summarySettled: (due, received) => `Za isplatu ${due} · primljeno ${received} · izmireno`,
      surplus: (money) => `Mljekara je uplatila ${money} više od iznosa za isplatu.`,
      receivedTitle: 'Primljene isplate',
      receivedEmpty: 'Još ništa nije primljeno.',
      receivedRow: (date, amount) => `${date}, ${amount}. Dodirnite za izmjenu.`,
      add: 'Dodaj isplatu',
    },
    paymentForm: {
      title: 'Dodaj isplatu',
      editTitle: 'Izmijeni isplatu',
      period: (range, litresText) => `${range} · ${litresText} L`,
      amount: 'Primljeni iznos (€)',
      amountPlaceholder: 'npr. 500,00',
      owed: (money) => `Još se duguje: ${money}`,
      errorAmount: 'Unesite iznos veći od 0, najviše s 2 decimale.',
      paidOn: 'Isplaćeno dana',
      remove: 'Ukloni isplatu',
      removeTitle: 'Ukloniti ovu isplatu?',
      removeBody: (date, amount) => `Isplata od ${amount} (${date}) će se obrisati.`,
      removeConfirm: 'Ukloni',
    },
  },
  home: {
    greeting: 'Dobro jutro',
    subtitle: (farm, date) => (farm ? `${farm} · ${date}` : date),
    offline: 'Sačuvano offline',
    milk: {
      label: (date) => `Mlijeko · isplata ${date}`,
      notLogged: 'Danas nije upisano',
      logged: 'Upisano',
      soFar: (money) => `do sada u ovom periodu · oko ${money}`,
      delivered: (delivered, total) => `${delivered} od ${total} dana isporučeno`,
      tapToLog: ' · dodirnite da upišete današnji tank',
      emptyTitle: 'Još nema upisanog mlijeka',
      emptySub: 'Dodirnite da upišete današnji tank',
      accessibleEmpty: (daysToPayday) =>
        `Još nema upisanog mlijeka u ovom periodu, ${days(daysToPayday)} do isplate. Dodirnite da upišete današnji tank.`,
      accessible: (litresText, litresCount, n, footer) =>
        `${litresText} ${litres(litresCount)} do sada u ovom periodu, ${days(n)} do isplate. ${footer}`,
    },
    empty: {
      title: 'Još nema krava',
      body: 'Dodajte prvu kravu u kartici Krave. Stado i ono što traži pažnju pojaviće se ovdje.',
    },
    herd: { cows: 'Krave', milking: 'Muzne', dry: 'Zasušene', pregnant: 'Steone' },
    attention: {
      title: 'Traži pažnju',
      allCows: 'Sve krave',
      empty: 'Danas ništa ne traži pažnju.',
      calvingDue: (date, method) => `Teljenje ${date} · ${method}`,
      calvingPen: ' · u boks za teljenje',
      methodAi: 'vještačko osjemenjivanje',
      methodBull: 'bik',
      withdrawalTitle: 'Mlijeko ne ide u tank',
      withdrawalSub: (date) => `Karenca do ${date}`,
      heatTitle: 'Očekuje se vođenje danas',
      heatSub: 'Pozovite veterinara za vještačko osjemenjivanje ili koristite bika',
      rowLabel: (tag, title, sub) => `Krava ${tag}. ${title}. ${sub}`,
    },
  },
};

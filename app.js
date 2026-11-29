// Luka rezervacijos: phone app for owners and staff. Talks to the Google Apps Script
// (programa.js) with POST text/plain JSON. Plain JS, no build step.
(function () {
  'use strict';

  // Never inside another site's frame: a page around it could cover the app and steer taps.
  if (window.top !== window.self) { document.documentElement.hidden = true; return; }

  var API = window.LUKA_API;
  var VERSION = '14'; // same number as versija.txt and sw.js (node build.js checks)
  var KEY_STORE = 'luka.key';
  var REST_STORE = 'luka.rest'; // the restaurant shown last, for people who see more than one
  var OFFLINE_STORE = 'luka.offline'; // the last start and day lists, shown when there is no internet
  var WEATHER_STORE = 'luka.weather'; // the last forecast per restaurant, so a reload does not ask again

  // <dictionaries>
  function plural(n, one, few, many) {
    var t = n % 10, h = n % 100;
    if (t === 1 && h !== 11) return one;
    if (t >= 2 && t <= 9 && (h < 10 || h >= 20)) return few;
    return many;
  }
  var LT = {
    appName: 'Luka rezervacijos',
    tabs: { plan: 'Salė', list: 'Sąrašas', book: 'Nauja', remind: 'Priminimai', more: 'Nustatymai' },
    today: 'Šiandien', tomorrow: 'Rytoj', otherDate: 'Kita data', back: 'Atgal',
    loading: 'Kraunama…',
    network: 'Nėra ryšio su sąrašu. Patikrinkite internetą ir bandykite dar kartą.',
    error: 'Nepavyko. Bandykite dar kartą.',
    retry: 'Bandyti dar kartą',
    lost: 'Atsakymas negautas. Spauskite dar kartą: jei jau išsaugota, antrą kartą neįrašys.',
    stale: function (t) { return 'Nėra ryšio. Rodomas paskutinis gautas sąrašas' + (t ? ' (' + t + ')' : '') + '.'; },
    setBad: function (keys) { return 'Lentelėje „Nustatymai“ netinka: ' + keys + '. Kol nepataisyta, naudojamos numatytosios reikšmės.'; },
    updateReady: 'Yra nauja programėlės versija.',
    updateNow: 'Atnaujinti',
    // join
    joinTitle: 'Luka rezervacijos',
    joinText: 'Įveskite kodą, kurį gavote iš vadovo.',
    joinCode: 'Prisijungimo kodas',
    joinBtn: 'Prisijungti',
    joinBad: 'Kodas neteisingas arba nebegalioja. Paprašykite vadovo naujo kodo.',
    joinWait: 'Per daug bandymų. Palaukite 15 minučių.',
    // Install steps. They stand in for the code field until the app is opened from the home screen,
    // and they differ by where the page is open, so that they match what the person sees.
    setupWhy: 'Tik taip telefonas rodys pranešimus apie naujas rezervacijas.',
    safariTitle: 'Pirma įsidėkite programėlę į pradžios ekraną',
    safariSteps: function (ico, w) {
      return ['Naršyklės juostoje paspauskite ' + ico.share + '. Jei jo nematote, paspauskite ' + ico.more + ', tada ' + w.share + '.',
        'Atsidariusiame sąraše paspauskite ' + ico.add + ' ' + w.add + ' (gali tekti paslinkti žemyn). Tada viršuje paspauskite ' + w.ok + '.',
        'Tarp telefono programėlių atsiras ženkliukas <b>Rezervacijos</b>. Atidarykite programėlę ten ir įveskite kodą.'];
    },
    inappTitle: 'Pirma atidarykite šį puslapį „Safari“ naršyklėje',
    inappText: 'Dabar puslapis atidarytas kitos programėlės viduje (pavyzdžiui, „Telegram“). Iš čia programėlės įsidėti negalima.',
    inappSteps: function (ico) {
      return ['Ekrano apačioje paspauskite ' + ico.compass + '. Jei jo nėra, paspauskite ' + ico.more + ' ir <b>Open in Safari</b> arba <b>Open in browser</b>.',
        '„Safari“ naršyklėje vėl atsidarys šis puslapis ir rodys, ką daryti toliau.'];
    },
    browserText: 'Dabar puslapis atidarytas kitoje naršyklėje. Programėlę įsidėsite tik iš „Safari“.',
    chromeTitle: 'Pirma atidarykite šį puslapį „Chrome“ naršyklėje',
    chromeSteps: function (ico) {
      return ['Viršuje dešinėje paspauskite ' + ico.dots + ' ir <b>Open in Chrome</b> arba <b>Open in browser</b>.',
        '„Chrome“ naršyklėje vėl atsidarys šis puslapis ir rodys, ką daryti toliau.'];
    },
    wordsNote: 'Pavadinimai priklauso nuo telefono kalbos, ženklai visada tie patys.',
    copyHelp: function (browser, afterSteps) {
      return (afterSteps ? 'Nepavyksta? ' : '') + 'Nukopijuokite nuorodą ir įklijuokite ją „' + browser + '“ naršyklėje.';
    },
    copyLink: 'Kopijuoti nuorodą',
    copyFail: 'Nukopijuoti nepavyko. Nuorodą matote po mygtuku.',
    setupSkip: 'Tęsti čia, be pranešimų',
    setupSkipNote: 'Kodas tinka tik vieną kartą: įvedus jį čia, programėlei reikės naujo kodo.',
    icoShare: 'kvadratas su rodykle į viršų',
    icoMore: 'trys taškai',
    icoAdd: 'kvadratas su pliusu',
    icoCompass: 'kompasas',
    install: 'Įdiegti programėlę',
    // list
    people: function (n) { return n + ' žm.'; },
    summary: function (n, p) { return n + ' ' + plural(n, 'rezervacija', 'rezervacijos', 'rezervacijų') + ' · ' + p + ' ' + plural(p, 'žmogus', 'žmonės', 'žmonių'); },
    empty: 'Šiai dienai rezervacijų nėra.',
    cancelledTitle: 'Atšauktos',
    call: 'Skambinti',
    cancel: 'Atšaukti',
    cancelQ: 'Atšaukti rezervaciją?',
    cancelYes: 'Taip, atšaukti',
    no: 'Ne',
    cancelled: 'Rezervacija atšaukta. Vieta atsilaisvino.',
    already: 'Ši rezervacija jau atšaukta.',
    // booking
    bookTitle: 'Nauja rezervacija',
    bookSub: 'Kai svečias skambina',
    date: 'Data', peopleQ: 'Kiek žmonių', more: 'Daugiau', time: 'Laikas',
    pickFirst: 'Pasirinkite datą ir žmonių skaičių.',
    noTimes: 'Šiai dienai tokiai grupei laisvų laikų nebėra.',
    tooBig: function (n) { return 'Didesnei nei ' + n + ' žmonių grupei rezervacija derinama atskirai.'; },
    name: 'Vardas', phone: 'Telefonas', phonePh: '+34 600 000 000',
    consent: 'Svečias sutinka gauti priminimą WhatsApp dieną prieš atvykimą',
    save: 'Įrašyti rezervaciją',
    saved: 'Rezervacija įrašyta',
    newOne: 'Nauja rezervacija',
    seeDay: 'Žiūrėti dienos sąrašą',
    full: 'Tuo laiku vietos nebėra. Pasirinkite kitą laiką.',
    closed: 'Tą dieną restoranas nedirba.',
    badName: 'Įrašykite vardą (bent 2 raidės).',
    badPhone: 'Numeris neatpažintas: pasirinkite šalį arba rašykite numerį su +.',
    country: 'Šalis',
    badField: 'Patikrinkite laukelius.',
    // reminders
    remindTitle: 'Priminimai svečiams',
    remindHelp: 'Spauskite „WhatsApp“, išsiųskite paruoštą žinutę ir pažymėkite „Išsiųsta“.',
    remindNone: 'Šiuo metu priminimų siųsti nereikia.',
    unmarkSent: 'Atšaukti žymą',
    noLink: 'Nuorodos nėra: patikrinkite telefono numerį.',
    whatsapp: 'WhatsApp',
    markSent: 'Išsiųsta',
    sent: 'išsiųsta',
    waiting: 'laukia',
    noConsent: 'Nesutiko gauti priminimo',
    // settings
    moreTitle: 'Nustatymai',
    you: 'Jūs',
    role: { vadovas: 'vadovas', darbuotojas: 'darbuotojas' },
    notif: 'Pranešimai',
    notifOn: 'Įjungta. Šis telefonas praneš apie naujas ir atšauktas rezervacijas.',
    notifOff: 'Išjungta. Šis telefonas apie naujas rezervacijas nepraneš.',
    notifEnable: 'Įjungti pranešimus',
    notifDisable: 'Išjungti',
    notifTest: 'Išbandyti',
    notifTestSent: 'Išsiųsta. Pranešimas turėtų ateiti per kelias sekundes.',
    notifIos: 'Pranešimai veikia tik tada, kai programėlė pridėta prie pradžios ekrano ir atidaryta iš ten.',
    notifNo: 'Ši naršyklė pranešimų nepalaiko.',
    notifDenied: 'Pranešimai užblokuoti. Įjunkite juos telefono nustatymuose šiai programėlei.',
    notifAsk: 'Įjungti pranešimus?',
    notifAskText: 'Telefonas praneš, kai kas nors užsirezervuos per puslapį ar atšauks rezervaciją.',
    later: 'Vėliau',
    peopleTitle: 'Žmonės',
    active: 'prisijungta',
    invited: function (until) { return 'laukia prisijungimo, kodas galioja iki ' + until; },
    pushOn: 'pranešimai įjungti', pushOff: 'pranešimai išjungti',
    remove: 'Pašalinti',
    removeQ: function (n) { return 'Pašalinti ' + n + '?'; },
    removeText: 'Šio žmogaus telefonas nebematys rezervacijų. Vėliau galite pakviesti iš naujo.',
    removed: 'Pašalinta.',
    restSwitch: 'Restoranas',
    inviteRests: 'Restoranai',
    pickRest: 'Pažymėkite bent vieną restoraną.',
    restGone: 'Šio restorano nebematote. Rodomas kitas.',
    inviteTitle: 'Pakviesti žmogų',
    inviteName: 'Vardas',
    inviteRole: 'Teisės',
    roleStaff: 'Darbuotojas',
    roleManager: 'Vadovas (gali kviesti žmones)',
    inviteBtn: 'Sukurti kodą',
    inviteCode: 'Prisijungimo kodas',
    inviteUntil: function (u) { return 'Galioja iki ' + u + ', vienam telefonui.'; },
    inviteShare: 'Siųsti kodą',
    inviteCopied: 'Nukopijuota.',
    inviteText: function (code) {
      return 'Luka rezervacijos. Telefone atsidarykite ' + location.origin + location.pathname +
        ' ir darykite, ką rodo ekranas. Pabaigoje įveskite kodą ' + code + '.';
    },
    logout: 'Atsijungti šiame telefone',
    version: function (app, server) { return 'Programėlės versija ' + app + (server && server !== app ? ', serverio versija ' + server : '') + '.'; },
    logoutQ: 'Atsijungti šiame telefone?',
    logoutText: 'Norint vėl prisijungti, reikės naujo kodo iš vadovo.',
    logoutYes: 'Atsijungti',
    logoutSole: 'Jūs vienintelis vadovas. Atsijungus niekas negalės kviesti naujų žmonių, kol „Google“ lentelės savininkas nesukurs naujo vadovo kodo.',
    managerOnly: 'Tai gali tik vadovas.',
    // day navigation and calendar
    prevDay: 'Ankstesnė diena', nextDay: 'Kita diena',
    calTitle: 'Pasirinkite datą',
    prevMonth: 'Ankstesnis mėnuo', nextMonth: 'Kitas mėnuo',
    calClosed: 'Pilkos dienos: restoranas nedirba.',
    months: ['sausis', 'vasaris', 'kovas', 'balandis', 'gegužė', 'birželis', 'liepa', 'rugpjūtis', 'rugsėjis', 'spalis', 'lapkritis', 'gruodis'],
    monthsGen: ['sausio', 'vasario', 'kovo', 'balandžio', 'gegužės', 'birželio', 'liepos', 'rugpjūčio', 'rugsėjo', 'spalio', 'lapkričio', 'gruodžio'],
    monthsShort: ['saus.', 'vas.', 'kov.', 'bal.', 'geg.', 'birž.', 'liep.', 'rugpj.', 'rugs.', 'spal.', 'lapkr.', 'gruod.'],
    // search
    searchPh: 'Ieškoti pagal vardą ar telefoną',
    searchLabel: 'Paieška',
    searchNone: 'Nieko nerasta.',
    searchMore: 'Rodomos 30 rezervacijų. Patikslinkite paiešką.',
    // arrival
    arrived: 'Atvyko', noShow: 'Neatvyko', unmark: 'Nuimti žymą',
    tagArrived: 'atvyko', tagNoShow: 'neatvyko',
    marks: function (a, n) { return [a ? 'atvyko ' + a : '', n ? 'neatvyko ' + n : ''].filter(Boolean).join(' · '); },
    future: 'Atvykimą galima žymėti tik rezervacijos dieną arba vėliau.',
    // edit
    edit: 'Keisti',
    editTitle: 'Keisti rezervaciją',
    saveEdit: 'Išsaugoti pakeitimus',
    editBack: 'Grįžti nekeičiant',
    editSaved: 'Pakeitimai išsaugoti.',
    editNone: 'Nieko nepakeista.',
    editChanged: 'Šią rezervaciją ką tik pakeitė kitas žmogus. Patikrinkite naujus duomenis ir, jei reikia, pakeiskite dar kartą.',
    editCancelled: 'Ši rezervacija atšaukta, jos keisti nebegalima.',
    tooSoon: 'Šis laikas jau praėjo. Pasirinkite kitą.',
    tooFar: 'Tiek į priekį rezervacijų dar nepriimame.',
    // notes and language
    notes: 'Pastabos (nebūtina)',
    notesPh: 'Pvz., alergija riešutams',
    noteChips: [['Alergija', 'Alergija: '], ['Kėdutė vaikui', 'Kėdutė vaikui'], ['Gimtadienis', 'Gimtadienis'], ['Terasa', 'Terasa']],
    lang: 'Priminimo kalba',
    langHelp: 'Parenkama pagal telefono numerį. Galite pakeisti.',
    langNames: { es: 'Ispanų', en: 'Anglų', fr: 'Prancūzų', nl: 'Olandų', de: 'Vokiečių' },
    // closing days and hours
    closeOpen: 'Uždaryti dieną ar valandas',
    closeTitle: 'Nepriimti rezervacijų',
    closeWhole: 'Visą dieną', closeHours: 'Tam tikras valandas',
    closeFrom: 'Nuo', closeTo: 'Iki', closeToEnd: 'dienos pabaigos',
    closeReason: 'Priežastis (nebūtina)', closeReasonPh: 'Pvz., privati šventė',
    closeBtn: 'Uždaryti',
    closeHasQ: function (n) { return 'Tuo metu jau yra ' + n + ' ' + plural(n, 'rezervacija', 'rezervacijos', 'rezervacijų') + '.'; },
    closeHasText: 'Jos liks galioti. Naujų rezervacijų tuo metu nebus priimama.',
    closeYes: 'Vis tiek uždaryti',
    closedOk: 'Uždaryta. Naujų rezervacijų tuo metu nebus priimama.',
    closePast: 'Praėjusios dienos uždaryti negalima.',
    closeBadTo: 'Pabaiga turi būti vėliau nei pradžia.',
    closeLong: 'Priežastis per ilga (daugiausia 80 ženklų).',
    bandWhole: 'Uždaryta visą dieną',
    bandHours: function (f, t) { return 'Uždaryta ' + (t ? f + '–' + t : 'nuo ' + f); },
    bandBy: function (n) { return 'Įvedė ' + n; },
    weekdayClosed: 'Šią savaitės dieną restoranas nedirba.',
    reopen: 'Atšaukti uždarymą',
    reopenQ: 'Atšaukti uždarymą?',
    reopenText: 'Rezervacijos tuo metu vėl bus priimamos.',
    reopened: 'Uždarymas atšauktas. Rezervacijos vėl priimamos.',
    // floor plan and tables
    legendFree: 'Laisvi', legendRes: 'Rezervuoti', legendSeat: 'Sėdi',
    table: 'Stalas', tableChange: 'Keisti', tableDone: 'Gerai',
    seatsN: function (n) { return n + ' ' + plural(n, 'vieta', 'vietos', 'vietų'); },
    tableFree: 'Laisvas',
    tableNone: 'Tuo laiku tokiai grupei laisvo stalo nėra. Pasirinkite stalus patys.',
    tableManual: 'Programėlė pati sujungia iki 6 šalia stovinčių stalų. Šiai grupei to nepakanka: pažymėkite stalus patys.',
    tablePickHelp: 'Pažymėkite vieną ar kelis stalus. Sujungtų stalų vietos sumuojamos.',
    tableNeed: 'Pasirinkite stalą.',
    tableSmall: function (n) { return 'Pažymėtuose staluose tik ' + n + ' ' + plural(n, 'vieta', 'vietos', 'vietų') + '.'; },
    tableTaken: function (t, n, time) { return 'Stalas ' + t + ' jau užimtas' + (n ? ': ' + n + (time ? ', ' + time : '') : '') + '. Pasirinkite kitą.'; },
    tableClosed: 'Terasa uždaryta',
    seat: 'Atsisėdo', left: 'Išėjo', move: 'Perkelti', stillSeated: 'Dar sėdi',
    moveTitle: function (n) { return 'Perkelti: ' + n; },
    moveNow: function (t) { return 'Dabar: ' + t; },
    moved: 'Perkelta.',
    seatedSince: function (t) { return 'Sėdi nuo ' + t; },
    nextRes: 'Rezervuota',
    walkin: 'Pasodinti be rezervacijos',
    walkinName: 'Vardas (nebūtina)',
    walkinBtn: 'Pasodinti',
    walkinDone: function (t) { return 'Pasodinta prie ' + t + '.'; },
    joinTables: 'Prijungti stalus',
    daySeats: 'Vietų prie stalo šiai dienai',
    daySeatsReset: 'Kaip įprasta',
    tagWaiting: 'laukia', tagLeft: 'išėjo',
    noName: 'Be rezervacijos',
    // waiting list
    queueTitle: 'Laukia vietos',
    queueAdd: 'Įrašyti laukiantį',
    queueName: 'Vardas',
    queuePhone: 'Telefonas (nebūtina)',
    queueBtn: 'Įrašyti',
    queueAdded: 'Įrašyta į laukiančiųjų sąrašą.',
    queueSince: function (t) { return 'laukia nuo ' + t; },
    queueFits: function (t) { return 'Laisvas stalas ' + t; },
    queueSeat: 'Pasodinti',
    queueRemove: 'Išbraukti',
    queueRemoveQ: 'Išbraukti iš laukiančiųjų sąrašo?',
    queueRemoveYes: 'Taip, išbraukti',
    queueRemoved: 'Išbraukta iš sąrašo.',
    queueFreed: function (t, n) { return 'Stalas ' + t + ' laisvas. Jis tinka laukiančiam: ' + n + '.'; },
    queueNone: 'Niekas nelaukia.',
    comingTitle: 'Dar atvyks šiandien',
    comingNone: 'Šiandien daugiau rezervacijų nėra.',
    // terrace and weather
    terraceOpen: 'Terasa atidaryta',
    terraceClosed: 'Terasa šiai dienai uždaryta. Naujų rezervacijų terasoje nebus.',
    terraceClose: 'Uždaryti',
    // Hall names come from the floor plan data in Lithuanian ('Terasa', 'Salė S').
    hallName: function (h) { return h.name; },
    terraceReopen: 'Atidaryti',
    terraceLeft: function (n) { return 'Terasoje dar ' + n + ' ' + plural(n, 'rezervacija', 'rezervacijos', 'rezervacijų') + '. Perkelkite jas į vidų.'; },
    rain: function (mm, t) { return 'Numatomas lietus apie ' + t + ' (' + mm + ' mm).'; },
    wind: function (v, t) { return 'Vėjas iki ' + v + ' km/h, apie ' + t + '.'; },
    weatherSource: 'Orų prognozė: MET Norway, CC BY 4.0.',
    // sitting time (manager)
    sitTitle: 'Kiek laiko laikomas stalas',
    sitNow: function (m) { return 'Dabar vienai rezervacijai stalas laikomas ' + m + ' min.'; },
    sitFew: function (n) { return 'Surinkta ' + n + ' ' + plural(n, 'apsilankymas', 'apsilankymai', 'apsilankymų') + '. Pasiūlymas atsiras maždaug po mėnesio, kai bus bent 30 apsilankymų.'; },
    sitHave: function (n, d, m) { return 'Per ' + d + ' d. ' + n + ' ' + plural(n, 'apsilankymas', 'apsilankymai', 'apsilankymų') + '. Svečiai vidutiniškai sėdi ' + m + ' min.'; },
    sitGroup: function (f, t) { return t ? (f === t ? f + ' žm.' : f + '–' + t + ' žm.') : f + ' ir daugiau žm.'; },
    sitSuggest: function (m) { return 'Siūloma laikyti ' + m + ' min.'; },
    sitUse: 'Naudoti siūlomą',
    sitPick: 'Stalo laikas, min.',
    sitSave: 'Išsaugoti',
    sitSaved: 'Stalo laikas pakeistas.',
    sitClash: function (n) { return 'Su nauju laiku prie to paties stalo persidengia ' + n + ' ' + plural(n, 'rezervacijų pora', 'rezervacijų poros', 'rezervacijų porų') + '. Vieną rezervaciją iš kiekvienos poros perkelkite prie kito stalo.'; },
    sitClashLine: function (d, t, a, b) { return d + ', stalas ' + t + ': ' + a + ' ir ' + b; },
    sitClashMore: function (n) { return 'ir dar ' + n; },
    tablePick: 'Pasirinkti stalą',
    listTitle: 'Rezervacijos',
    noFreeNow: 'Laisvų stalų dabar nėra.',
    tableUntil: function (t) { return 'iki ' + t; },
    tableApart: 'Pažymėti stalai stovi ne greta.',
    // language switch, calendar and date formats
    appLang: 'Programėlės kalba',
    appLangHelp: 'Kalba išsaugoma šiame telefone.',
    tabsLabel: 'Skiltys',
    wd: ['sekmadienis', 'pirmadienis', 'antradienis', 'trečiadienis', 'ketvirtadienis', 'penktadienis', 'šeštadienis'],
    wdShort: ['Sk', 'Pr', 'An', 'Tr', 'Kt', 'Pn', 'Št'],
    // 'Penktadienis, lapkričio 28 d.' (+ '2027 m.' when it is not this year); w is capitalised, y is '' or the year
    dateFmt: function (w, y, m, d) { return w + ', ' + (y ? y + ' m. ' : '') + m + ' ' + d + ' d.'; },
    calYear: function (y, month) { return y + ' m. ' + month; },
    minShort: function (n) { return n + ' min.'; }
  };

  // ---------- interface languages ----------
  // LT is the base dictionary; ES and RU carry the same keys and function signatures
  // (test/kalbos.test.js checks this). Spanish: Spain, polite "usted". Russian: polite "вы".
  function plural2(n, one, many) { return n === 1 ? one : many; }
  function pluralRu(n, one, few, many) {
    var t = n % 10, h = n % 100;
    if (t === 1 && h !== 11) return one;
    if (t >= 2 && t <= 4 && (h < 12 || h > 14)) return few;
    return many;
  }

  var ES = {
    appName: 'Luka reservas',
    tabs: { plan: 'Sala', list: 'Lista', book: 'Nueva', remind: 'Avisos', more: 'Ajustes' },
    tabsLabel: 'Secciones',
    today: 'Hoy', tomorrow: 'Mañana', otherDate: 'Otra fecha', back: 'Atrás',
    loading: 'Cargando…',
    network: 'Sin conexión con la lista. Compruebe internet e inténtelo de nuevo.',
    error: 'No se pudo. Inténtelo de nuevo.',
    retry: 'Reintentar',
    lost: 'No se recibió respuesta. Pulse de nuevo: si ya se guardó, no se guardará dos veces.',
    stale: function (t) { return 'Sin conexión. Se muestra la última lista recibida' + (t ? ' (' + t + ')' : '') + '.'; },
    setBad: function (keys) { return 'En la hoja «Nustatymai» hay valores no válidos: ' + keys + '. Mientras no se corrijan, se usan los valores por defecto.'; },
    updateReady: 'Hay una nueva versión de la aplicación.',
    updateNow: 'Actualizar',
    appLang: 'Idioma de la aplicación',
    appLangHelp: 'El idioma se guarda en este teléfono.',
    joinTitle: 'Luka reservas',
    joinText: 'Introduzca el código que le dio el responsable.',
    joinCode: 'Código de acceso',
    joinBtn: 'Entrar',
    joinBad: 'El código no es válido o ha caducado. Pida uno nuevo al responsable.',
    joinWait: 'Demasiados intentos. Espere 15 minutos.',
    setupWhy: 'Solo así el teléfono mostrará los avisos de nuevas reservas.',
    safariTitle: 'Primero añada la aplicación a la pantalla de inicio',
    safariSteps: function (ico, w) {
      return ['En la barra del navegador pulse ' + ico.share + '. Si no lo ve, pulse ' + ico.more + ' y luego ' + w.share + '.',
        'En la lista que se abre pulse ' + ico.add + ' ' + w.add + ' (puede que tenga que desplazarse hacia abajo). Después pulse ' + w.ok + ' arriba.',
        'Entre las aplicaciones del teléfono aparecerá el icono <b>Rezervacijos</b>. Abra la aplicación desde ahí e introduzca el código.'];
    },
    inappTitle: 'Primero abra esta página en el navegador «Safari»',
    inappText: 'Ahora la página está abierta dentro de otra aplicación (por ejemplo, «Telegram»). Desde aquí no se puede añadir la aplicación.',
    inappSteps: function (ico) {
      return ['En la parte inferior de la pantalla pulse ' + ico.compass + '. Si no aparece, pulse ' + ico.more + ' y <b>Open in Safari</b> u <b>Open in browser</b>.',
        'En «Safari» se abrirá de nuevo esta página y le mostrará qué hacer a continuación.'];
    },
    browserText: 'Ahora la página está abierta en otro navegador. Solo podrá añadir la aplicación desde «Safari».',
    chromeTitle: 'Primero abra esta página en el navegador «Chrome»',
    chromeSteps: function (ico) {
      return ['Arriba a la derecha pulse ' + ico.dots + ' y <b>Open in Chrome</b> u <b>Open in browser</b>.',
        'En «Chrome» se abrirá de nuevo esta página y le mostrará qué hacer a continuación.'];
    },
    wordsNote: 'Los nombres dependen del idioma del teléfono; los iconos son siempre los mismos.',
    copyHelp: function (browser, afterSteps) {
      return (afterSteps ? '¿No funciona? ' : '') + 'Copie el enlace y péguelo en el navegador «' + browser + '».';
    },
    copyLink: 'Copiar enlace',
    copyFail: 'No se pudo copiar. El enlace está debajo del botón.',
    setupSkip: 'Continuar aquí, sin avisos',
    setupSkipNote: 'El código sirve una sola vez: si lo introduce aquí, la aplicación necesitará un código nuevo.',
    icoShare: 'cuadrado con flecha hacia arriba',
    icoMore: 'tres puntos',
    icoAdd: 'cuadrado con un más',
    icoCompass: 'brújula',
    install: 'Instalar la aplicación',
    people: function (n) { return n + ' pers.'; },
    summary: function (n, p) { return n + ' ' + plural2(n, 'reserva', 'reservas') + ' · ' + p + ' ' + plural2(p, 'persona', 'personas'); },
    empty: 'No hay reservas para este día.',
    cancelledTitle: 'Canceladas',
    call: 'Llamar',
    cancel: 'Cancelar',
    cancelQ: '¿Cancelar la reserva?',
    cancelYes: 'Sí, cancelar',
    no: 'No',
    cancelled: 'Reserva cancelada. El sitio queda libre.',
    already: 'Esta reserva ya está cancelada.',
    bookTitle: 'Nueva reserva',
    bookSub: 'Cuando un cliente llama',
    date: 'Fecha', peopleQ: '¿Cuántas personas?', more: 'Más', time: 'Hora',
    pickFirst: 'Elija la fecha y el número de personas.',
    noTimes: 'No quedan horas libres para un grupo así ese día.',
    tooBig: function (n) { return 'Para grupos de más de ' + n + ' personas la reserva se acuerda aparte.'; },
    name: 'Nombre', phone: 'Teléfono', phonePh: '+34 600 000 000',
    consent: 'El cliente acepta recibir un recordatorio por WhatsApp el día antes',
    save: 'Guardar reserva',
    saved: 'Reserva guardada',
    newOne: 'Nueva reserva',
    seeDay: 'Ver la lista del día',
    full: 'A esa hora no hay sitio. Elija otra hora.',
    closed: 'Ese día el restaurante está cerrado.',
    badName: 'Escriba el nombre (al menos 2 letras).',
    badPhone: 'Número no reconocido: elija el país o escriba el número con +.',
    country: 'País',
    badField: 'Revise los campos.',
    remindTitle: 'Recordatorios para clientes',
    remindHelp: 'Pulse «WhatsApp», envíe el mensaje preparado y marque «Enviado».',
    remindNone: 'Ahora no hay recordatorios que enviar.',
    unmarkSent: 'Quitar marca',
    noLink: 'No hay enlace: revise el número de teléfono.',
    whatsapp: 'WhatsApp',
    markSent: 'Enviado',
    sent: 'enviado',
    waiting: 'pendiente',
    noConsent: 'No quiere recibir recordatorios',
    moreTitle: 'Ajustes',
    you: 'Usted',
    role: { vadovas: 'responsable', darbuotojas: 'empleado' },
    notif: 'Notificaciones',
    notifOn: 'Activadas. Este teléfono avisará de reservas nuevas y canceladas.',
    notifOff: 'Desactivadas. Este teléfono no avisará de reservas nuevas.',
    notifEnable: 'Activar notificaciones',
    notifDisable: 'Desactivar',
    notifTest: 'Probar',
    notifTestSent: 'Enviado. La notificación debería llegar en unos segundos.',
    notifIos: 'Las notificaciones solo funcionan si la aplicación está añadida a la pantalla de inicio y se abre desde ahí.',
    notifNo: 'Este navegador no admite notificaciones.',
    notifDenied: 'Notificaciones bloqueadas. Actívelas en los ajustes del teléfono para esta aplicación.',
    notifAsk: '¿Activar notificaciones?',
    notifAskText: 'El teléfono avisará cuando alguien reserve en la página web o cancele una reserva.',
    later: 'Más tarde',
    peopleTitle: 'Personal',
    active: 'conectado',
    invited: function (until) { return 'pendiente de conectar, el código vale hasta ' + until; },
    pushOn: 'avisos activados', pushOff: 'avisos desactivados',
    remove: 'Quitar',
    removeQ: function (n) { return '¿Quitar a ' + n + '?'; },
    removeText: 'El teléfono de esta persona dejará de ver las reservas. Más tarde puede invitarla de nuevo.',
    removed: 'Quitado.',
    restSwitch: 'Restaurante',
    inviteRests: 'Restaurantes',
    pickRest: 'Marque al menos un restaurante.',
    restGone: 'Ya no tiene acceso a este restaurante. Se muestra otro.',
    inviteTitle: 'Invitar a una persona',
    inviteName: 'Nombre',
    inviteRole: 'Permisos',
    roleStaff: 'Empleado',
    roleManager: 'Responsable (puede invitar)',
    inviteBtn: 'Crear código',
    inviteCode: 'Código de acceso',
    inviteUntil: function (u) { return 'Vale hasta ' + u + ', para un solo teléfono.'; },
    inviteShare: 'Enviar el código',
    inviteCopied: 'Copiado.',
    inviteText: function (code) {
      return 'Luka reservas. En el teléfono abra ' + location.origin + location.pathname +
        ' y siga lo que muestre la pantalla. Al final introduzca el código ' + code + '.';
    },
    logout: 'Cerrar sesión en este teléfono',
    version: function (app, server) { return 'Versión de la aplicación ' + app + (server && server !== app ? ', versión del servidor ' + server : '') + '.'; },
    logoutQ: '¿Cerrar sesión en este teléfono?',
    logoutText: 'Para volver a entrar necesitará un código nuevo del responsable.',
    logoutYes: 'Cerrar sesión',
    logoutSole: 'Es el único responsable. Si cierra sesión, nadie podrá invitar a personas nuevas hasta que el propietario de la hoja de Google cree un código nuevo de responsable.',
    managerOnly: 'Solo lo puede hacer el responsable.',
    prevDay: 'Día anterior', nextDay: 'Día siguiente',
    calTitle: 'Elija la fecha',
    prevMonth: 'Mes anterior', nextMonth: 'Mes siguiente',
    calClosed: 'Días en gris: el restaurante está cerrado.',
    months: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
    monthsGen: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
    monthsShort: ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.'],
    wd: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'],
    wdShort: ['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá'],
    dateFmt: function (w, y, m, d) { return w + ', ' + d + ' de ' + m + (y ? ' de ' + y : ''); },
    calYear: function (y, month) { return month + ' ' + y; },
    minShort: function (n) { return n + ' min'; },
    searchPh: 'Buscar por nombre o teléfono',
    searchLabel: 'Búsqueda',
    searchNone: 'No se encontró nada.',
    searchMore: 'Se muestran 30 reservas. Afine la búsqueda.',
    arrived: 'Llegó', noShow: 'No vino', unmark: 'Quitar marca',
    tagArrived: 'llegó', tagNoShow: 'no vino',
    marks: function (a, n) { return [a ? 'llegó ' + a : '', n ? 'no vino ' + n : ''].filter(Boolean).join(' · '); },
    future: 'La llegada solo se puede marcar el día de la reserva o después.',
    edit: 'Cambiar',
    editTitle: 'Cambiar reserva',
    saveEdit: 'Guardar cambios',
    editBack: 'Volver sin cambiar',
    editSaved: 'Cambios guardados.',
    editNone: 'No se ha cambiado nada.',
    editChanged: 'Otra persona acaba de cambiar esta reserva. Revise los datos nuevos y, si hace falta, cámbiela otra vez.',
    editCancelled: 'Esta reserva está cancelada y ya no se puede cambiar.',
    tooSoon: 'Esa hora ya ha pasado. Elija otra.',
    tooFar: 'Todavía no aceptamos reservas con tanta antelación.',
    notes: 'Notas (opcional)',
    notesPh: 'Ej.: alergia a los frutos secos',
    noteChips: [['Alergia', 'Alergia: '], ['Trona', 'Trona'], ['Cumpleaños', 'Cumpleaños'], ['Terraza', 'Terraza']],
    lang: 'Idioma del recordatorio',
    langHelp: 'Se elige según el número de teléfono. Puede cambiarlo.',
    langNames: { es: 'Español', en: 'Inglés', fr: 'Francés', nl: 'Neerlandés', de: 'Alemán' },
    closeOpen: 'Cerrar un día u horas',
    closeTitle: 'No aceptar reservas',
    closeWhole: 'Todo el día', closeHours: 'Ciertas horas',
    closeFrom: 'Desde', closeTo: 'Hasta', closeToEnd: 'el final del día',
    closeReason: 'Motivo (opcional)', closeReasonPh: 'Ej.: fiesta privada',
    closeBtn: 'Cerrar',
    closeHasQ: function (n) { return 'En ese momento ya hay ' + n + ' ' + plural2(n, 'reserva', 'reservas') + '.'; },
    closeHasText: 'Seguirán vigentes. En ese momento no se aceptarán nuevas reservas.',
    closeYes: 'Cerrar de todos modos',
    closedOk: 'Cerrado. En ese momento no se aceptarán nuevas reservas.',
    closePast: 'No se puede cerrar un día pasado.',
    closeBadTo: 'El final debe ser posterior al inicio.',
    closeLong: 'El motivo es demasiado largo (máximo 80 caracteres).',
    bandWhole: 'Cerrado todo el día',
    bandHours: function (f, t) { return 'Cerrado ' + (t ? 'de ' + f + ' a ' + t : 'desde ' + f); },
    bandBy: function (n) { return 'Introducido por ' + n; },
    weekdayClosed: 'Este día de la semana el restaurante está cerrado.',
    reopen: 'Anular el cierre',
    reopenQ: '¿Anular el cierre?',
    reopenText: 'Se volverán a aceptar reservas en ese momento.',
    reopened: 'Cierre anulado. Se aceptan reservas de nuevo.',
    legendFree: 'Libres', legendRes: 'Reservadas', legendSeat: 'Ocupadas',
    table: 'Mesa', tableChange: 'Cambiar', tableDone: 'Listo',
    seatsN: function (n) { return n + ' ' + plural2(n, 'plaza', 'plazas'); },
    tableFree: 'Libre',
    tableNone: 'A esa hora no hay mesa libre para un grupo así. Elija las mesas usted.',
    tableManual: 'La aplicación une sola hasta 6 mesas contiguas. Para este grupo no basta: marque las mesas usted.',
    tablePickHelp: 'Marque una o varias mesas. Las plazas de las mesas unidas se suman.',
    tableNeed: 'Elija una mesa.',
    tableSmall: function (n) { return 'Las mesas marcadas solo tienen ' + n + ' ' + plural2(n, 'plaza', 'plazas') + '.'; },
    tableTaken: function (t, n, time) { return 'La mesa ' + t + ' ya está ocupada' + (n ? ': ' + n + (time ? ', ' + time : '') : '') + '. Elija otra.'; },
    tableClosed: 'Terraza cerrada',
    seat: 'Se sentó', left: 'Se fue', move: 'Mover', stillSeated: 'Sigue aquí',
    moveTitle: function (n) { return 'Mover: ' + n; },
    moveNow: function (t) { return 'Ahora: ' + t; },
    moved: 'Movido.',
    seatedSince: function (t) { return 'Sentados desde ' + t; },
    nextRes: 'Reservada',
    walkin: 'Sentar sin reserva',
    walkinName: 'Nombre (opcional)',
    walkinBtn: 'Sentar',
    walkinDone: function (t) { return 'Sentados en ' + t + '.'; },
    joinTables: 'Unir mesas',
    daySeats: 'Plazas en mesa para este día',
    daySeatsReset: 'Como de costumbre',
    tagWaiting: 'en espera', tagLeft: 'se fue',
    noName: 'Sin reserva',
    queueTitle: 'Lista de espera',
    queueAdd: 'Apuntar a alguien en espera',
    queueName: 'Nombre',
    queuePhone: 'Teléfono (opcional)',
    queueBtn: 'Apuntar',
    queueAdded: 'Apuntado en la lista de espera.',
    queueSince: function (t) { return 'espera desde ' + t; },
    queueFits: function (t) { return 'Mesa libre ' + t; },
    queueSeat: 'Sentar',
    queueRemove: 'Quitar',
    queueRemoveQ: '¿Quitar de la lista de espera?',
    queueRemoveYes: 'Sí, quitar',
    queueRemoved: 'Quitado de la lista.',
    queueFreed: function (t, n) { return 'La mesa ' + t + ' está libre. Sirve para quien espera: ' + n + '.'; },
    queueNone: 'Nadie espera.',
    comingTitle: 'Aún llegan hoy',
    comingNone: 'Hoy no hay más reservas.',
    terraceOpen: 'Terraza abierta',
    terraceClosed: 'Terraza cerrada para este día. No habrá nuevas reservas en la terraza.',
    terraceClose: 'Cerrar',
    hallName: function (h) { return h.id === 'T' ? 'Terraza' : h.name.replace(/^Salė/, 'Sala'); },
    terraceReopen: 'Abrir',
    terraceLeft: function (n) { return 'En la terraza quedan ' + n + ' ' + plural2(n, 'reserva', 'reservas') + '. ' + plural2(n, 'Pásela', 'Páselas') + ' al interior.'; },
    rain: function (mm, t) { return 'Se prevé lluvia hacia las ' + t + ' (' + mm + ' mm).'; },
    wind: function (v, t) { return 'Viento de hasta ' + v + ' km/h, hacia las ' + t + '.'; },
    weatherSource: 'Previsión: MET Norway, CC BY 4.0.',
    sitTitle: 'Cuánto tiempo se guarda la mesa',
    sitNow: function (m) { return 'Ahora la mesa se guarda ' + m + ' min por reserva.'; },
    sitFew: function (n) { return 'Registrad' + plural2(n, 'a', 'as') + ' ' + n + ' ' + plural2(n, 'visita', 'visitas') + '. La propuesta aparecerá en aproximadamente un mes, cuando haya al menos 30 visitas.'; },
    sitHave: function (n, d, m) { return 'En ' + d + ' días: ' + n + ' ' + plural2(n, 'visita', 'visitas') + '. Los clientes se quedan de media ' + m + ' min.'; },
    sitGroup: function (f, t) { return t ? (f === t ? f + ' pers.' : f + '–' + t + ' pers.') : f + ' o más pers.'; },
    sitSuggest: function (m) { return 'Se propone guardarla ' + m + ' min.'; },
    sitUse: 'Usar la propuesta',
    sitPick: 'Tiempo de mesa, min.',
    sitSave: 'Guardar',
    sitSaved: 'Tiempo de mesa cambiado.',
    sitClash: function (n) { return 'Con el nuevo tiempo, ' + n + ' ' + plural2(n, 'par de reservas se solapa', 'pares de reservas se solapan') + ' en la misma mesa. Pase una reserva de cada par a otra mesa.'; },
    sitClashLine: function (d, t, a, b) { return d + ', mesa ' + t + ': ' + a + ' y ' + b; },
    sitClashMore: function (n) { return 'y ' + n + ' más'; },
    tablePick: 'Elegir mesa',
    listTitle: 'Reservas',
    noFreeNow: 'Ahora no hay mesas libres.',
    tableUntil: function (t) { return 'hasta ' + t; },
    tableApart: 'Las mesas marcadas no están juntas.'
  };

  var RU = {
    appName: 'Luka: брони',
    tabs: { plan: 'Зал', list: 'Список', book: 'Новая', remind: 'Напомин.', more: 'Настройки' },
    tabsLabel: 'Разделы',
    today: 'Сегодня', tomorrow: 'Завтра', otherDate: 'Другая дата', back: 'Назад',
    loading: 'Загрузка…',
    network: 'Нет связи со списком. Проверьте интернет и попробуйте ещё раз.',
    error: 'Не получилось. Попробуйте ещё раз.',
    retry: 'Повторить',
    lost: 'Ответ не получен. Нажмите ещё раз: если уже сохранено, повторно не запишется.',
    stale: function (t) { return 'Нет связи. Показан последний полученный список' + (t ? ' (' + t + ')' : '') + '.'; },
    setBad: function (keys) { return 'В таблице «Nustatymai» неверные значения: ' + keys + '. Пока их не исправят, используются значения по умолчанию.'; },
    updateReady: 'Доступна новая версия приложения.',
    updateNow: 'Обновить',
    appLang: 'Язык приложения',
    appLangHelp: 'Язык сохраняется на этом телефоне.',
    joinTitle: 'Luka: брони',
    joinText: 'Введите код, который вам дал руководитель.',
    joinCode: 'Код доступа',
    joinBtn: 'Войти',
    joinBad: 'Код неверный или уже не действует. Попросите у руководителя новый.',
    joinWait: 'Слишком много попыток. Подождите 15 минут.',
    setupWhy: 'Только так телефон будет показывать уведомления о новых бронях.',
    safariTitle: 'Сначала добавьте приложение на главный экран',
    safariSteps: function (ico, w) {
      return ['На панели браузера нажмите ' + ico.share + '. Если её не видно, нажмите ' + ico.more + ', затем ' + w.share + '.',
        'В открывшемся списке нажмите ' + ico.add + ' ' + w.add + ' (возможно, придётся прокрутить вниз). Затем вверху нажмите ' + w.ok + '.',
        'Среди приложений телефона появится значок <b>Rezervacijos</b>. Откройте приложение оттуда и введите код.'];
    },
    inappTitle: 'Сначала откройте эту страницу в браузере «Safari»',
    inappText: 'Сейчас страница открыта внутри другого приложения (например, «Telegram»). Отсюда добавить приложение нельзя.',
    inappSteps: function (ico) {
      return ['Внизу экрана нажмите ' + ico.compass + '. Если его нет, нажмите ' + ico.more + ' и <b>Open in Safari</b> или <b>Open in browser</b>.',
        'В «Safari» эта страница откроется снова и покажет, что делать дальше.'];
    },
    browserText: 'Сейчас страница открыта в другом браузере. Добавить приложение можно только из «Safari».',
    chromeTitle: 'Сначала откройте эту страницу в браузере «Chrome»',
    chromeSteps: function (ico) {
      return ['Вверху справа нажмите ' + ico.dots + ' и <b>Open in Chrome</b> или <b>Open in browser</b>.',
        'В «Chrome» эта страница откроется снова и покажет, что делать дальше.'];
    },
    wordsNote: 'Названия зависят от языка телефона, значки всегда одинаковые.',
    copyHelp: function (browser, afterSteps) {
      return (afterSteps ? 'Не получается? ' : '') + 'Скопируйте ссылку и вставьте её в браузере «' + browser + '».';
    },
    copyLink: 'Скопировать ссылку',
    copyFail: 'Скопировать не удалось. Ссылка под кнопкой.',
    setupSkip: 'Продолжить здесь, без уведомлений',
    setupSkipNote: 'Код действует один раз: если ввести его здесь, для приложения понадобится новый код.',
    icoShare: 'квадрат со стрелкой вверх',
    icoMore: 'три точки',
    icoAdd: 'квадрат с плюсом',
    icoCompass: 'компас',
    install: 'Установить приложение',
    people: function (n) { return n + ' чел.'; },
    summary: function (n, p) { return n + ' ' + pluralRu(n, 'бронь', 'брони', 'броней') + ' · ' + p + ' ' + pluralRu(p, 'человек', 'человека', 'человек'); },
    empty: 'На этот день броней нет.',
    cancelledTitle: 'Отменённые',
    call: 'Позвонить',
    cancel: 'Отменить',
    cancelQ: 'Отменить бронь?',
    cancelYes: 'Да, отменить',
    no: 'Нет',
    cancelled: 'Бронь отменена. Место освободилось.',
    already: 'Эта бронь уже отменена.',
    bookTitle: 'Новая бронь',
    bookSub: 'Когда гость звонит',
    date: 'Дата', peopleQ: 'Сколько человек', more: 'Больше', time: 'Время',
    pickFirst: 'Выберите дату и число человек.',
    noTimes: 'На этот день для такой компании свободного времени нет.',
    tooBig: function (n) { return 'Для компании больше ' + n + ' человек бронь согласуется отдельно.'; },
    name: 'Имя', phone: 'Телефон', phonePh: '+34 600 000 000',
    consent: 'Гость согласен получить напоминание в WhatsApp накануне визита',
    save: 'Сохранить бронь',
    saved: 'Бронь сохранена',
    newOne: 'Новая бронь',
    seeDay: 'Открыть список дня',
    full: 'На это время мест нет. Выберите другое время.',
    closed: 'В этот день ресторан закрыт.',
    badName: 'Введите имя (минимум 2 буквы).',
    badPhone: 'Номер не распознан: выберите страну или введите номер с +.',
    country: 'Страна',
    badField: 'Проверьте поля.',
    remindTitle: 'Напоминания гостям',
    remindHelp: 'Нажмите «WhatsApp», отправьте готовое сообщение и отметьте «Отправлено».',
    remindNone: 'Сейчас напоминаний отправлять не нужно.',
    unmarkSent: 'Снять отметку',
    noLink: 'Ссылки нет: проверьте номер телефона.',
    whatsapp: 'WhatsApp',
    markSent: 'Отправлено',
    sent: 'отправлено',
    waiting: 'ожидает',
    noConsent: 'Напоминания не нужны',
    moreTitle: 'Настройки',
    you: 'Вы',
    role: { vadovas: 'руководитель', darbuotojas: 'сотрудник' },
    notif: 'Уведомления',
    notifOn: 'Включены. Этот телефон сообщит о новых и отменённых бронях.',
    notifOff: 'Выключены. Этот телефон не сообщит о новых бронях.',
    notifEnable: 'Включить уведомления',
    notifDisable: 'Выключить',
    notifTest: 'Проверить',
    notifTestSent: 'Отправлено. Уведомление должно прийти через несколько секунд.',
    notifIos: 'Уведомления работают, только если приложение добавлено на главный экран и открыто оттуда.',
    notifNo: 'Этот браузер не поддерживает уведомления.',
    notifDenied: 'Уведомления заблокированы. Включите их в настройках телефона для этого приложения.',
    notifAsk: 'Включить уведомления?',
    notifAskText: 'Телефон сообщит, когда кто-то забронирует на сайте или отменит бронь.',
    later: 'Позже',
    peopleTitle: 'Сотрудники',
    active: 'подключён',
    invited: function (until) { return 'ждёт подключения, код действует до ' + until; },
    pushOn: 'уведомления включены', pushOff: 'уведомления выключены',
    remove: 'Удалить',
    removeQ: function (n) { return 'Удалить: ' + n + '?'; },
    removeText: 'Телефон этого сотрудника перестанет показывать брони. Позже можно пригласить заново.',
    removed: 'Удалено.',
    restSwitch: 'Ресторан',
    inviteRests: 'Рестораны',
    pickRest: 'Отметьте хотя бы один ресторан.',
    restGone: 'Доступа к этому ресторану у вас больше нет. Показан другой.',
    inviteTitle: 'Пригласить сотрудника',
    inviteName: 'Имя',
    inviteRole: 'Права',
    roleStaff: 'Сотрудник',
    roleManager: 'Руководитель (может приглашать)',
    inviteBtn: 'Создать код',
    inviteCode: 'Код доступа',
    inviteUntil: function (u) { return 'Действует до ' + u + ', для одного телефона.'; },
    inviteShare: 'Отправить код',
    inviteCopied: 'Скопировано.',
    inviteText: function (code) {
      return 'Luka: брони. Откройте на телефоне ' + location.origin + location.pathname +
        ' и делайте, что покажет экран. В конце введите код ' + code + '.';
    },
    logout: 'Выйти на этом телефоне',
    version: function (app, server) { return 'Версия приложения ' + app + (server && server !== app ? ', версия сервера ' + server : '') + '.'; },
    logoutQ: 'Выйти на этом телефоне?',
    logoutText: 'Чтобы войти снова, понадобится новый код от руководителя.',
    logoutYes: 'Выйти',
    logoutSole: 'Вы единственный руководитель. После выхода никто не сможет приглашать новых людей, пока владелец таблицы Google не создаст новый код руководителя.',
    managerOnly: 'Это может только руководитель.',
    prevDay: 'Предыдущий день', nextDay: 'Следующий день',
    calTitle: 'Выберите дату',
    prevMonth: 'Предыдущий месяц', nextMonth: 'Следующий месяц',
    calClosed: 'Серые дни: ресторан закрыт.',
    months: ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'],
    monthsGen: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
    monthsShort: ['янв.', 'февр.', 'март', 'апр.', 'май', 'июнь', 'июль', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'],
    wd: ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'],
    wdShort: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
    dateFmt: function (w, y, m, d) { return w + ', ' + d + ' ' + m + (y ? ' ' + y + ' г.' : ''); },
    calYear: function (y, month) { return month + ' ' + y; },
    minShort: function (n) { return n + ' мин.'; },
    searchPh: 'Поиск по имени или телефону',
    searchLabel: 'Поиск',
    searchNone: 'Ничего не найдено.',
    searchMore: 'Показано 30 броней. Уточните поиск.',
    arrived: 'Пришли', noShow: 'Не пришли', unmark: 'Снять отметку',
    tagArrived: 'пришли', tagNoShow: 'не пришли',
    marks: function (a, n) { return [a ? 'пришли ' + a : '', n ? 'не пришли ' + n : ''].filter(Boolean).join(' · '); },
    future: 'Приход можно отмечать только в день брони или позже.',
    edit: 'Изменить',
    editTitle: 'Изменить бронь',
    saveEdit: 'Сохранить изменения',
    editBack: 'Назад без изменений',
    editSaved: 'Изменения сохранены.',
    editNone: 'Ничего не изменено.',
    editChanged: 'Эту бронь только что изменил другой человек. Проверьте новые данные и при необходимости измените ещё раз.',
    editCancelled: 'Эта бронь отменена, изменить её уже нельзя.',
    tooSoon: 'Это время уже прошло. Выберите другое.',
    tooFar: 'Так далеко вперёд бронь пока не принимается.',
    notes: 'Заметки (необязательно)',
    notesPh: 'Напр., аллергия на орехи',
    noteChips: [['Аллергия', 'Аллергия: '], ['Детский стул', 'Детский стул'], ['День рождения', 'День рождения'], ['Терраса', 'Терраса']],
    lang: 'Язык напоминания',
    langHelp: 'Выбирается по номеру телефона. Можно изменить.',
    langNames: { es: 'Испанский', en: 'Английский', fr: 'Французский', nl: 'Нидерландский', de: 'Немецкий' },
    closeOpen: 'Закрыть день или часы',
    closeTitle: 'Не принимать брони',
    closeWhole: 'Весь день', closeHours: 'Определённые часы',
    closeFrom: 'С', closeTo: 'До', closeToEnd: 'конца дня',
    closeReason: 'Причина (необязательно)', closeReasonPh: 'Напр., закрытое мероприятие',
    closeBtn: 'Закрыть',
    closeHasQ: function (n) { return 'В это время уже есть ' + n + ' ' + pluralRu(n, 'бронь', 'брони', 'броней') + '.'; },
    closeHasText: 'Они сохранятся. Новые брони на это время приниматься не будут.',
    closeYes: 'Всё равно закрыть',
    closedOk: 'Закрыто. Новые брони на это время приниматься не будут.',
    closePast: 'Прошедший день закрыть нельзя.',
    closeBadTo: 'Конец должен быть позже начала.',
    closeLong: 'Причина слишком длинная (максимум 80 знаков).',
    bandWhole: 'Закрыто весь день',
    bandHours: function (f, t) { return 'Закрыто ' + (t ? f + '–' + t : 'с ' + f); },
    bandBy: function (n) { return 'Внесено: ' + n; },
    weekdayClosed: 'В этот день недели ресторан закрыт.',
    reopen: 'Отменить закрытие',
    reopenQ: 'Отменить закрытие?',
    reopenText: 'Брони на это время снова будут приниматься.',
    reopened: 'Закрытие отменено. Брони снова принимаются.',
    legendFree: 'Свободны', legendRes: 'Забронированы', legendSeat: 'Заняты',
    table: 'Стол', tableChange: 'Изменить', tableDone: 'Готово',
    seatsN: function (n) { return n + ' ' + pluralRu(n, 'место', 'места', 'мест'); },
    tableFree: 'Свободен',
    tableNone: 'На это время свободного стола для такой компании нет. Выберите столы сами.',
    tableManual: 'Приложение само объединяет до 6 столов, стоящих рядом. Для этой компании этого мало: отметьте столы сами.',
    tablePickHelp: 'Отметьте один или несколько столов. Места объединённых столов суммируются.',
    tableNeed: 'Выберите стол.',
    tableSmall: function (n) { return 'В отмеченных столах только ' + n + ' ' + pluralRu(n, 'место', 'места', 'мест') + '.'; },
    tableTaken: function (t, n, time) { return 'Стол ' + t + ' уже занят' + (n ? ': ' + n + (time ? ', ' + time : '') : '') + '. Выберите другой.'; },
    tableClosed: 'Терраса закрыта',
    seat: 'Сели', left: 'Ушли', move: 'Пересадить', stillSeated: 'Ещё сидят',
    moveTitle: function (n) { return 'Пересадить: ' + n; },
    moveNow: function (t) { return 'Сейчас: ' + t; },
    moved: 'Пересажено.',
    seatedSince: function (t) { return 'Сидят с ' + t; },
    nextRes: 'Забронирован',
    walkin: 'Посадить без брони',
    walkinName: 'Имя (необязательно)',
    walkinBtn: 'Посадить',
    walkinDone: function (t) { return 'Посажены за ' + t + '.'; },
    joinTables: 'Объединить столы',
    daySeats: 'Мест за столами на этот день',
    daySeatsReset: 'Как обычно',
    tagWaiting: 'ждёт', tagLeft: 'ушли',
    noName: 'Без брони',
    queueTitle: 'Ждут места',
    queueAdd: 'Записать ожидающего',
    queueName: 'Имя',
    queuePhone: 'Телефон (необязательно)',
    queueBtn: 'Записать',
    queueAdded: 'Записано в список ожидания.',
    queueSince: function (t) { return 'ждут с ' + t; },
    queueFits: function (t) { return 'Свободен стол ' + t; },
    queueSeat: 'Посадить',
    queueRemove: 'Вычеркнуть',
    queueRemoveQ: 'Вычеркнуть из списка ожидания?',
    queueRemoveYes: 'Да, вычеркнуть',
    queueRemoved: 'Вычеркнуто из списка.',
    queueFreed: function (t, n) { return 'Стол ' + t + ' свободен. Подходит ожидающим: ' + n + '.'; },
    queueNone: 'Никто не ждёт.',
    comingTitle: 'Ещё придут сегодня',
    comingNone: 'Сегодня больше броней нет.',
    terraceOpen: 'Терраса открыта',
    terraceClosed: 'Терраса на этот день закрыта. Новых броней на террасе не будет.',
    terraceClose: 'Закрыть',
    hallName: function (h) { return h.id === 'T' ? 'Терраса' : h.name.replace(/^Salė/, 'Зал'); },
    terraceReopen: 'Открыть',
    terraceLeft: function (n) { return 'На террасе ещё ' + n + ' ' + pluralRu(n, 'бронь', 'брони', 'броней') + '. Перенесите ' + pluralRu(n, 'её', 'их', 'их') + ' внутрь.'; },
    rain: function (mm, t) { return 'Ожидается дождь около ' + t + ' (' + mm + ' мм).'; },
    wind: function (v, t) { return 'Ветер до ' + v + ' км/ч, около ' + t + '.'; },
    weatherSource: 'Прогноз: MET Norway, CC BY 4.0.',
    sitTitle: 'Сколько времени стол держится за бронью',
    sitNow: function (m) { return 'Сейчас стол держится за одной бронью ' + m + ' мин.'; },
    sitFew: function (n) { return 'Набрано ' + n + ' ' + pluralRu(n, 'визит', 'визита', 'визитов') + '. Предложение появится примерно через месяц, когда будет не менее 30 визитов.'; },
    sitHave: function (n, d, m) { return 'За ' + d + ' дн. ' + n + ' ' + pluralRu(n, 'визит', 'визита', 'визитов') + '. Гости сидят в среднем ' + m + ' мин.'; },
    sitGroup: function (f, t) { return t ? (f === t ? f + ' чел.' : f + '–' + t + ' чел.') : f + ' и более чел.'; },
    sitSuggest: function (m) { return 'Предлагается держать ' + m + ' мин.'; },
    sitUse: 'Принять предложение',
    sitPick: 'Время за столом, мин.',
    sitSave: 'Сохранить',
    sitSaved: 'Время за столом изменено.',
    sitClash: function (n) { return 'С новым временем за одним столом пересекаются ' + n + ' ' + pluralRu(n, 'пара броней', 'пары броней', 'пар броней') + '. Пересадите одну бронь из каждой пары за другой стол.'; },
    sitClashLine: function (d, t, a, b) { return d + ', стол ' + t + ': ' + a + ' и ' + b; },
    sitClashMore: function (n) { return 'и ещё ' + n; },
    tablePick: 'Выбрать стол',
    listTitle: 'Брони',
    noFreeNow: 'Свободных столов сейчас нет.',
    tableUntil: function (t) { return 'до ' + t; },
    tableApart: 'Отмеченные столы стоят не рядом.'
  };

  var EN = {
    appName: 'Luka bookings',
    tabs: { plan: 'Floor', list: 'List', book: 'New', remind: 'Reminders', more: 'Settings' },
    tabsLabel: 'Sections',
    today: 'Today', tomorrow: 'Tomorrow', otherDate: 'Other date', back: 'Back',
    loading: 'Loading…',
    network: 'No connection to the list. Check the internet and try again.',
    error: 'That did not work. Try again.',
    retry: 'Try again',
    lost: 'No reply received. Tap again: if it was already saved, it will not be saved twice.',
    stale: function (t) { return 'No connection. Showing the last list received' + (t ? ' (' + t + ')' : '') + '.'; },
    setBad: function (keys) { return 'The sheet «Nustatymai» has invalid values: ' + keys + '. Until they are fixed, the defaults are used.'; },
    updateReady: 'A new version of the app is available.',
    updateNow: 'Update',
    appLang: 'App language',
    appLangHelp: 'The language is saved on this phone.',
    joinTitle: 'Luka bookings',
    joinText: 'Enter the code your manager gave you.',
    joinCode: 'Access code',
    joinBtn: 'Sign in',
    joinBad: 'The code is invalid or has expired. Ask your manager for a new one.',
    joinWait: 'Too many attempts. Wait 15 minutes.',
    setupWhy: 'Only then will the phone show alerts about new bookings.',
    safariTitle: 'First add the app to the Home Screen',
    safariSteps: function (ico, w) {
      return ['In the browser bar tap ' + ico.share + '. If you do not see it, tap ' + ico.more + ' and then ' + w.share + '.',
        'In the list that opens tap ' + ico.add + ' ' + w.add + ' (you may need to scroll down). Then tap ' + w.ok + ' at the top.',
        'The <b>Rezervacijos</b> icon will appear among the apps on your phone. Open the app from there and enter the code.'];
    },
    inappTitle: 'First open this page in the «Safari» browser',
    inappText: 'The page is now open inside another app (for example, «Telegram»). The app cannot be added from here.',
    inappSteps: function (ico) {
      return ['At the bottom of the screen tap ' + ico.compass + '. If it is not there, tap ' + ico.more + ' and <b>Open in Safari</b> or <b>Open in browser</b>.',
        'This page will open again in «Safari» and show you what to do next.'];
    },
    browserText: 'The page is now open in another browser. The app can only be added from «Safari».',
    chromeTitle: 'First open this page in the «Chrome» browser',
    chromeSteps: function (ico) {
      return ['At the top right tap ' + ico.dots + ' and <b>Open in Chrome</b> or <b>Open in browser</b>.',
        'This page will open again in «Chrome» and show you what to do next.'];
    },
    wordsNote: 'The names depend on the phone language; the icons are always the same.',
    copyHelp: function (browser, afterSteps) {
      return (afterSteps ? 'Not working? ' : '') + 'Copy the link and paste it into the «' + browser + '» browser.';
    },
    copyLink: 'Copy link',
    copyFail: 'Could not copy. The link is below the button.',
    setupSkip: 'Continue here, without alerts',
    setupSkipNote: 'The code works only once: if you enter it here, the app will need a new code.',
    icoShare: 'square with an arrow pointing up',
    icoMore: 'three dots',
    icoAdd: 'square with a plus',
    icoCompass: 'compass',
    install: 'Install the app',
    people: function (n) { return n + ' ppl'; },
    summary: function (n, p) { return n + ' ' + plural2(n, 'booking', 'bookings') + ' · ' + p + ' ' + plural2(p, 'guest', 'guests'); },
    empty: 'No bookings for this day.',
    cancelledTitle: 'Cancelled',
    call: 'Call',
    cancel: 'Cancel',
    cancelQ: 'Cancel the booking?',
    cancelYes: 'Yes, cancel',
    no: 'No',
    cancelled: 'Booking cancelled. The place is free again.',
    already: 'This booking is already cancelled.',
    bookTitle: 'New booking',
    bookSub: 'When a guest calls',
    date: 'Date', peopleQ: 'How many guests?', more: 'More', time: 'Time',
    pickFirst: 'Choose the date and the number of guests.',
    noTimes: 'No free times left for a group this size on that day.',
    tooBig: function (n) { return 'Groups of more than ' + n + ' are arranged separately.'; },
    name: 'Name', phone: 'Phone', phonePh: '+34 600 000 000',
    consent: 'The guest agrees to a WhatsApp reminder the day before',
    save: 'Save booking',
    saved: 'Booking saved',
    newOne: 'New booking',
    seeDay: 'See the day list',
    full: 'No room at that time. Choose another time.',
    closed: 'The restaurant is closed that day.',
    badName: 'Enter the name (at least 2 letters).',
    badPhone: 'Number not recognised: choose the country or write the number with +.',
    country: 'Country',
    badField: 'Check the fields.',
    remindTitle: 'Guest reminders',
    remindHelp: 'Tap «WhatsApp», send the prepared message and mark «Sent».',
    remindNone: 'No reminders to send right now.',
    unmarkSent: 'Remove mark',
    noLink: 'No link: check the phone number.',
    whatsapp: 'WhatsApp',
    markSent: 'Sent',
    sent: 'sent',
    waiting: 'pending',
    noConsent: 'Does not want reminders',
    moreTitle: 'Settings',
    you: 'You',
    role: { vadovas: 'manager', darbuotojas: 'staff' },
    notif: 'Notifications',
    notifOn: 'On. This phone will alert you about new and cancelled bookings.',
    notifOff: 'Off. This phone will not alert you about new bookings.',
    notifEnable: 'Turn on notifications',
    notifDisable: 'Turn off',
    notifTest: 'Test',
    notifTestSent: 'Sent. The notification should arrive in a few seconds.',
    notifIos: 'Notifications only work if the app is added to the Home Screen and opened from there.',
    notifNo: 'This browser does not support notifications.',
    notifDenied: 'Notifications are blocked. Turn them on for this app in the phone settings.',
    notifAsk: 'Turn on notifications?',
    notifAskText: 'The phone will alert you when someone books on the website or cancels a booking.',
    later: 'Later',
    peopleTitle: 'Staff',
    active: 'connected',
    invited: function (until) { return 'not connected yet, the code is valid until ' + until; },
    pushOn: 'alerts on', pushOff: 'alerts off',
    remove: 'Remove',
    removeQ: function (n) { return 'Remove ' + n + '?'; },
    removeText: 'This person\'s phone will no longer see bookings. You can invite them again later.',
    removed: 'Removed.',
    restSwitch: 'Restaurant',
    inviteRests: 'Restaurants',
    pickRest: 'Tick at least one restaurant.',
    restGone: 'You no longer have access to this restaurant. Showing another one.',
    inviteTitle: 'Invite a person',
    inviteName: 'Name',
    inviteRole: 'Permissions',
    roleStaff: 'Staff',
    roleManager: 'Manager (can invite)',
    inviteBtn: 'Create code',
    inviteCode: 'Access code',
    inviteUntil: function (u) { return 'Valid until ' + u + ', for one phone only.'; },
    inviteShare: 'Send the code',
    inviteCopied: 'Copied.',
    inviteText: function (code) {
      return 'Luka bookings. On your phone open ' + location.origin + location.pathname +
        ' and follow what the screen shows. At the end enter the code ' + code + '.';
    },
    logout: 'Sign out on this phone',
    version: function (app, server) { return 'App version ' + app + (server && server !== app ? ', server version ' + server : '') + '.'; },
    logoutQ: 'Sign out on this phone?',
    logoutText: 'To sign in again you will need a new code from your manager.',
    logoutYes: 'Sign out',
    logoutSole: 'You are the only manager. If you sign out, nobody can invite new people until the owner of the Google sheet creates a new manager code.',
    managerOnly: 'Only a manager can do this.',
    prevDay: 'Previous day', nextDay: 'Next day',
    calTitle: 'Choose the date',
    prevMonth: 'Previous month', nextMonth: 'Next month',
    calClosed: 'Grey days: the restaurant is closed.',
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    monthsGen: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    monthsShort: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    wd: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    wdShort: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
    dateFmt: function (w, y, m, d) { return w + ', ' + d + ' ' + m + (y ? ' ' + y : ''); },
    calYear: function (y, month) { return month + ' ' + y; },
    minShort: function (n) { return n + ' min'; },
    searchPh: 'Search by name or phone',
    searchLabel: 'Search',
    searchNone: 'Nothing found.',
    searchMore: 'Showing 30 bookings. Narrow the search.',
    arrived: 'Arrived', noShow: 'No-show', unmark: 'Remove mark',
    tagArrived: 'arrived', tagNoShow: 'no-show',
    marks: function (a, n) { return [a ? 'arrived ' + a : '', n ? 'no-show ' + n : ''].filter(Boolean).join(' · '); },
    future: 'Arrival can only be marked on the day of the booking or later.',
    edit: 'Change',
    editTitle: 'Change booking',
    saveEdit: 'Save changes',
    editBack: 'Go back without changes',
    editSaved: 'Changes saved.',
    editNone: 'Nothing was changed.',
    editChanged: 'Someone else has just changed this booking. Check the new details and change it again if needed.',
    editCancelled: 'This booking is cancelled and can no longer be changed.',
    tooSoon: 'That time has already passed. Choose another.',
    tooFar: 'We do not take bookings that far ahead yet.',
    notes: 'Notes (optional)',
    notesPh: 'E.g. nut allergy',
    noteChips: [['Allergy', 'Allergy: '], ['High chair', 'High chair'], ['Birthday', 'Birthday'], ['Terrace', 'Terrace']],
    lang: 'Reminder language',
    langHelp: 'Chosen from the phone number. You can change it.',
    langNames: { es: 'Spanish', en: 'English', fr: 'French', nl: 'Dutch', de: 'German' },
    closeOpen: 'Close a day or hours',
    closeTitle: 'Stop taking bookings',
    closeWhole: 'Whole day', closeHours: 'Certain hours',
    closeFrom: 'From', closeTo: 'To', closeToEnd: 'end of the day',
    closeReason: 'Reason (optional)', closeReasonPh: 'E.g. private party',
    closeBtn: 'Close',
    closeHasQ: function (n) { return 'There ' + plural2(n, 'is', 'are') + ' already ' + n + ' ' + plural2(n, 'booking', 'bookings') + ' at that time.'; },
    closeHasText: 'They stay valid. No new bookings will be taken at that time.',
    closeYes: 'Close anyway',
    closedOk: 'Closed. No new bookings will be taken at that time.',
    closePast: 'A past day cannot be closed.',
    closeBadTo: 'The end must be later than the start.',
    closeLong: 'The reason is too long (80 characters at most).',
    bandWhole: 'Closed all day',
    bandHours: function (f, t) { return 'Closed ' + (t ? f + '–' + t : 'from ' + f); },
    bandBy: function (n) { return 'Entered by ' + n; },
    weekdayClosed: 'The restaurant is closed on this day of the week.',
    reopen: 'Cancel the closure',
    reopenQ: 'Cancel the closure?',
    reopenText: 'Bookings will be taken again at that time.',
    reopened: 'Closure cancelled. Bookings are taken again.',
    legendFree: 'Free', legendRes: 'Booked', legendSeat: 'Seated',
    table: 'Table', tableChange: 'Change', tableDone: 'Done',
    seatsN: function (n) { return n + ' ' + plural2(n, 'seat', 'seats'); },
    tableFree: 'Free',
    tableNone: 'No free table for a group this size at that time. Choose the tables yourself.',
    tableManual: 'The app joins up to 6 neighbouring tables by itself. That is not enough for this group: tick the tables yourself.',
    tablePickHelp: 'Tick one or more tables. The seats of joined tables add up.',
    tableNeed: 'Choose a table.',
    tableSmall: function (n) { return 'The ticked tables have only ' + n + ' ' + plural2(n, 'seat', 'seats') + '.'; },
    tableTaken: function (t, n, time) { return 'Table ' + t + ' is already taken' + (n ? ': ' + n + (time ? ', ' + time : '') : '') + '. Choose another.'; },
    tableClosed: 'Terrace closed',
    seat: 'Seated', left: 'Left', move: 'Move', stillSeated: 'Still here',
    moveTitle: function (n) { return 'Move: ' + n; },
    moveNow: function (t) { return 'Now: ' + t; },
    moved: 'Moved.',
    seatedSince: function (t) { return 'Seated since ' + t; },
    nextRes: 'Booked',
    walkin: 'Seat without booking',
    walkinName: 'Name (optional)',
    walkinBtn: 'Seat',
    walkinDone: function (t) { return 'Seated at ' + t + '.'; },
    joinTables: 'Join tables',
    daySeats: 'Table seats for this day',
    daySeatsReset: 'As usual',
    tagWaiting: 'waiting', tagLeft: 'left',
    noName: 'No booking',
    queueTitle: 'Waiting list',
    queueAdd: 'Add someone to the waiting list',
    queueName: 'Name',
    queuePhone: 'Phone (optional)',
    queueBtn: 'Add',
    queueAdded: 'Added to the waiting list.',
    queueSince: function (t) { return 'waiting since ' + t; },
    queueFits: function (t) { return 'Free table ' + t; },
    queueSeat: 'Seat',
    queueRemove: 'Remove',
    queueRemoveQ: 'Remove from the waiting list?',
    queueRemoveYes: 'Yes, remove',
    queueRemoved: 'Removed from the list.',
    queueFreed: function (t, n) { return 'Table ' + t + ' is free. It fits someone waiting: ' + n + '.'; },
    queueNone: 'Nobody is waiting.',
    comingTitle: 'Still coming today',
    comingNone: 'No more bookings today.',
    terraceOpen: 'Terrace open',
    terraceClosed: 'Terrace closed for this day. No new terrace bookings.',
    terraceClose: 'Close',
    hallName: function (h) { return h.id === 'T' ? 'Terrace' : h.name.replace(/^Salė/, 'Room'); },
    terraceReopen: 'Open',
    terraceLeft: function (n) { return n + ' ' + plural2(n, 'booking is', 'bookings are') + ' still on the terrace. Move ' + plural2(n, 'it', 'them') + ' inside.'; },
    rain: function (mm, t) { return 'Rain expected around ' + t + ' (' + mm + ' mm).'; },
    wind: function (v, t) { return 'Wind up to ' + v + ' km/h around ' + t + '.'; },
    weatherSource: 'Forecast: MET Norway, CC BY 4.0.',
    sitTitle: 'How long a table is held',
    sitNow: function (m) { return 'A table is now held for ' + m + ' min per booking.'; },
    sitFew: function (n) { return n + ' ' + plural2(n, 'visit', 'visits') + ' recorded. A suggestion will appear in about a month, once there are at least 30 visits.'; },
    sitHave: function (n, d, m) { return 'In ' + d + ' days: ' + n + ' ' + plural2(n, 'visit', 'visits') + '. Guests stay ' + m + ' min on average.'; },
    sitGroup: function (f, t) { return t ? (f === t ? f + ' ppl' : f + '–' + t + ' ppl') : f + ' or more ppl'; },
    sitSuggest: function (m) { return 'Suggested: hold it for ' + m + ' min.'; },
    sitUse: 'Use the suggestion',
    sitPick: 'Table time, min',
    sitSave: 'Save',
    sitSaved: 'Table time changed.',
    sitClash: function (n) { return 'With the new time, ' + n + ' ' + plural2(n, 'pair of bookings overlaps', 'pairs of bookings overlap') + ' at the same table. Move one booking of each pair to another table.'; },
    sitClashLine: function (d, t, a, b) { return d + ', table ' + t + ': ' + a + ' and ' + b; },
    sitClashMore: function (n) { return 'and ' + n + ' more'; },
    tablePick: 'Choose table',
    listTitle: 'Bookings',
    noFreeNow: 'No free tables right now.',
    tableUntil: function (t) { return 'until ' + t; },
    tableApart: 'The ticked tables are not next to each other.'
  };

  var DICTS = { lt: LT, es: ES, en: EN, ru: RU };
  var LANG_STORE = 'luka-lang';
  function readLang() {
    var l = null;
    try { l = localStorage.getItem(LANG_STORE); } catch (err) { console.warn('lang read: ' + err); }
    return Object.prototype.hasOwnProperty.call(DICTS, l) ? l : 'lt';
  }
  var curLang = readLang();
  var T = DICTS[curLang];
  // Shown on the switch itself, each in its own language.
  var LANG_BUTTONS = [['lt', 'Lietuvių'], ['es', 'Español'], ['en', 'English'], ['ru', 'Русский']];
  // </dictionaries>

  var LANGS = ['es', 'en', 'fr', 'nl', 'de'];
  var MANAGER = 'vadovas';
  var HOLDS = ['patvirtinta', 'atvyko'];

  var ICONS = {
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>',
    remind: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8.5 8.5 0 0 1-12.6 7.4L3 21l1.6-5.2A8.5 8.5 0 1 1 21 12z"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    search: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    cal: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
    left: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    right: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
    plan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2.5"/><rect x="6.5" y="6.5" width="4" height="4" rx="1"/><rect x="13.5" y="6.5" width="4" height="4" rx="1"/><circle cx="8.5" cy="15.5" r="2"/><path d="M14 15.5h3.5"/></svg>',
    phone: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h3.5l1.8 4.5-2.3 1.4a11 11 0 0 0 6.1 6.1l1.4-2.3 4.5 1.8V19a1.5 1.5 0 0 1-1.6 1.5A16.5 16.5 0 0 1 3.5 5.6 1.5 1.5 0 0 1 5 4z"/></svg>',
    plus: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>'
  };

  var app = document.getElementById('app');
  var state = {
    key: localStorage.getItem(KEY_STORE),
    rest: localStorage.getItem(REST_STORE) || '',
    start: null,
    tab: 'list',
    hall: null, // floor plan: id of the hall shown
    date: null,
    day: null,
    open: null, // id of the reservation whose buttons are shown
    book: null,
    edit: null, // booking form for changing an existing reservation (shown in the list tab)
    q: '', // search text in the list tab
    found: null,
    cal: null, // open calendar sheet: { mode: 'list' | 'form', month: 'YYYY-MM' }
    reminders: null,
    people: null,
    invite: null,
    error: '',
    busy: false,
    showSetup: true,
    installPrompt: null,
    pick: null,
    weather: {},
    stats: null,
    queueForm: null
  };

  // ---------- helpers ----------

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function addDays(date, n) {
    var d = new Date(date + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function weekday(date) { return new Date(date + 'T12:00:00Z').getUTCDay(); }
  // 'Penktadienis, lapkričio 28 d.' / 'Viernes, 28 de noviembre' / 'Пятница, 28 ноября' (+ the year when it is not this year)
  // A real calendar day in YYYY-MM-DD (a link may carry 2026-13-45).
  function realDate(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
    var d = new Date(s + 'T12:00:00Z');
    return !isNaN(d) && d.toISOString().slice(0, 10) === s;
  }

  function dateLong(date) {
    var w = T.wd[weekday(date)];
    var y = date.slice(0, 4);
    return T.dateFmt(w.charAt(0).toUpperCase() + w.slice(1), state.start && y !== state.start.today.slice(0, 4) ? y : '',
      T.monthsGen[Number(date.slice(5, 7)) - 1], Number(date.slice(8)));
  }
  function dateChip(date) {
    var today = state.start.today;
    if (date === today) return T.today;
    if (date === addDays(today, 1)) return T.tomorrow;
    return T.wdShort[weekday(date)] + ', ' + T.monthsShort[Number(date.slice(5, 7)) - 1] + ' ' + Number(date.slice(8));
  }
  function holds(r) { return HOLDS.indexOf(r.status) !== -1; }
  // Halls and tables of this restaurant, or null when it has no floor plan.
  function halls() { return (state.start && state.start.layout) || null; }
  function isManager() { return state.start.me.role === MANAGER; }
  function several() { return state.start.restaurants.length > 1; }
  function restName(id) {
    var x = state.start.restaurants.filter(function (r) { return r.id === id; })[0];
    return x ? x.shortName : id;
  }
  // With the switcher on screen the restaurant name under the title would repeat it.
  function restSub() { return several() ? '' : state.start.restaurantName; }
  function dayClosed(date) {
    return state.start.closedWeekdays.indexOf(weekday(date)) !== -1 || state.start.closedDays.indexOf(date) !== -1;
  }
  // The country next to the phone field, for a number typed without "+". Same codes as
  // PHONE_COUNTRIES in logika.js, where the number is checked.
  var COUNTRIES = [['34', 'ES'], ['44', 'GB'], ['49', 'DE'], ['31', 'NL'], ['32', 'BE'], ['33', 'FR'], ['353', 'IE'],
    ['39', 'IT'], ['351', 'PT'], ['41', 'CH'], ['43', 'AT'], ['46', 'SE'], ['47', 'NO'], ['45', 'DK'], ['358', 'FI'],
    ['48', 'PL'], ['370', 'LT'], ['380', 'UA'], ['7', 'RU'], ['1', 'US']];
  // The longest code from the list at the start of the digits, or ''.
  function phoneCode(digits) {
    for (var n = 3; n >= 1; n--) {
      for (var i = 0; i < COUNTRIES.length; i++) if (COUNTRIES[i][0] === digits.slice(0, n)) return COUNTRIES[i][0];
    }
    return '';
  }
  // The country code inside a number typed with "+" or "00" ('' when not in the list), or null without one.
  function typedCode(raw) {
    var s = String(raw || '').trim(), digits = s.replace(/\D/g, '');
    if (s.charAt(0) === '+') return phoneCode(digits);
    return digits.indexOf('00') === 0 ? phoneCode(digits.slice(2)) : null;
  }
  function ccSelect(cc, attrs) {
    return '<select name="cc" aria-label="' + esc(T.country) + '"' + (attrs || '') + '>' + COUNTRIES.map(function (c) {
      return '<option value="' + c[0] + '"' + (c[0] === cc ? ' selected' : '') + '>' + c[1] + ' +' + c[0] + '</option>';
    }).join('') + '</select>';
  }
  // "+44…" typed: the country next to the number follows it. Returns the country picked.
  function syncCc(input) {
    var sel = input.parentNode.querySelector('select[name=cc]');
    var code = typedCode(input.value);
    if (code && sel && sel.value !== code) sel.value = code;
    return sel ? sel.value : '34';
  }
  // Phones are stored without spaces (+34600111201); show them in groups of three.
  function showPhone(p) {
    var s = String(p || ''), code = /^\+\d{8,15}$/.test(s) ? phoneCode(s.slice(1)) : '';
    return code ? '+' + code + ' ' + s.slice(code.length + 1).replace(/(\d{3})(?=\d{2})/g, '$1 ') : s;
  }
  // Same rule as guessLang in logika.js: the reminder language follows the number's country.
  function guessLang(phone, cc) {
    if (String(phone || '').replace(/\D/g, '').length < 8) return '';
    var code = typedCode(phone);
    if (code === null) code = cc || '34';
    return code === '34' ? 'es' : code === '33' ? 'fr' : code === '31' || code === '32' ? 'nl' :
      code === '49' || code === '43' || code === '41' ? 'de' : 'en';
  }
  function isIos() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  // Where the page is open. Inside another app (Telegram, Instagram) the phone's own
  // "add to home screen" is missing, so the person has to get to the real browser first.
  function browserKind() {
    var ua = navigator.userAgent;
    if (isIos()) {
      if (/FBAN|FBAV|Instagram|Line\/|LinkedInApp|Telegram|WhatsApp|Snapchat|TikTok|musical_ly|MicroMessenger/.test(ua)) return 'ios-inapp';
      if (/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA\/|DuckDuckGo|YaBrowser/.test(ua)) return 'ios-browser';
      return /Safari\//.test(ua) ? 'ios-safari' : 'ios-inapp';
    }
    if (/Android/.test(ua) && /; wv\)/.test(ua)) return 'android-inapp';
    return 'other';
  }
  // Menu names as the iPhone shows them in its own language; English when we are not sure.
  var IOS_WORDS = {
    en: { share: 'Share', add: 'Add to Home Screen', ok: 'Add' },
    es: { share: 'Compartir', add: 'Añadir a pantalla de inicio', ok: 'Añadir' },
    ru: { share: 'Поделиться', add: 'На экран «Домой»', ok: 'Добавить' }
  };
  function phoneLang() {
    var l = (navigator.language || '').toLowerCase();
    if (l === 'es' || l === 'es-es') return 'es';
    var two = l.slice(0, 2);
    return two === 'ru' || two === 'en' ? two : '';
  }
  // A phone button drawn the way it looks on the screen, inline in a sentence.
  function icon(name, label) {
    var paths = {
      share: '<path d="M12 15V3M8 7l4-4 4 4M7 11H6a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/>',
      add: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/>',
      compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
      more: '<g fill="currentColor" stroke="none"><circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/></g>',
      dots: '<g fill="currentColor" stroke="none"><circle cx="12" cy="6" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="18" r="1.6"/></g>'
    };
    return '<span class="ico" role="img" aria-label="' + esc(label) + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths[name] + '</svg></span>';
  }
  function standalone() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  }
  function pushSupported() {
    return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  }

  var toastTimer;
  function toast(text) {
    var el = document.getElementById('toast');
    el.textContent = text;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 3200);
  }

  // The server may wait up to 20 s for its lock; after this long the app stops waiting.
  var CALL_WAIT = 30000;
  function call(op, data) {
    var body = Object.assign({ op: op, k: state.key }, state.rest ? { r: state.rest } : {}, data || {});
    var stop = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = stop ? setTimeout(function () { stop.abort(); }, CALL_WAIT) : null;
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body),
      signal: stop ? stop.signal : undefined })
      .then(function (r) { return r.json(); })
      .catch(function () { return { ok: false, reason: 'network' }; })
      .then(function (res) {
        clearTimeout(timer);
        if (!res.ok && res.reason === 'auth' && op !== 'join') {
          forget();
          renderJoin();
        }
        // Access to this restaurant was taken away: start again with one this phone may see.
        if (!res.ok && res.reason === 'rest' && op !== 'start') {
          setRest('');
          toast(T.restGone);
          boot();
        }
        return res;
      });
  }

  // A booking, walk-in or queue entry sent again after a lost answer carries the same request id,
  // so the server saves it once. Changed details make a new request.
  var pending = {};
  function newReqId() {
    var b = new Uint8Array(12);
    crypto.getRandomValues(b);
    return Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  }
  function sendOnce(op, data) {
    var key = JSON.stringify([state.rest, data]);
    var p = pending[op];
    if (!p || p.key !== key) p = pending[op] = { key: key, id: newReqId() };
    return call(op, Object.assign({ reqId: p.id }, data)).then(function (res) {
      if (res.reason === 'network') res.lost = true;
      else if (pending[op] === p) delete pending[op];
      return res;
    });
  }

  function setRest(id) {
    state.rest = id || '';
    if (id) localStorage.setItem(REST_STORE, id);
    else localStorage.removeItem(REST_STORE);
  }

  function forget() {
    state.key = null;
    state.start = null;
    setRest('');
    localStorage.removeItem(KEY_STORE);
    localStorage.removeItem(OFFLINE_STORE);
    saveSwConfig({ key: null });
  }

  // ---------- without internet ----------
  // The phone keeps the last start answer and the last two day lists it got, so a phone that
  // loses the connection (or is opened without one) still shows the day, marked as not fresh.
  // Logging out removes them.

  function offlineRead() {
    try { return JSON.parse(localStorage.getItem(OFFLINE_STORE) || 'null'); } catch (err) { console.warn('offline read: ' + err); return null; }
  }
  function offlineWrite(o) {
    try { localStorage.setItem(OFFLINE_STORE, JSON.stringify(o)); } catch (err) { console.warn('offline save: ' + err); }
  }
  function clockNow() {
    var d = new Date();
    return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }
  function offlineSaveStart(res) {
    var o = offlineRead();
    offlineWrite({ start: res, days: o && o.start && o.start.rest === res.rest ? o.days || [] : [] });
  }
  function offlineSaveDay(res) {
    var o = offlineRead();
    if (!o || !o.start || o.start.rest !== state.rest) return;
    o.days = [res].concat((o.days || []).filter(function (x) { return x.date !== res.date; })).slice(0, 2);
    offlineWrite(o);
  }
  function offlineStart() {
    var o = offlineRead();
    return o && o.start && (!state.rest || o.start.rest === state.rest) ? o.start : null;
  }
  function offlineDay(date) {
    var o = offlineRead();
    return o && o.start && o.start.rest === state.rest ? (o.days || []).filter(function (x) { return x.date === date; })[0] || null : null;
  }

  // The service worker can't read localStorage: it gets the address and key from Cache Storage.
  var SW_CONFIG = new URL('luka-config', location.href).href;
  function readSwConfig() {
    if (!('caches' in window)) return Promise.resolve({});
    return caches.open('luka-config').then(function (c) { return c.match(SW_CONFIG); })
      .then(function (r) { return r ? r.json() : {}; })
      .catch(function () { return {}; });
  }
  function saveSwConfig(patch) {
    if (!('caches' in window)) return Promise.resolve();
    return readSwConfig().then(function (cfg) {
      var next = Object.assign({ api: API }, cfg, patch);
      return caches.open('luka-config').then(function (c) {
        return c.put(SW_CONFIG, new Response(JSON.stringify(next), { headers: { 'Content-Type': 'application/json' } }));
      });
    });
  }

  // The language switch: four buttons (2x2 on a phone), each named in its own language. Shown before login and in settings.
  function langSwitch() {
    return '<div class="chips lang-switch" role="group" aria-label="' + esc(T.appLang) + '">' +
      LANG_BUTTONS.map(function (b) {
        return '<button type="button" class="chip" data-act="lang" data-l="' + b[0] + '" lang="' + b[0] + '" aria-pressed="' + (b[0] === curLang) + '">' + esc(b[1]) + '</button>';
      }).join('') + '</div>';
  }
  function setLang(l) {
    if (!DICTS.hasOwnProperty(l) || l === curLang) return;
    curLang = l;
    T = DICTS[l];
    try { localStorage.setItem(LANG_STORE, l); } catch (err) { console.warn('lang save: ' + err); }
    document.documentElement.lang = l;
    saveSwConfig({ lang: l });
    closeSheet();
    clearTimeout(toastTimer);
    document.getElementById('toast').hidden = true;
    render();
  }

  function sheet(html) {
    closeSheet();
    var wrap = document.createElement('div');
    wrap.className = 'backdrop';
    wrap.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' + html + '</div>';
    wrap.addEventListener('click', function (e) { if (e.target === wrap) closeSheet(); });
    document.body.appendChild(wrap);
    var first = wrap.querySelector('button, a, input');
    if (first) first.focus();
    return wrap;
  }
  function closeSheet() {
    var old = document.querySelector('.backdrop');
    if (old) old.remove();
  }

  // ---------- join ----------

  // The install steps for this browser: { title, text, steps, copyFor, note }.
  function setupGuide(kind) {
    var ico = { share: icon('share', T.icoShare), more: icon('more', T.icoMore), add: icon('add', T.icoAdd),
      compass: icon('compass', T.icoCompass), dots: icon('dots', T.icoMore) };
    var lang = phoneLang();
    if (kind === 'ios-safari') {
      var w = IOS_WORDS[lang || 'en'];
      return { title: T.safariTitle, text: T.setupWhy, note: !lang,
        steps: T.safariSteps(ico, { share: '<b>' + esc(w.share) + '</b>', add: '<b>' + esc(w.add) + '</b>', ok: '<b>' + esc(w.ok) + '</b>' }) };
    }
    if (kind === 'ios-inapp') return { title: T.inappTitle, text: T.inappText, steps: T.inappSteps(ico), copyFor: 'Safari', note: lang !== 'en' };
    if (kind === 'ios-browser') return { title: T.inappTitle, text: T.browserText, steps: [], copyFor: 'Safari' };
    return { title: T.chromeTitle, text: T.inappText, steps: T.chromeSteps(ico), copyFor: 'Chrome', note: lang !== 'en' };
  }

  function renderJoin(message) {
    var kind = browserKind();
    var setup = kind !== 'other' && !standalone() && state.showSetup;
    var html = '<div class="join">' +
      '<img class="logo" src="ikonos/ikona-192.png" alt="">' + langSwitch() +
      '<h1>' + esc(T.joinTitle) + '</h1>';
    if (setup) {
      var g = setupGuide(kind);
      html += '<div class="card setup"><h2>' + esc(g.title) + '</h2>' +
        (g.text ? '<p>' + esc(g.text) + '</p>' : '') +
        (g.steps.length ? '<ol class="steps">' + g.steps.map(function (s) { return '<li>' + s + '</li>'; }).join('') + '</ol>' : '') +
        (g.note ? '<p class="muted small">' + esc(T.wordsNote) + '</p>' : '') +
        (g.copyFor ? '<div class="copy"><p>' + esc(T.copyHelp(g.copyFor, g.steps.length > 0)) + '</p>' +
          '<button class="btn block" data-act="copy-link">' + esc(T.copyLink) + '</button>' +
          '<p class="muted small link">' + esc(location.origin + location.pathname) + '</p></div>' : '') +
        '</div>' +
        '<p class="skip"><button class="btn-link" data-act="setup-skip">' + esc(T.setupSkip) + '</button></p>' +
        '<p class="muted small center">' + esc(T.setupSkipNote) + '</p>';
    } else {
      html += '<p class="muted">' + esc(T.joinText) + '</p>' +
        '<form data-form="join">' +
        '<label class="field"><span>' + esc(T.joinCode) + '</span>' +
        '<input class="code-input" name="code" type="text" inputmode="text" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" maxlength="9" placeholder="XXXX-XXXX" required></label>' +
        (message ? '<div class="error">' + esc(message) + '</div>' : '') +
        '<button class="btn primary block" type="submit">' + esc(T.joinBtn) + '</button>' +
        '</form>';
      if (state.installPrompt) html += '<p style="margin-top:12px"><button class="btn block" data-act="install">' + esc(T.install) + '</button></p>';
    }
    html += '</div>';
    app.innerHTML = html;
    var input = app.querySelector('input[name=code]');
    if (input) input.addEventListener('input', function () {
      var v = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      input.value = v.length > 4 ? v.slice(0, 4) + '-' + v.slice(4) : v;
    });
  }

  function join(code) {
    var device = (navigator.userAgent.match(/\(([^)]+)\)/) || [])[1] || '';
    return call('join', { code: code, device: device }).then(function (res) {
      if (!res.ok) {
        renderJoin(res.reason === 'wait' ? T.joinWait : res.reason === 'network' ? T.network : T.joinBad);
        return;
      }
      state.key = res.key;
      localStorage.setItem(KEY_STORE, res.key);
      saveSwConfig({ key: res.key });
      return boot().then(function () {
        if (pushSupported() && Notification.permission === 'default' && (!isIos() || standalone())) askPush();
      });
    });
  }

  // ---------- frame ----------

  function restSwitch() {
    if (!several() || state.edit) return '';
    return '<div class="rest-switch" role="group" aria-label="' + esc(T.restSwitch) + '">' + state.start.restaurants.map(function (x) {
      return '<button type="button" data-act="rest" data-r="' + esc(x.id) + '" aria-pressed="' + (x.id === state.rest) + '">' + esc(x.shortName) + '</button>';
    }).join('') + '</div>';
  }

  function frame(title, sub, body, tools, under, wide) {
    var tabs = (halls() ? ['plan'] : []).concat(['list', 'book', 'remind', 'more']);
    var unsent = state.reminders ? state.reminders.items.filter(function (r) { return !r.reminder; }).length : 0;
    app.innerHTML = '<div class="shell' + (wide ? ' wide' : '') + '">' +
      '<div class="head"><header class="top">' + restSwitch() + '<div class="top-text"><h1>' + esc(title) + '</h1>' + (sub ? '<div class="sub">' + esc(sub) + '</div>' : '') + '</div>' +
      (tools || '') + '</header>' + (under || '') + '</div>' +
      '<main class="content">' + body + '</main></div>' +
      '<nav class="tabbar" aria-label="' + esc(T.tabsLabel) + '"><div class="tabbar-in">' + tabs.map(function (t) {
        var badge = t === 'remind' && unsent ? '<span class="badge">' + unsent + '</span>' : '';
        return '<button class="tab" data-tab="' + t + '"' + (state.tab === t ? ' aria-current="page"' : '') + '>' +
          '<span class="dot">' + ICONS[t] + badge + '</span>' + esc(T.tabs[t]) + '</button>';
      }).join('') + '</div></nav>';
  }

  function render() {
    if (!state.key) return renderJoin();
    if (!state.start) return;
    if (state.tab === 'list' && state.edit) return renderForm(state.edit);
    if (state.tab === 'list') return renderList();
    if (state.tab === 'plan' && halls()) return renderPlan();
    if (state.tab === 'book') return renderForm(state.book);
    if (state.tab === 'remind') return renderReminders();
    return renderMore();
  }

  function errorBox(text) {
    return '<div class="error">' + esc(text) + '</div><button class="btn block" data-act="retry">' + esc(T.retry) + '</button>';
  }
  // Managers see bad cells in "Nustatymai" (the server uses the defaults meanwhile).
  function setNote() {
    var p = state.start.problems || [];
    return p.length ? '<div class="error" role="status">' + esc(T.setBad(p.join(', '))) + '</div>' : '';
  }
  function staleNote() {
    return state.stale ? '<p class="stale" role="status">' + esc(T.stale(state.day && state.day.savedAt)) + '</p>' : '';
  }

  // ---------- date picker and calendar ----------

  function shiftMonth(month, n) {
    var d = new Date(month + '-15T12:00:00Z');
    d.setUTCMonth(d.getUTCMonth() + n);
    return d.toISOString().slice(0, 7);
  }

  function calBounds(mode) {
    var s = state.start;
    if (mode === 'list') return { min: addDays(s.today, -365), max: addDays(s.today, s.daysAhead) };
    var d = formDates();
    return { min: d[0] || s.today, max: d[d.length - 1] || s.today };
  }

  function openCal(mode) {
    var sel = mode === 'list' ? state.date : cur().date;
    state.cal = { mode: mode, month: sel.slice(0, 7) };
    sheet('<div class="cal">' + calHtml() + '</div>');
  }

  // The calendar sheet (list) or the calendar inside the booking form (inline).
  function calHtml(cc, inline) {
    var c = cc || state.cal;
    var x = inline ? ' data-inline="1"' : '';
    var b = calBounds(c.mode);
    var today = state.start.today;
    var sel = c.mode === 'list' ? state.date : cur().date;
    var allowed = c.mode === 'form' ? formDates() : null;
    var y = Number(c.month.slice(0, 4));
    var m = Number(c.month.slice(5, 7));
    var lead = (weekday(c.month + '-01') + 6) % 7; // weeks start on Monday
    var days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    var canPrev = shiftMonth(c.month, -1) >= b.min.slice(0, 7);
    var canNext = shiftMonth(c.month, 1) <= b.max.slice(0, 7);
    var html = '<div class="cal-head">' +
      '<button class="icon-btn" type="button" data-act="cal-month" data-n="-1"' + x + ' aria-label="' + esc(T.prevMonth) + '"' + (canPrev ? '' : ' disabled') + '>' + ICONS.left + '</button>' +
      '<h2>' + esc(T.calYear(y, T.months[m - 1])) + '</h2>' +
      '<button class="icon-btn" type="button" data-act="cal-month" data-n="1"' + x + ' aria-label="' + esc(T.nextMonth) + '"' + (canNext ? '' : ' disabled') + '>' + ICONS.right + '</button></div>' +
      '<div class="cal-grid">' + [1, 2, 3, 4, 5, 6, 0].map(function (i) { return '<div class="cal-wd">' + esc(T.wdShort[i]) + '</div>'; }).join('');
    for (var i = 0; i < lead; i++) html += '<div></div>';
    for (var d = 1; d <= days; d++) {
      var date = c.month + '-' + (d < 10 ? '0' : '') + d;
      var ok = allowed ? allowed.indexOf(date) !== -1 : date >= b.min && date <= b.max;
      html += '<button class="cal-day' + (dayClosed(date) ? ' closed' : '') + (date === today ? ' today' : '') + '" type="button" data-act="' + (inline ? 'b-date' : 'cal-pick') + '" data-date="' + date + '"' +
        ' aria-pressed="' + (date === sel) + '" aria-label="' + esc(dateLong(date)) + '"' + (ok ? '' : ' disabled') + '>' + d + '</button>';
    }
    var todayOk = allowed ? allowed.indexOf(today) !== -1 : true;
    html += '</div><p class="muted cal-note">' + esc(T.calClosed) + '</p>';
    if (inline) return html;
    return html +
      '<div class="row"><button class="btn" data-act="close">' + esc(T.back) + '</button>' +
      '<button class="btn" data-act="cal-pick" data-date="' + today + '"' + (todayOk ? '' : ' disabled') + '>' + esc(T.today) + '</button></div>';
  }

  function pickDate(date) {
    var mode = state.cal ? state.cal.mode : 'list';
    closeSheet();
    state.cal = null;
    if (mode === 'list') { state.open = null; loadDay(date); return; }
    keepTyped();
    var f = cur();
    f.date = date;
    f.error = '';
    loadTimes();
  }

  // ---------- day list ----------

  function listIdle() { return !state.edit && !searching(); }
  function searching() { return state.q.trim().length >= 2; }

  function dayTools() {
    return '<div class="top-tools"><button class="icon-btn on-dark" data-act="cal-open" data-mode="list" aria-label="' + esc(T.otherDate) + '">' + ICONS.cal + '</button></div>';
  }

  // Monday to Sunday of the week with the shown day.
  function weekStrip() {
    var sel = state.date;
    var mon = addDays(sel, -((weekday(sel) + 6) % 7));
    var lim = calBounds('list');
    var out = '<div class="week" role="group" aria-label="' + esc(T.date) + '">';
    for (var i = 0; i < 7; i++) {
      var d = addDays(mon, i);
      var ok = d >= lim.min && d <= lim.max;
      out += '<button class="wd' + (dayClosed(d) ? ' closed' : '') + (d === state.start.today ? ' today' : '') + '" data-act="pick-day" data-date="' + d + '"' +
        ' aria-pressed="' + (d === sel) + '" aria-label="' + esc(dateLong(d)) + '"' + (ok ? '' : ' disabled') + '>' +
        '<small>' + T.wdShort[weekday(d)] + '</small><b>' + Number(d.slice(8)) + '</b></button>';
    }
    return out + '</div>';
  }

  function renderList() {
    var body = '<label class="search">' + ICONS.search + '<span class="sr">' + esc(T.searchLabel) + '</span>' +
      '<input type="search" data-act="search" enterkeyhint="search" autocomplete="off" spellcheck="false" placeholder="' + esc(T.searchPh) + '" value="' + esc(state.q) + '"></label>' +
      '<div id="list-body">' + (searching() ? foundBody() : dayBody()) + '</div>';
    frame(dateLong(state.date), restSub(), body, dayTools(), weekStrip());
  }

  // Search results and the day list swap inside #list-body, so typing never loses the keyboard.
  function fillListBody() {
    var el = document.getElementById('list-body');
    if (el) el.innerHTML = searching() ? foundBody() : dayBody();
  }

  function dayBody() {
    var d = state.day && state.day.date === state.date ? state.day : null;
    var body = '';
    if (state.error) return body + errorBox(state.error);
    if (!d) return body + '<div class="empty">' + esc(T.loading) + '</div>';
    body += staleNote() + setNote() + closureBands(d);
    var live = d.items.filter(function (r) { return r.status !== 'atšaukta' && r.status !== 'laukia'; });
    // Someone crossed off the waiting list never had a booking: they are not shown as cancelled.
    var gone = d.items.filter(function (r) { return r.status === 'atšaukta' && !(r.source === WALKIN && !(r.tables || []).length); });
    var seated = live.filter(function (r) { return holds(r) || r.status === 'išėjo'; });
    var ppl = seated.reduce(function (s, r) { return s + Number(r.people); }, 0);
    var arrived = live.filter(function (r) { return r.status === 'atvyko' || r.status === 'išėjo'; }).length;
    var noShow = live.filter(function (r) { return r.status === 'neatvyko'; }).length;
    body += '<div class="summary"><b>' + esc(T.summary(seated.length, ppl)) + '</b>' +
      (arrived || noShow ? '<span class="muted">' + esc(T.marks(arrived, noShow)) + '</span>' : '') + '</div>';
    if (d.date === state.start.today) body += queueBlock(d) + (live.length ? '<div class="section-title">' + esc(T.listTitle) + '</div>' : '');
    body += live.length ? '<div class="list">' + live.map(function (r) { return resCard(r); }).join('') + '</div>' : '<div class="card empty">' + esc(T.empty) + '</div>';
    if (gone.length) body += '<div class="section-title">' + esc(T.cancelledTitle) + '</div><div class="list">' + gone.map(function (r) { return resCard(r); }).join('') + '</div>';
    if (isManager() && state.date >= state.start.today) {
      body += '<button class="btn block close-open" data-act="close-open">' + esc(T.closeOpen) + '</button>';
    }
    return body;
  }

  function closureBands(d) {
    var out = '';
    var canReopen = isManager() && d.date >= state.start.today;
    if (d.weekdayClosed) out += '<div class="band"><div class="band-text"><b>' + esc(T.weekdayClosed) + '</b></div></div>';
    d.closures.forEach(function (c) {
      out += '<div class="band"><div class="band-text"><b>' + esc(c.from ? T.bandHours(c.from, c.to) : T.bandWhole) + '</b>' +
        (c.reason ? ' · ' + esc(c.reason) : '') + '<div class="muted">' + esc(T.bandBy(c.by)) + '</div></div>' +
        (canReopen ? '<button class="btn small" data-act="reopen" data-id="' + esc(c.id) + '">' + esc(T.reopen) + '</button>' : '') + '</div>';
    });
    return out;
  }

  var TAGS = { atvyko: ['done', 'tagArrived'], neatvyko: ['off', 'tagNoShow'], 'išėjo': ['', 'tagLeft'], laukia: ['wait', 'tagWaiting'] };

  function resCard(r, found) {
    var cancelled = r.status === 'atšaukta';
    var noShow = r.status === 'neatvyko';
    var tag = r.status === 'laukia' ? null : TAGS[r.status];
    var fit = r.status === 'laukia' && state.day ? fitsNow(state.day, r) : null;
    var meta = (tag ? '<span class="tag' + (tag[0] ? ' ' + tag[0] : '') + '">' + esc(T[tag[1]]) + '</span>' : '') +
      (fit ? '<span class="tag done">' + esc(T.queueFits(fit.join(' + '))) + '</span>' : '') +
      (r.tables && r.tables.length ? '<span class="tag tables">' + esc(r.tables.join(' + ')) + '</span>' : '') +
      (r.phone ? '<span class="nw">' + esc(showPhone(r.phone)) + (r.lang ? ' · ' + esc(r.lang.toUpperCase()) : '') + '</span>' : '');
    var open = !found && state.open === r.id && !cancelled;
    return '<div class="card res' + (cancelled ? ' cancelled' : '') + (noShow ? ' noshow' : '') + '" data-act="' + (found ? 'open-found' : 'toggle') + '"' +
      ' data-id="' + esc(r.id) + '" data-date="' + esc(r.date) + '" role="button" tabindex="0"' + (found ? '' : ' aria-expanded="' + open + '"') + '>' +
      '<div class="time">' + esc(r.time) + (found ? '<small>' + esc(dateChip(r.date)) + '</small>' : '') + '</div>' +
      '<div class="who"><div class="name">' + esc(r.name || T.noName) + '</div>' +
      (meta ? '<div class="meta">' + meta + '</div>' : '') +
      (r.notes ? '<div class="notes' + (open ? ' full' : '') + '">' + esc(r.notes) + '</div>' : '') + '</div>' +
      '<div class="people">' + esc(T.people(r.people)) + '</div>' +
      (open ? resActions(r) : '') + '</div>';
  }

  // Marks for the day itself or earlier: with a floor plan 'Atsisėdo' / 'Išėjo', without it 'Atvyko'.
  function resActions(r) {
    var id = esc(r.id);
    var plan = !!halls();
    var s = r.status;
    var out = '';
    if (s === 'laukia') {
      return '<div class="actions">' + markBtn(r, 'atvyko', T.queueSeat, 'small ok') +
        (r.phone ? '<a class="btn small" href="tel:' + esc(r.phone.replace(/[^\d+]/g, '')) + '">' + esc(T.call) + '</a>' : '') +
        '<button class="btn small" data-act="unqueue" data-id="' + id + '">' + esc(T.queueRemove) + '</button></div>';
    }
    if (r.date <= state.start.today) {
      var marks = s === 'patvirtinta' ? markBtn(r, 'atvyko', plan ? T.seat : T.arrived, 'small ok') + markBtn(r, 'neatvyko', T.noShow, 'small') :
        s === 'atvyko' ? (plan ? markBtn(r, 'išėjo', T.left, 'small ok') : '') + markBtn(r, '', T.unmark, 'small') :
        s === 'išėjo' ? markBtn(r, 'atvyko', T.stillSeated, 'small') :
        s === 'neatvyko' ? markBtn(r, '', T.unmark, 'small') : '';
      if (marks) out += '<div class="actions">' + marks + '</div>';
    }
    out += '<div class="actions">' + (r.phone ? '<a class="btn small" href="tel:' + esc(r.phone.replace(/[^\d+]/g, '')) + '">' + esc(T.call) + '</a>' : '') +
      '<button class="btn small" data-act="edit" data-id="' + id + '">' + esc(T.edit) + '</button>' +
      (s === 'patvirtinta' ? '<button class="btn small danger" data-act="cancel" data-id="' + id + '">' + esc(T.cancel) + '</button>' : '') + '</div>';
    return out;
  }

  function markBtn(r, value, label, cls) {
    return '<button class="btn ' + cls + '" data-act="arrive" data-id="' + esc(r.id) + '" data-v="' + value + '">' + esc(label) + '</button>';
  }

  function findItem(id) {
    return (state.day ? state.day.items : []).filter(function (x) { return x.id === id; })[0];
  }

  var daySeq = 0;
  function dayView() { return (state.tab === 'list' && listIdle()) || (state.tab === 'plan' && !!halls()); }

  function loadDay(date) {
    var seq = ++daySeq;
    var same = state.day && state.day.date === date && !state.error;
    state.date = date;
    state.error = '';
    if (!same) state.stale = false;
    if (dayView() && !same) render();
    return call('day', { date: date }).then(function (res) {
      if (!state.key || seq !== daySeq) return;
      if (res.ok) { res.savedAt = clockNow(); state.day = res; state.stale = false; offlineSaveDay(res); }
      // A refresh that fails keeps the list on screen, with a note that it may be out of date.
      else if (same) state.stale = true;
      else if (res.reason === 'network' && offlineDay(date)) { state.day = offlineDay(date); state.stale = true; }
      else state.error = res.reason === 'network' ? T.network : T.error;
      if (state.date === date && dayView()) render();
    });
  }

  function askCancel(id) {
    var r = findItem(id);
    if (!r) return;
    sheet('<h2>' + esc(T.cancelQ) + '</h2><p class="muted">' + esc(dateLong(state.date) + ' ' + r.time + ' · ' + T.people(r.people) + ' · ' + (r.name || T.noName)) + '</p>' +
      '<div class="row"><button class="btn" data-act="close">' + esc(T.no) + '</button>' +
      '<button class="btn primary" data-act="cancel-yes" data-id="' + esc(id) + '">' + esc(T.cancelYes) + '</button></div>');
  }

  function doCancel(id, btn) {
    btn.disabled = true;
    call('cancel', { id: id }).then(function (res) {
      closeSheet();
      if (res.ok) toast(T.cancelled);
      else toast(res.reason === 'already' ? T.already : res.reason === 'network' ? T.network : T.error);
      state.open = null;
      loadDay(state.date);
    });
  }

  function doArrive(id, value, btn, tables) {
    var r = findItem(id);
    // Someone from the waiting list needs a table first (only with a table plan).
    if (r && value === 'atvyko' && r.status === 'laukia' && halls() && !tables) return openPick('seat', r);
    daySeq++; // an answer already on its way would show the old state
    if (!r) btn.disabled = true;
    var was = r ? { status: r.status, seatedAt: r.seatedAt, leftAt: r.leftAt, tables: (r.tables || []).slice() } : null;
    if (r) {
      var stamp = state.day.now ? state.day.now.date + ' ' + state.day.now.time : '';
      if (tables) r.tables = tables;
      if (value === 'atvyko' && r.status === 'išėjo') r.leftAt = '';
      else if (value === 'atvyko') r.seatedAt = stamp;
      else if (value === 'išėjo') r.leftAt = stamp;
      else r.seatedAt = '';
      r.status = value || 'patvirtinta';
      state.open = null;
      state.pick = null;
      closeSheet();
      render();
      if (value === 'išėjo') freedHint(r);
      else if (tables) toast(T.walkinDone(tables.join(' + ')));
    }
    call('arrive', { id: id, value: value, tables: tables }).then(function (res) {
      if (!res.ok) {
        if (was) { r.status = was.status; r.seatedAt = was.seatedAt; r.leftAt = was.leftAt; r.tables = was.tables; if (dayView()) render(); }
        else btn.disabled = false;
        toast(res.reason === 'future' ? T.future : res.reason === 'already' ? T.already :
          res.reason === 'table_taken' || res.reason === 'table' ? tableFail(res) : res.reason === 'network' ? T.network : T.error);
        // someone is sitting at their tables: pick other ones
        if (r && value === 'atvyko' && !tables && res.reason === 'table_taken' && halls() && dayView()) openPick('seat', r);
      }
      loadDay(state.date);
    });
  }

  // ---------- floor plan ----------

  // Drawing sizes in px at a 358 px wide plan, scaled to the plan's width by --u (app.css) and the terrace trees, as on the till screen.
  var SIZE = { sq: [40, 40], wide: [62, 40], tall: [40, 62], long: [118, 44], r4: [44, 44], r6: [52, 52] };
  var TREES = [[2, 5], [15, 5], [26, 5], [37, 5], [51, 5], [66, 5], [80, 5], [93, 5], [-2.5, 40], [-2.5, 62], [-2.5, 90]];

  function hallNow() {
    var h = halls();
    return h.filter(function (x) { return x.id === state.hall; })[0] || h[0];
  }

  function findTable(id) {
    var t = null;
    halls().forEach(function (h) { h.tables.forEach(function (x) { if (x.id === id) t = x; }); });
    return t;
  }

  function mins(t) { return Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)); }

  // Each table on the shown day: who sits at it now and the bookings still to come.
  // Today a booking whose table time is already over no longer holds the table.
  function tableStates(d) {
    var out = {};
    var today = d.date === state.start.today;
    var now = today && d.now ? mins(d.now.time) : -1;
    var len = Number(state.start.tableMinutes) || 120;
    d.items.slice().sort(function (a, b) { return a.time < b.time ? -1 : a.time > b.time ? 1 : 0; }).forEach(function (r) {
      (r.tables || []).forEach(function (t) {
        var x = out[t] || (out[t] = { seated: null, res: [] });
        if (r.status === 'atvyko') x.seated = r;
        else if (r.status === 'patvirtinta' && !(today && mins(r.time) + len <= now)) x.res.push(r);
      });
    });
    return out;
  }

  // ---------- tables now (mirrors suggestTables in logika.js; test/programele-stalai.test.js fails if they differ) ----------

  var WALKIN = 'be rezervacijos';
  var TERRACE = 'T';
  var NEAR = 25;

  function allTables() {
    var out = [];
    (halls() || []).forEach(function (h) {
      h.tables.forEach(function (t) { out.push({ id: t.id, hall: h.id, x: t.x, y: t.y, seats: t.seats }); });
    });
    return out;
  }
  function dd() { return state.day && state.day.date === state.date ? state.day.day : null; }
  function terraceShut(day) { return !!(day && day.terraceClosed); }
  function seatsOf(t, day) { return (day && day.seats && day.seats[t.id]) || t.seats; }
  function tableLen() { return Number(state.start.tableMinutes) || 120; }
  function nowMin(d) { return d && d.date === state.start.today && d.now ? mins(d.now.time) : -1; }
  // Are the picked tables one group standing next to each other?
  function together(ids) {
    var ts = allTables().filter(function (t) { return ids.indexOf(t.id) !== -1; });
    if (ts.length < 2) return true;
    var group = [ts[0]];
    var grew = true;
    while (grew) {
      grew = false;
      ts.forEach(function (t) {
        if (group.indexOf(t) === -1 && group.some(function (g) { return near(g, t); })) { group.push(t); grew = true; }
      });
    }
    return group.length === ts.length;
  }
  function hallOf(id) { var t = allTables().filter(function (x) { return x.id === id; })[0]; return t ? t.hall : ''; }

  // A booking keeps its tables for the table time; seated guests from now until at least 15 min more.
  function spanOf(r, now) {
    var start = mins(r.time);
    var end = start + tableLen();
    if (r.status === 'atvyko' && now >= 0) { start = Math.min(start, now); end = Math.max(end, now + 15); }
    return [start, end];
  }
  function takenBetween(d, start, end, exceptId) {
    var out = {};
    d.items.forEach(function (r) {
      if (HOLDS.indexOf(r.status) === -1 || !(r.tables || []).length || r.id === exceptId) return;
      var sp = spanOf(r, nowMin(d));
      if (sp[0] < end && sp[1] > start) r.tables.forEach(function (id) { if (!out[id]) out[id] = r; });
    });
    return out;
  }
  function openTablesOf(day) {
    return allTables().filter(function (t) { return !(t.hall === TERRACE && terraceShut(day)); });
  }
  function freeNow(d, exceptId) {
    var now = nowMin(d);
    var taken = takenBetween(d, now, now + 1, exceptId);
    return openTablesOf(d.day).filter(function (t) { return !taken[t.id]; });
  }
  // The next booking that still claims this table after now: its time, shown as "iki HH:MM".
  function nextClaim(d, id, now, exceptId) {
    var next = '';
    d.items.forEach(function (r) {
      if (r.status !== 'patvirtinta' || r.id === exceptId || (r.tables || []).indexOf(id) === -1 || mins(r.time) <= now) return;
      if (!next || r.time < next) next = r.time;
    });
    return next;
  }
  function near(a, b) { return a.hall === b.hall && Math.sqrt(Math.pow(a.x - b.x, 2) + Math.pow(a.y - b.y, 2)) <= NEAR; }
  function groupsOf(tables, max) {
    var out = [];
    var seen = {};
    var grow = function (group) {
      if (group.length > 1) out.push(group);
      if (group.length === max) return;
      tables.forEach(function (t) {
        if (group.indexOf(t) !== -1 || !group.some(function (g) { return near(g, t); })) return;
        var next = tables.filter(function (x) { return x === t || group.indexOf(x) !== -1; });
        var key = next.map(function (x) { return x.id; }).join(',');
        if (seen[key]) return;
        seen[key] = true;
        grow(next);
      });
    };
    tables.forEach(function (t) { grow([t]); });
    return out;
  }
  // One table with the fewest empty seats; if none fits, 2 to 6 tables next to each other (as the server).
  function bestTables(free, people, day) {
    var best = null;
    var consider = function (group) {
      var seats = group.reduce(function (n, t) { return n + seatsOf(t, day); }, 0);
      if (seats < people) return;
      var score = [group.length, seats - people, group[0].hall === TERRACE ? 1 : 0];
      var better = !best || score.some(function (v, i) {
        return score.slice(0, i).every(function (w, j) { return w === best.score[j]; }) && v < best.score[i];
      });
      if (better) best = { tables: group.map(function (t) { return t.id; }), score: score };
    };
    free.forEach(function (t) { consider([t]); });
    if (!best) groupsOf(free, 6).forEach(consider);
    return best ? best.tables : null;
  }
  // For someone sitting down now: tables free for the whole table time first, then any table free right now.
  function seatNow(d, exceptId, people) {
    var now = nowMin(d);
    var taken = takenBetween(d, now, now + tableLen(), exceptId);
    var long = openTablesOf(d.day).filter(function (t) { return !taken[t.id]; });
    return bestTables(long, people, d.day) || bestTables(freeNow(d, exceptId), people, d.day);
  }
  function seatSum(ids, day) {
    return ids.reduce(function (n, id) { var t = findTable(id); return n + (t ? seatsOf(t, day) : 0); }, 0);
  }
  function tableFail(res) {
    return res.reason === 'table_taken' ? T.tableTaken(res.table, res.name, res.time) :
      res.reason === 'table' ? T.tableNeed : failText(res);
  }
  function stepper(k, label, n, min, max, t) {
    var at = ' data-k="' + k + '"' + (t ? ' data-t="' + esc(t) + '"' : '');
    return '<div class="stepper"><button type="button" class="btn" data-act="step"' + at + ' data-d="-1" aria-label="−"' + (n <= min ? ' disabled' : '') + '>−</button>' +
      '<b aria-live="polite">' + esc(label) + '</b>' +
      '<button type="button" class="btn" data-act="step"' + at + ' data-d="1" aria-label="+"' + (n >= max ? ' disabled' : '') + '>+</button></div>';
  }

  // ---------- table picker: walk-ins, seating someone waiting, moving, the booking form ----------

  function openPick(mode, r, tableId) {
    var d = state.day;
    if (mode !== 'form' && (!d || d.date !== state.date)) return;
    var b = mode === 'form' ? cur() : null;
    var p = { mode: mode, id: r ? r.id : '', people: r ? Number(r.people) : b ? b.people : 2, name: r ? r.name : '', tables: [] };
    if (b) p.tables = (b.tables || []).slice();
    else if (mode === 'move') p.from = (r.tables || []).slice(); // the new tables are picked from nothing: a tap replaces, not adds
    else if (tableId) p.tables = [tableId];
    else if (mode === 'seat') p.tables = seatNow(d, p.id, p.people) || [];
    state.pick = p;
    if (document.querySelector('.backdrop')) resheet(pickHtml()); else sheet(pickHtml());
  }

  // Which tables the picker offers, and whether the "iki" time applies (only for seating now).
  function pickChoice(p) {
    var d = state.day;
    if (p.mode === 'form') {
      var b = cur();
      var st = b.slotTables && b.slotTables[b.time];
      return { ids: st ? st.free : [], day: b.slotDay, now: -1 };
    }
    var r = p.id ? findItem(p.id) : null;
    if (r && r.status === 'patvirtinta' && !(d.date === state.start.today && mins(r.time) <= nowMin(d))) {
      var start = mins(r.time);
      var taken = takenBetween(d, start, start + tableLen(), r.id);
      return { ids: openTablesOf(d.day).filter(function (t) { return !taken[t.id]; }).map(function (t) { return t.id; }), day: d.day, now: -1 };
    }
    return { ids: freeNow(d, p.id).map(function (t) { return t.id; }), day: d.day, now: nowMin(d) };
  }

  function pickHtml() {
    var p = state.pick;
    var c = pickChoice(p);
    var html = '<h2>' + esc(p.mode === 'walkin' ? T.walkin : p.mode === 'move' ? T.moveTitle(p.name || T.noName) : p.mode === 'seat' ? T.queueSeat + ': ' + p.name : T.tablePick) + '</h2>';
    if (p.mode === 'walkin') {
      html += stepper('pick', T.people(p.people), p.people, 1, state.start.maxPhoneGroup || 20) +
        '<label class="field"><span>' + esc(T.walkinName) + '</span><input type="text" data-in="pick-name" maxlength="40" autocomplete="off" value="' + esc(p.name) + '"></label>';
    } else {
      html += '<p class="muted t-seats">' + esc(T.people(p.people) + (p.from && p.from.length ? ' · ' + T.moveNow(p.from.join(' + ')) : '')) + '</p>';
    }
    var any = false;
    var list = '';
    halls().forEach(function (h) {
      var ts = h.tables.filter(function (t) { return c.ids.indexOf(t.id) !== -1 || p.tables.indexOf(t.id) !== -1; });
      if (!ts.length) return;
      any = true;
      list += '<div class="section-title">' + esc(T.hallName(h)) + '</div><div class="pick">' + ts.map(function (t) {
        var until = c.now >= 0 ? nextClaim(state.day, t.id, c.now, p.id) : '';
        return '<button type="button" class="chip pick-t" data-act="pick-t" data-t="' + esc(t.id) + '" aria-pressed="' + (p.tables.indexOf(t.id) !== -1) + '">' +
          '<b>' + esc(t.id) + '</b><small>' + esc(T.seatsN(seatsOf(t, c.day))) + '</small>' + (until ? '<small class="until">' + esc(T.tableUntil(until)) + '</small>' : '') + '</button>';
      }).join('') + '</div>';
    });
    if (any) {
      html += '<p class="muted hint">' + esc(T.tablePickHelp) + '</p>' + list;
      if (p.tables.length) {
        var sum = seatSum(p.tables, c.day);
        html += '<p class="pick-sum">' + esc(p.tables.join(' + ') + ' · ' + T.seatsN(sum)) + '</p>';
        if (sum < p.people) html += '<p class="hint warn">' + esc(T.tableSmall(sum)) + '</p>';
        if (!together(p.tables)) html += '<p class="hint warn">' + esc(T.tableApart) + '</p>';
      }
    } else {
      html += '<p class="t-free">' + esc(p.mode === 'form' ? T.tableNone : T.noFreeNow) + '</p>';
    }
    var ok = p.mode === 'walkin' ? T.walkinBtn : p.mode === 'seat' ? T.queueSeat : T.tableDone;
    html += '<div class="row"><button type="button" class="btn" data-act="close">' + esc(T.back) + '</button>' +
      (!any && p.mode === 'walkin' ? '<button type="button" class="btn primary" data-act="q-open">' + esc(T.queueAdd) + '</button>' :
        '<button type="button" class="btn primary" data-act="pick-ok"' + (p.tables.length ? '' : ' disabled') + '>' + esc(ok) + '</button>') + '</div>';
    return html;
  }

  function togglePick(id) {
    var p = state.pick;
    if (!p) return;
    var i = p.tables.indexOf(id);
    if (i === -1) p.tables.push(id); else p.tables.splice(i, 1);
    resheet(pickHtml());
  }

  function pickOk(btn) {
    var p = state.pick;
    if (!p || !p.tables.length) return;
    var tables = p.tables.slice();
    state.pick = null;
    if (p.mode === 'form') {
      var b = cur();
      b.tables = tables;
      b.tablesPicked = true;
      closeSheet();
      render();
    } else if (p.mode === 'seat') {
      doArrive(p.id, 'atvyko', btn, tables);
    } else if (p.mode === 'move') {
      moveTables(p.id, tables);
    } else {
      doWalkin(p.people, p.name.trim(), tables);
    }
  }

  function stamp(d) { return d && d.now ? d.now.date + ' ' + d.now.time : ''; }

  function doWalkin(people, name, tables) {
    var d = state.day;
    var tmp = { id: 'tmp-' + Date.now(), date: d.date, time: d.now ? d.now.time : '', people: people, name: name, phone: '', source: WALKIN,
      status: 'atvyko', notes: '', tables: tables, seatedAt: stamp(d), leftAt: '' };
    daySeq++;
    d.items.push(tmp);
    closeSheet();
    render();
    toast(T.walkinDone(tables.join(' + ')));
    sendOnce('walkin', { people: people, name: name, tables: tables }).then(function (res) {
      if (!res.ok) {
        d.items = d.items.filter(function (x) { return x !== tmp; });
        if (dayView()) render();
        toast(tableFail(res));
      }
      loadDay(state.date);
    });
  }

  function moveTables(id, tables) {
    var r = findItem(id);
    if (!r) return;
    var was = (r.tables || []).slice();
    daySeq++;
    r.tables = tables;
    closeSheet();
    render();
    toast(T.moved);
    call('table', { id: id, tables: tables }).then(function (res) {
      if (!res.ok) {
        r.tables = was;
        if (dayView()) render();
        toast(tableFail(res));
      }
      loadDay(state.date);
    });
  }

  // ---------- waiting list ----------

  function openQueue() {
    var p = state.pick;
    state.queueForm = { people: p ? p.people : 2, name: p ? p.name : '', phone: '', cc: '34', error: '' };
    state.pick = null;
    if (document.querySelector('.backdrop')) resheet(queueHtml()); else sheet(queueHtml());
  }

  function queueHtml() {
    var q = state.queueForm;
    return '<h2>' + esc(T.queueAdd) + '</h2><form data-form="queue" novalidate>' +
      stepper('q', T.people(q.people), q.people, 1, state.start.maxPhoneGroup || 20) +
      '<label class="field"><span>' + esc(T.queueName) + '</span><input type="text" name="name" data-in="q-name" maxlength="40" autocomplete="off" value="' + esc(q.name) + '"></label>' +
      '<div class="field phone-field"><span class="field-label">' + esc(T.queuePhone) + '</span><div class="phone-row">' + ccSelect(q.cc, ' data-in="q-cc"') +
      '<input type="tel" name="phone" data-in="q-phone" aria-label="' + esc(T.queuePhone) + '" autocomplete="off" placeholder="' + esc(T.phonePh) + '" value="' + esc(q.phone) + '"></div></div>' +
      (q.error ? '<div class="error">' + esc(q.error) + '</div>' : '') +
      '<div class="row"><button type="button" class="btn" data-act="close">' + esc(T.back) + '</button>' +
      '<button type="submit" class="btn primary">' + esc(T.queueBtn) + '</button></div></form>';
  }

  function submitQueue() {
    var q = state.queueForm;
    var d = state.day;
    var name = q.name.trim();
    if (!name) { q.error = T.badName; resheet(queueHtml()); return; }
    if (!d || d.date !== state.start.today) return;
    var tmp = { id: 'tmp-' + Date.now(), date: d.date, time: d.now ? d.now.time : '', people: q.people, name: name, phone: q.phone.trim(), source: WALKIN,
      status: 'laukia', notes: '', tables: [], seatedAt: '', leftAt: '' };
    daySeq++;
    d.items.push(tmp);
    closeSheet();
    render();
    toast(T.queueAdded);
    sendOnce('queue', { people: q.people, name: name, phone: q.phone.trim(), cc: q.cc }).then(function (res) {
      if (!res.ok) {
        d.items = d.items.filter(function (x) { return x !== tmp; });
        if (dayView()) render();
        q.error = failText(res);
        if (!document.querySelector('.backdrop')) sheet(queueHtml());
        toast(q.error);
      } else {
        state.queueForm = null;
      }
      loadDay(state.date);
    });
  }

  // Taking someone off the waiting list asks first: one tap on a busy evening is easy to miss.
  function askUnqueue(id) {
    var r = findItem(id);
    if (!r) return;
    sheet('<h2>' + esc(T.queueRemoveQ) + '</h2><p class="muted">' + esc(r.time + ' · ' + T.people(r.people) + ' · ' + (r.name || T.noName)) + '</p>' +
      '<div class="row"><button class="btn" data-act="close">' + esc(T.no) + '</button>' +
      '<button class="btn primary" data-act="unqueue-yes" data-id="' + esc(id) + '">' + esc(T.queueRemoveYes) + '</button></div>');
  }

  function doUnqueue(id) {
    var r = findItem(id);
    if (!r) return;
    daySeq++;
    r.status = 'atšaukta';
    state.open = null;
    render();
    toast(T.queueRemoved);
    call('unqueue', { id: id }).then(function (res) {
      if (!res.ok) {
        r.status = 'laukia';
        if (dayView()) render();
        toast(res.reason === 'network' ? T.network : T.error);
      }
      loadDay(state.date);
    });
  }

  function waitingOf(d) {
    return d.items.filter(function (r) { return r.status === 'laukia'; }).sort(function (a, b) { return a.time < b.time ? -1 : 1; });
  }
  // Tables free now that fit someone waiting (only with a table plan, only today).
  function fitsNow(d, r) {
    if (!halls() || d.date !== state.start.today) return null;
    return seatNow(d, r.id, Number(r.people));
  }

  function queueBlock(d) {
    var waiting = waitingOf(d);
    var out = '<div class="section-title">' + esc(T.queueTitle) + (waiting.length ? ' · ' + waiting.length : '') + '</div>';
    out += waiting.length ? '<div class="list">' + waiting.map(function (r) { return resCard(r); }).join('') + '</div>' : '';
    return out + '<button class="btn block q-add" data-act="q-open">' + ICONS.plus + esc(T.queueAdd) + '</button>';
  }

  // ---------- terrace and weather ----------

  // Forecast from MET Norway (free for business use, the source is named under the warning).
  // A plain GET without extra headers, as their terms ask of browser apps. Outside the Nordic
  // countries they ask for the same request at most every 3 hours, so each phone keeps the
  // answer that long, also across reloads.
  var COORDS = { botanique: [38.54, -0.13], guardamar: [38.09, -0.65] };
  var WEATHER_EVERY = 3 * 3600000;
  function loadWeather() {
    var rest = state.rest;
    var c = COORDS[rest];
    var w = state.weather[rest] || weatherSaved(rest);
    if (w) state.weather[rest] = w;
    if (!c || (w && Date.now() - w.at < WEATHER_EVERY)) return;
    state.weather[rest] = { at: Date.now(), hours: w ? w.hours : null };
    fetch('https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=' + c[0] + '&lon=' + c[1]).then(function (res) {
      if (!res.ok) throw new Error('weather ' + res.status);
      return res.json();
    }).then(function (j) {
      state.weather[rest] = { at: Date.now(), hours: metHours(j) };
      weatherSave();
      if (state.tab === 'plan' && state.rest === rest && !document.querySelector('.backdrop')) render();
    }).catch(function (err) {
      console.warn('weather', err);
    });
  }
  function weatherSaved(rest) {
    try { return (JSON.parse(localStorage.getItem(WEATHER_STORE) || '{}') || {})[rest] || null; } catch (err) { console.warn('weather read: ' + err); return null; }
  }
  function weatherSave() {
    try { localStorage.setItem(WEATHER_STORE, JSON.stringify(state.weather)); } catch (err) { console.warn('weather save: ' + err); }
  }

  // The forecast as Madrid time steps: { date, time, rain (mm in that step), hours (step length), wind (km/h) }.
  // The first ~2.5 days come hour by hour, later ones in 6-hour steps; times arrive in UTC.
  function metHours(j) {
    var fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    var steps = (j && j.properties && j.properties.timeseries) || [];
    return steps.map(function (s) {
      var p = {};
      fmt.formatToParts(new Date(s.time)).forEach(function (x) { p[x.type] = x.value; });
      var d = s.data || {};
      var one = d.next_1_hours && d.next_1_hours.details;
      var six = d.next_6_hours && d.next_6_hours.details;
      var now = (d.instant && d.instant.details) || {};
      return { date: p.year + '-' + p.month + '-' + p.day, time: p.hour + ':' + p.minute,
        rain: one ? Number(one.precipitation_amount) || 0 : six ? Number(six.precipitation_amount) || 0 : 0,
        hours: one ? 1 : six ? 6 : 0, wind: (Number(now.wind_speed) || 0) * 3.6 };
    });
  }

  // Rain or wind during opening hours (12–23) on that day, from the forecast.
  // Rain counts from 0.5 mm in an hour (or 2 mm in a 6-hour step): less than that is a drizzle.
  function weatherLine(date) {
    var w = state.weather[state.rest];
    var h = w && w.hours;
    if (!h || !h.length) return '';
    var rain = { v: 0, t: '' };
    var wind = { v: 0, t: '' };
    h.forEach(function (x) {
      var hour = Number(x.time.slice(0, 2));
      if (x.date !== date || hour > 23 || hour + Math.max(x.hours, 1) <= 12) return;
      var wet = x.hours === 6 ? x.rain >= 2 : x.hours === 1 && x.rain >= 0.5;
      if (wet && x.rain > rain.v) rain = { v: x.rain, t: hour < 12 ? '12:00' : x.time };
      if (hour >= 12 && x.wind > wind.v) wind = { v: x.wind, t: x.time };
    });
    var out = [];
    if (rain.v) out.push(T.rain(String(Math.round(rain.v * 10) / 10).replace('.', ','), rain.t));
    if (wind.v >= 30) out.push(T.wind(Math.round(wind.v), wind.t));
    return out.join(' ');
  }

  function terraceHtml(d) {
    var shut = terraceShut(d.day);
    var w = weatherLine(d.date);
    return '<div class="card terrace"><div class="terrace-row"><div><b>' + esc(shut ? T.tableClosed : T.terraceOpen) + '</b>' +
      (shut ? '<div class="muted">' + esc(T.terraceClosed) + '</div>' : '') + '</div>' +
      // The restaurant: only a manager opens and closes the terrace; staff see whether it is open.
      (isManager() ? '<button class="btn small' + (shut ? ' ok' : '') + '" data-act="terrace">' + esc(shut ? T.terraceReopen : T.terraceClose) + '</button>' : '') + '</div>' +
      (w && isManager() ? '<p class="hint warn">' + esc(w) + '</p><p class="muted source">' + esc(T.weatherSource) + '</p>' : '') + '</div>';
  }

  function toggleTerrace() {
    var d = state.day;
    if (!d || d.date !== state.date) return;
    var day = d.day || (d.day = { seats: {}, terraceClosed: false });
    var shut = !day.terraceClosed;
    day.terraceClosed = shut;
    daySeq++;
    render();
    call('dayset', { date: d.date, key: 'terasa', value: shut ? 'uždaryta' : 'atidaryta' }).then(function (res) {
      if (!res.ok) {
        day.terraceClosed = !shut;
        if (dayView()) render();
        toast(res.reason === 'network' ? T.network : T.error);
      } else if (shut && res.onTerrace) {
        toast(T.terraceLeft(res.onTerrace));
      }
      loadDay(state.date);
    });
  }

  // ---------- seats at one table for one day ----------

  var seatTimer = null;
  var seatPending = '';
  function stepSeats(id, delta) {
    var d = state.day;
    var t = findTable(id);
    if (!d || !t) return;
    var day = d.day || (d.day = { seats: {}, terraceClosed: false });
    day.seats = day.seats || {};
    var n = Math.max(1, Math.min(20, seatsOf(t, day) + delta));
    if (n === t.seats) delete day.seats[id]; else day.seats[id] = n;
    resheet(tableHtml(id));
    if (seatPending && seatPending !== id) sendSeats(seatPending);
    seatPending = id;
    clearTimeout(seatTimer);
    seatTimer = setTimeout(function () { sendSeats(id); }, 600);
  }
  function resetSeats(id) {
    var d = state.day;
    if (!d || !d.day || !d.day.seats) return;
    delete d.day.seats[id];
    resheet(tableHtml(id));
    clearTimeout(seatTimer);
    sendSeats(id);
  }
  function sendSeats(id) {
    var d = state.day;
    seatPending = '';
    var v = d.day && d.day.seats && d.day.seats[id];
    daySeq++;
    call('dayset', { date: d.date, key: id, value: v ? String(v) : '' }).then(function (res) {
      if (!res.ok) toast(res.reason === 'network' ? T.network : T.error);
      if (res.ok) { if (!document.querySelector('.backdrop')) loadDay(state.date); return; }
      // A failed save shows the saved number again, also in the open table sheet.
      loadDay(state.date).then(function () {
        if (document.querySelector('.backdrop .day-seats') && state.day && state.day.date === d.date && findTable(id)) sheet(tableHtml(id));
      });
    });
  }

  // ---------- side column on the plan: waiting and coming today ----------

  function sideHtml(d) {
    var now = nowMin(d);
    var waiting = waitingOf(d);
    var out = '<div class="section-title">' + esc(T.queueTitle) + (waiting.length ? ' · ' + waiting.length : '') + '</div>';
    out += waiting.length ? '<div class="card side-list">' + waiting.map(function (r) {
      var fit = fitsNow(d, r);
      return '<div class="s-row"><div class="s-who"><b>' + esc(r.name || T.noName) + '</b><span class="muted">' + esc(T.people(r.people) + ' · ' + T.queueSince(r.time)) + '</span>' +
        (fit ? '<span class="tag done">' + esc(T.queueFits(fit.join(' + '))) + '</span>' : '') + '</div>' +
        '<button class="btn small ok" data-act="arrive" data-id="' + esc(r.id) + '" data-v="atvyko">' + esc(T.queueSeat) + '</button></div>';
    }).join('') + '</div>' : '<p class="muted s-none">' + esc(T.queueNone) + '</p>';
    out += '<button class="btn block q-add" data-act="q-open">' + ICONS.plus + esc(T.queueAdd) + '</button>';
    var coming = d.items.filter(function (r) { return r.status === 'patvirtinta' && mins(r.time) + 15 >= now; })
      .sort(function (a, b) { return a.time < b.time ? -1 : 1; });
    out += '<div class="section-title">' + esc(T.comingTitle) + (coming.length ? ' · ' + coming.length : '') + '</div>';
    out += coming.length ? '<div class="card side-list">' + coming.map(function (r) {
      var tables = r.tables || [];
      var inner = '<b class="s-time">' + esc(r.time) + '</b><span class="s-who"><b>' + esc(r.name || T.noName) + '</b><span class="muted">' + esc(T.people(r.people)) + '</span></span>' +
        (tables.length ? '<span class="tag tables">' + esc(tables.join(' + ')) + '</span>' : '');
      return tables.length ? '<button class="s-row c-row" data-act="table" data-t="' + esc(tables[0]) + '">' + inner + '</button>' : '<div class="s-row c-row">' + inner + '</div>';
    }).join('') + '</div>' : '<p class="muted s-none">' + esc(T.comingNone) + '</p>';
    return out;
  }

  function renderPlan() {
    var d = state.day && state.day.date === state.date ? state.day : null;
    var h = hallNow();
    var body = '<div class="halls" role="tablist">' + halls().map(function (x) {
      return '<button class="hall' + (x.id === h.id ? ' on' : '') + '" role="tab" data-act="hall" data-h="' + esc(x.id) + '" aria-selected="' + (x.id === h.id) + '">' + esc(T.hallName(x)) + '</button>';
    }).join('') + '</div>';
    if (state.error) body += errorBox(state.error);
    else if (!d) body += '<div class="empty">' + esc(T.loading) + '</div>';
    else {
      body += staleNote();
      var today = d.date === state.start.today;
      if (h.id === TERRACE && d.date >= state.start.today) loadWeather();
      var main = closureBands(d) + (h.id === TERRACE && d.date >= state.start.today ? terraceHtml(d) : '') + planHtml(h, tableStates(d)) +
        (today ? '<button class="btn primary block walkin-btn" data-act="walkin">' + ICONS.plus + esc(T.walkin) + '</button>' : '');
      body += '<div class="plan-wrap"><div class="plan-main">' + main + '</div>' + (today ? '<aside class="plan-side">' + sideHtml(d) + '</aside>' : '') + '</div>';
    }
    frame(dateLong(state.date), restSub(), body, dayTools(), weekStrip(), true);
  }

  function planHtml(h, st) {
    var n = { free: 0, res: 0, seat: 0, off: 0 };
    var shut = h.id === TERRACE && terraceShut(dd());
    var inner = '';
    if (h.id === 'T') inner += TREES.map(function (p) { return '<i class="tree" style="left:' + p[0] + '%;top:' + p[1] + '%"></i>'; }).join('');
    if (h.bar) {
      inner += '<i class="bar-line" style="left:81%;top:12%;width:4px;height:56%"></i><i class="bar-line" style="left:81%;top:12%;width:19%;height:4px"></i>';
      for (var b = 0; b < 7; b++) inner += '<i class="stool" style="left:75%;top:' + (17 + b * 7.6) + '%"></i>';
      inner += '<span class="bar-label" style="left:91%;top:40%">Baras</span><i class="tree" style="left:94%;top:94%"></i>';
    }
    // Today a booking marks its table only once it is less than one table time away: until then
    // guests can still sit there (as the walk-in check allows), and the table shows the time in grey.
    var now = nowMin(state.day);
    h.tables.forEach(function (t) {
      var x = st[t.id];
      var next = x && x.res.length ? x.res[0] : null;
      var soon = next && (now < 0 || mins(next.time) - now < tableLen());
      var kind = x && x.seated ? 'seat' : soon ? 'res' : shut ? 'off' : 'free';
      n[kind]++;
      var later = kind === 'free' && next ? next.time : '';
      var time = kind === 'seat' ? (x.seated.seatedAt || '').slice(11, 16) : kind === 'res' ? next.time : later;
      var wh = SIZE[t.shape] || SIZE.sq;
      var say = kind === 'seat' ? T.legendSeat : kind === 'res' ? T.nextRes + ' ' + time : kind === 'off' ? T.tableClosed :
        T.tableFree + (later ? ', ' + T.nextRes.toLowerCase() + ' ' + later : '');
      inner += '<button class="tb' + (t.shape.charAt(0) === 'r' ? ' round' : '') + (kind === 'free' ? '' : ' ' + kind) + '" data-act="table" data-t="' + esc(t.id) + '"' +
        ' style="left:' + t.x + '%;top:' + t.y + '%;width:calc(var(--u) * ' + wh[0] + ');height:calc(var(--u) * ' + wh[1] + ')"' +
        ' aria-label="' + esc(T.table + ' ' + t.id + ', ' + say) + '"><b>' + esc(t.id) + '</b>' + (time ? '<small' + (later ? ' class="later"' : '') + '>' + esc(time) + '</small>' : '') + '</button>';
    });
    return '<div class="plan"><div class="in">' + inner + '</div></div>' +
      '<div class="legend"><span class="l-free"><i></i>' + esc(T.legendFree) + ' <b>' + n.free + '</b></span>' +
      '<span class="l-res"><i></i>' + esc(T.legendRes) + ' <b>' + n.res + '</b></span>' +
      '<span class="l-seat"><i></i>' + esc(T.legendSeat) + ' <b>' + n.seat + '</b></span></div>';
  }

  // A table just freed up: tell staff if it fits someone on the waiting list.
  function freedHint(r) {
    var d = state.day;
    var tables = r.tables || [];
    if (!d || !tables.length || d.date !== state.start.today) return;
    var seats = seatSum(tables, d.day);
    var w = waitingOf(d).filter(function (x) { return Number(x.people) <= seats; })[0];
    if (w) toast(T.queueFreed(tables.join(' + '), w.name));
  }

  // The sheet for one table: who sits there or who is coming, with one-tap marks.
  function openTable(id) {
    var d = state.day;
    if (!d || d.date !== state.date || !findTable(id)) return;
    sheet(tableHtml(id));
  }

  function tableHtml(id) {
    var d = state.day;
    var t = findTable(id);
    var x = tableStates(d)[id] || { seated: null, res: [] };
    var today = d.date === state.start.today;
    var canMark = d.date <= state.start.today;
    var shut = hallOf(id) === TERRACE && terraceShut(d.day);
    var html = '<h2>' + esc(T.table + ' ' + id) + '</h2><p class="muted t-seats">' + esc(T.seatsN(seatsOf(t, d.day))) + '</p>';
    if (shut) html += '<p class="hint warn">' + esc(T.tableClosed) + '</p>';
    var later = x.res;
    var move = function (r) { return '<button class="btn" data-act="move" data-id="' + esc(r.id) + '">' + esc(T.move) + '</button>'; };
    if (x.seated) {
      var r = x.seated;
      html += tableGuest(r, r.seatedAt ? T.seatedSince(r.seatedAt.slice(11, 16)) : T.legendSeat) +
        '<div class="row">' + (canMark ? markBtn(r, 'išėjo', T.left, 'primary') : '') + move(r) + callBtn(r) + '</div>';
    } else if (later.length) {
      var f = later[0];
      later = later.slice(1);
      html += tableGuest(f, f.time) +
        '<div class="row">' + (canMark ? markBtn(f, 'atvyko', T.seat, 'primary') : '') + move(f) + callBtn(f) + '</div>';
    } else {
      html += '<p class="t-free">' + esc(T.tableFree) + '</p>';
    }
    if (!x.seated && today && !shut) {
      var waiting = waitingOf(d);
      if (waiting.length) {
        html += '<div class="section-title">' + esc(T.queueTitle) + '</div>' + waiting.map(function (w) {
          return '<div class="t-later"><b>' + esc(w.time) + '</b><span>' + esc(w.name || T.noName) + '</span><span class="muted">' + esc(T.people(w.people)) + '</span>' +
            '<button class="btn small ok" data-act="q-here" data-id="' + esc(w.id) + '" data-t="' + esc(id) + '">' + esc(T.queueSeat) + '</button></div>';
        }).join('');
      }
      html += '<button class="btn block t-walkin" data-act="walkin" data-t="' + esc(id) + '">' + ICONS.plus + esc(T.walkin) + '</button>';
    }
    if (later.length) {
      html += '<div class="section-title">' + esc(T.nextRes) + '</div>' + later.map(function (r) {
        return '<div class="t-later"><b>' + esc(r.time) + '</b><span>' + esc(r.name || T.noName) + '</span><span class="muted">' + esc(T.people(r.people)) + '</span></div>';
      }).join('');
    }
    if (d.date >= state.start.today && !shut) {
      var n = seatsOf(t, d.day);
      html += '<div class="day-seats"><span>' + esc(T.daySeats) + '</span>' + stepper('seats', String(n), n, 1, 20, id) +
        (n !== t.seats ? '<button class="btn small" data-act="seats-reset" data-t="' + esc(id) + '">' + esc(T.daySeatsReset + ' (' + t.seats + ')') + '</button>' : '') + '</div>';
    }
    return html + '<div class="row"><button class="btn" data-act="close">' + esc(T.back) + '</button></div>';
  }

  function tableGuest(r, when) {
    return '<div class="t-guest"><div class="t-when">' + esc(when) + '</div>' +
      '<div class="name">' + esc(r.name || T.noName) + '</div>' +
      '<div class="muted">' + esc(T.people(r.people)) + ((r.tables || []).length > 1 ? ' · ' + esc(r.tables.join(' + ')) : '') + '</div>' +
      (r.notes ? '<div class="t-notes">' + esc(r.notes) + '</div>' : '') + '</div>';
  }

  function callBtn(r) {
    return r.phone ? '<a class="btn" href="tel:' + esc(r.phone.replace(/[^\d+]/g, '')) + '">' + ICONS.phone + esc(T.call) + '</a>' : '';
  }

  // ---------- search ----------

  var searchTimer;
  var searchSeq = 0;
  function onSearch(value) {
    var was = searching();
    state.q = value;
    clearTimeout(searchTimer);
    if (!searching()) {
      state.found = null;
      if (was) fillListBody();
      return;
    }
    if (!was) fillListBody();
    searchTimer = setTimeout(function () {
      var seq = ++searchSeq;
      call('search', { q: state.q }).then(function (res) {
        if (seq !== searchSeq || !searching()) return;
        state.found = res.ok ? res : { items: [], more: false, failed: res.reason === 'network' };
        fillListBody();
      });
    }, 350);
  }

  function foundBody() {
    var f = state.found;
    if (!f) return '<div class="empty">' + esc(T.loading) + '</div>';
    if (f.failed) return '<div class="error">' + esc(T.network) + '</div>';
    if (!f.items.length) return '<div class="card empty">' + esc(T.searchNone) + '</div>';
    return '<div class="list">' + f.items.map(function (r) { return resCard(r, true); }).join('') + '</div>' +
      (f.more ? '<p class="muted">' + esc(T.searchMore) + '</p>' : '');
  }

  function openFound(date, id) {
    state.q = '';
    state.found = null;
    state.open = id;
    state.day = null;
    loadDay(date);
    window.scrollTo(0, 0);
  }

  // ---------- closing days and hours (manager) ----------

  function openClose() {
    state.closing = { whole: true, from: state.start.times[0], to: '', reason: '', error: '' };
    sheet(closeHtml());
  }

  function resheet(html) {
    var el = document.querySelector('.backdrop .sheet');
    if (el) el.innerHTML = html;
  }

  function closeHtml() {
    var c = state.closing;
    var times = state.start.times;
    var html = '<h2>' + esc(T.closeTitle) + '</h2><p class="muted" style="margin-top:0">' + esc(dateLong(state.date)) + '</p>' +
      '<form data-form="close" novalidate><div class="chips" role="group">' +
      '<button type="button" class="chip" data-act="close-mode" data-whole="1" aria-pressed="' + c.whole + '">' + esc(T.closeWhole) + '</button>' +
      '<button type="button" class="chip" data-act="close-mode" data-whole="0" aria-pressed="' + !c.whole + '">' + esc(T.closeHours) + '</button></div>';
    if (!c.whole) {
      html += '<div class="two"><label class="field"><span>' + esc(T.closeFrom) + '</span><select name="from">' + times.map(function (t) {
        return '<option' + (t === c.from ? ' selected' : '') + '>' + t + '</option>';
      }).join('') + '</select></label>' +
        '<label class="field"><span>' + esc(T.closeTo) + '</span><select name="to">' + times.filter(function (t) { return t > c.from; }).map(function (t) {
          return '<option' + (t === c.to ? ' selected' : '') + '>' + t + '</option>';
        }).join('') + '<option value=""' + (c.to ? '' : ' selected') + '>' + esc(T.closeToEnd) + '</option></select></label></div>';
    }
    return html + '<label class="field"><span>' + esc(T.closeReason) + '</span><input type="text" name="reason" maxlength="80" autocomplete="off" placeholder="' +
      esc(T.closeReasonPh) + '" value="' + esc(c.reason) + '"></label>' +
      (c.error ? '<div class="error">' + esc(c.error) + '</div>' : '') +
      '<div class="row"><button type="button" class="btn" data-act="close">' + esc(T.back) + '</button>' +
      '<button type="submit" class="btn primary">' + esc(T.closeBtn) + '</button></div></form>';
  }

  function keepClose() {
    var f = document.querySelector('form[data-form=close]');
    var c = state.closing;
    if (!f || !c) return;
    c.reason = f.reason.value;
    if (f.from) {
      c.from = f.from.value;
      c.to = f.to.value > c.from ? f.to.value : '';
    }
  }

  function submitClose(force, btn) {
    keepClose();
    var c = state.closing;
    if (btn) btn.disabled = true;
    call('close', { date: state.date, from: c.whole ? '' : c.from, to: c.whole ? '' : c.to, reason: c.reason, force: force === true }).then(function (res) {
      if (res.ok) {
        closeSheet();
        toast(T.closedOk);
        refreshStart();
        loadDay(state.date);
        return;
      }
      if (res.reason === 'has_bookings') {
        resheet('<h2>' + esc(T.closeHasQ(res.count)) + '</h2><p class="muted">' + esc(T.closeHasText) + '</p>' +
          '<div class="row"><button class="btn" data-act="close-back">' + esc(T.back) + '</button>' +
          '<button class="btn primary" data-act="close-force">' + esc(T.closeYes) + '</button></div>');
        return;
      }
      c.error = res.field === 'date' ? T.closePast : res.field === 'to' ? T.closeBadTo : res.field === 'reason' ? T.closeLong :
        res.reason === 'manager' ? T.managerOnly : res.reason === 'network' ? T.network : T.error;
      resheet(closeHtml());
    });
  }

  function askReopen(id) {
    sheet('<h2>' + esc(T.reopenQ) + '</h2><p class="muted">' + esc(T.reopenText) + '</p>' +
      '<div class="row"><button class="btn" data-act="close">' + esc(T.no) + '</button>' +
      '<button class="btn primary" data-act="reopen-yes" data-id="' + esc(id) + '">' + esc(T.reopen) + '</button></div>');
  }

  function doReopen(id, btn) {
    btn.disabled = true;
    call('reopen', { id: id }).then(function (res) {
      closeSheet();
      toast(res.ok ? T.reopened : res.reason === 'network' ? T.network : T.error);
      refreshStart();
      loadDay(state.date);
    });
  }

  // Bookable dates and closed days change when a manager closes or reopens.
  function refreshStart() {
    call('start').then(function (res) {
      if (!res.ok || !state.start) return;
      state.start = res;
      if (state.tab === 'list' && listIdle()) render();
    });
  }

  // ---------- booking form (new and edit) ----------

  // The form on screen: the edit form inside the list tab, otherwise the new booking.
  function cur() { return state.tab === 'list' && state.edit ? state.edit : state.book; }

  // Dates the form may use. An edited booking keeps its own date even if it is closed now.
  function formDates() {
    var f = cur();
    var d = state.start.dates.slice();
    if (f && f.id && d.indexOf(f.origDate) === -1) { d.push(f.origDate); d.sort(); }
    return d;
  }

  function newBooking(date) {
    var dates = state.start.dates;
    var first = dates.filter(function (d) { return d >= (date || state.start.today); })[0] || dates[0] || state.start.today;
    state.book = { date: first, people: 0, bigPeople: false, time: '', times: null, loadingTimes: false,
      name: '', phone: '', cc: '34', consent: false, notes: '', lang: '', langManual: false, error: '', tables: [], tablesPicked: false };
  }

  function startEdit(id) {
    var r = findItem(id);
    if (r) editItem(r);
  }

  function editItem(r) {
    var n = Number(r.people);
    state.edit = { id: r.id, v: r.v || '', origDate: r.date, title: (r.name || T.noName) + ' · ' + dateChip(r.date) + ' ' + r.time,
      date: r.date, people: n, bigPeople: n > 7, time: r.time, times: null, loadingTimes: false,
      name: r.name, phone: r.phone, cc: typedCode(r.phone) || '34', consent: r.consent === true, notes: r.notes || '', lang: r.lang || '', langManual: true, error: '',
      tables: (r.tables || []).slice(), tablesPicked: true };
    loadTimes();
    window.scrollTo(0, 0);
  }

  function renderForm(b) {
    var s = state.start;
    var editing = !!b.id;
    var body = '<div class="card cal inline">' + calHtml({ mode: 'form', month: b.calMonth || b.date.slice(0, 7) }, true) + '</div>';
    body += '<div class="section-title">' + esc(T.peopleQ) + '</div><div class="grid">';
    for (var n = 1; n <= 7; n++) {
      body += '<button class="chip" data-act="b-people" data-n="' + n + '" aria-pressed="' + (b.people === n && !b.bigPeople) + '">' + n + '</button>';
    }
    body += '<button class="chip" data-act="b-big" aria-pressed="' + b.bigPeople + '">' + esc(T.more) + '</button></div>';
    if (b.bigPeople) {
      body += '<label class="field"><span>' + esc(T.peopleQ) + '</span><input type="number" inputmode="numeric" min="8" max="' + s.maxPhoneGroup +
        '" data-act="b-people-input" value="' + (b.people >= 8 ? b.people : '') + '" placeholder="8"></label>';
    }
    body += '<div class="section-title">' + esc(T.time) + '</div>';
    if (b.times && b.closures && b.closures.length) {
      body += b.closures.map(function (c) {
        return '<p class="hint">' + esc(c.from ? T.bandHours(c.from, c.to) : T.bandWhole) + (c.reason ? ' · ' + esc(c.reason) : '') + '</p>';
      }).join('');
    }
    if (!b.people) body += '<p class="muted">' + esc(T.pickFirst) + '</p>';
    else if (b.people > s.maxPhoneGroup) body += '<p class="muted">' + esc(T.tooBig(s.maxPhoneGroup)) + '</p>';
    else if (b.loadingTimes || !b.times) body += '<p class="muted">' + esc(T.loading) + '</p>';
    else if (!b.times.length) body += '<p class="muted">' + esc(T.noTimes) + '</p>';
    else {
      body += '<div class="grid">' + b.times.map(function (t) {
        return '<button class="chip" data-act="b-time" data-t="' + t + '" aria-pressed="' + (b.time === t) + '">' + t + '</button>';
      }).join('') + '</div>';
    }
    body += formTablesHtml(b);
    body += '<form data-form="book" novalidate>' +
      '<label class="field"><span>' + esc(T.name) + '</span><input type="text" name="name" autocomplete="off" maxlength="60" value="' + esc(b.name) + '"></label>' +
      '<div class="field phone-field"><span class="field-label">' + esc(T.phone) + '</span><div class="phone-row">' + ccSelect(b.cc) +
      '<input type="tel" name="phone" aria-label="' + esc(T.phone) + '" autocomplete="off" placeholder="' + esc(T.phonePh) + '" value="' + esc(b.phone) + '"></div></div>' +
      '<label class="field"><span>' + esc(T.notes) + '</span><textarea name="notes" rows="2" maxlength="300" placeholder="' + esc(T.notesPh) + '">' + esc(b.notes) + '</textarea></label>' +
      '<div class="chips note-chips">' + T.noteChips.map(function (c) {
        return '<button type="button" class="chip small" data-act="note-add" data-text="' + esc(c[1]) + '">+ ' + esc(c[0]) + '</button>';
      }).join('') + '</div>' +
      '<label class="check"><input type="checkbox" name="consent"' + (b.consent ? ' checked' : '') + '><span>' + esc(T.consent) + '</span></label>' +
      '<div class="field"><span class="field-label" id="lang-label">' + esc(T.lang) + '</span><div class="grid five" role="group" aria-labelledby="lang-label">' +
      LANGS.map(function (l) {
        return '<button type="button" class="chip" data-act="b-lang" data-l="' + l + '" aria-pressed="' + (b.lang === l) + '" aria-label="' + esc(T.langNames[l]) + '">' + l.toUpperCase() + '</button>';
      }).join('') + '</div><p class="muted hint">' + esc(T.langHelp) + '</p></div>' +
      (b.error ? '<div class="error">' + esc(b.error) + '</div>' : '') +
      '<button class="btn primary block" type="submit"' + (b.time ? '' : ' disabled') + '>' + esc(editing ? T.saveEdit : T.save) + '</button>' +
      (editing ? '<button class="btn block" type="button" data-act="edit-back" style="margin-top:10px">' + esc(T.editBack) + '</button>' : '') +
      '</form>';
    // A manager of two restaurants sees which one the booking goes to, next to the switcher.
    frame(editing ? T.editTitle : T.bookTitle, editing ? b.title : (several() ? restName(state.rest) + ' · ' : '') + T.bookSub, body);
  }

  // The tables for the chosen time: the app's suggestion, kept while staff's own pick is still free.
  function fitTables(b) {
    var st = b.slotTables && b.time ? b.slotTables[b.time] : null;
    if (!st) return;
    if (b.tablesPicked && b.tables.length && b.tables.every(function (id) { return st.free.indexOf(id) !== -1; })) return;
    b.tablesPicked = false;
    b.tables = st.suggest.slice();
  }

  function formTablesHtml(b) {
    if (!halls() || !b.time || !b.slotTables || !b.slotTables[b.time]) return '';
    var seats = seatSum(b.tables, b.slotDay);
    return '<div class="section-title">' + esc(T.table) + '</div><div class="card f-tables"><div class="f-t-text">' +
      (b.tables.length ? '<b>' + esc(b.tables.join(' + ')) + '</b><span class="muted"> · ' + esc(T.seatsN(seats)) + '</span>' : '<span class="muted">' + esc(T.tableManual) + '</span>') +
      (b.tables.length && seats < b.people ? '<p class="hint warn">' + esc(T.tableSmall(seats)) + '</p>' : '') + '</div>' +
      '<button type="button" class="btn small" data-act="f-tables">' + esc(b.tables.length ? T.tableChange : T.tablePick) + '</button></div>';
  }

  function keepTyped() {
    var f = app.querySelector('form[data-form=book]');
    var b = cur();
    if (!f || !b) return;
    b.name = f.name.value;
    b.phone = f.phone.value;
    b.cc = f.cc.value;
    b.notes = f.notes.value;
    b.consent = f.consent.checked;
  }

  function showLang(lang) {
    app.querySelectorAll('[data-act=b-lang]').forEach(function (el) { el.setAttribute('aria-pressed', String(el.dataset.l === lang)); });
  }

  function addNote(text) {
    var ta = app.querySelector('textarea[name=notes]');
    if (!ta) return;
    var v = ta.value.replace(/[\s,]+$/, '');
    if (v.toLowerCase().indexOf(text.trim().toLowerCase()) === -1) ta.value = (v ? v + ', ' : '') + text;
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
  }

  function loadTimes() {
    var b = cur();
    var keep = b.time;
    b.time = '';
    b.times = null;
    if (!b.people || b.people > state.start.maxPhoneGroup) return render();
    b.loadingTimes = true;
    render();
    var asked = b.date + '/' + b.people;
    call('slots', { date: b.date, people: b.people, exclude: b.id || '' }).then(function (res) {
      if (cur() !== b || asked !== b.date + '/' + b.people) return;
      b.loadingTimes = false;
      b.times = res.ok ? res.times : [];
      b.closures = res.ok ? res.closures || [] : [];
      b.slotTables = res.ok ? res.tables || null : null;
      b.slotDay = res.ok ? res.day || null : null;
      if (b.times.indexOf(keep) !== -1) b.time = keep;
      fitTables(b);
      if (!res.ok) b.error = res.reason === 'network' ? T.network : T.error;
      keepTyped();
      render();
    });
  }

  function failText(res) {
    return res.reason === 'closed' ? T.closed :
      res.reason === 'too_soon' ? T.tooSoon :
      res.reason === 'too_far' ? T.tooFar :
      res.reason === 'already' ? T.editCancelled :
      res.reason === 'network' ? (res.lost ? T.lost : T.network) :
      res.field === 'name' ? T.badName :
      res.field === 'phone' ? T.badPhone :
      res.reason === 'invalid' ? T.badField : T.error;
  }

  function saveForm(form) {
    keepTyped();
    var b = cur();
    b.error = '';
    form.querySelector('button[type=submit]').disabled = true;
    var data = { date: b.date, time: b.time, people: b.people, name: b.name.trim(), phone: b.phone.trim(), cc: b.cc, consent: b.consent,
      notes: b.notes.trim(), lang: b.lang };
    if (b.id) { data.id = b.id; data.v = b.v; }
    if (halls() && b.tables && b.tables.length) data.tables = b.tables;
    (b.id ? call('update', data) : sendOnce('book', data)).then(function (res) {
      if (cur() !== b) return;
      if (res.ok && b.id) {
        state.edit = null;
        state.open = res.item.id;
        toast(res.changed === false ? T.editNone : T.editSaved);
        state.day = null;
        loadDay(res.item.date);
        window.scrollTo(0, 0);
        return;
      }
      if (res.ok) {
        var it = res.item;
        sheet('<div class="ok-mark">' + ICONS.check + '</div><h2>' + esc(T.saved) + '</h2>' +
          '<p class="muted">' + esc((several() ? restName(state.rest) + ' · ' : '') + dateLong(it.date || b.date) + ' ' + it.time + ' · ' + T.people(it.people) + ' · ' + it.name +
            (it.tables && it.tables.length ? ' · ' + T.table + ' ' + it.tables.join(' + ') : '')) + '</p>' +
          '<div class="row"><button class="btn" data-act="book-again">' + esc(T.newOne) + '</button>' +
          '<button class="btn primary" data-act="see-day" data-date="' + esc(b.date) + '">' + esc(T.seeDay) + '</button></div>');
        newBooking(b.date);
        render();
        return;
      }
      if (res.reason === 'changed' && res.item) {
        // Someone else saved first: the form opens again with their values, nothing is overwritten.
        editItem(res.item);
        state.edit.error = T.editChanged;
        state.day = null;
        loadDay(res.item.date);
        render();
        return;
      }
      if (res.reason === 'full') { b.error = T.full; loadTimes(); return; }
      if (res.reason === 'table_taken') { b.error = tableFail(res); b.tablesPicked = false; loadTimes(); return; }
      b.error = res.reason === 'table' ? T.tableNeed : failText(res);
      render();
    });
  }

  // ---------- reminders ----------

  function loadReminders() {
    return call('reminders').then(function (res) {
      if (res.ok) state.reminders = res;
      if (state.tab === 'remind') render();
      // Badge. The booking form is drawn again, so what was typed in it is kept first.
      else if (state.start && state.key) { keepTyped(); render(); }
    });
  }

  function renderReminders() {
    var r = state.reminders;
    var body;
    if (!r) body = '<div class="empty">' + esc(T.loading) + '</div>';
    else {
      var card = function (x) {
        var done = !!x.reminder;
        var link = x.whatsapp ? '<a class="btn small' + (done ? '' : ' primary') + '" href="' + esc(x.whatsapp) + '" target="_blank" rel="noopener">' + esc(T.whatsapp) + '</a>' :
          '<span class="muted">' + esc(T.noLink) + '</span>';
        return '<div class="card res"><div class="time">' + esc(x.time) + '</div>' +
          '<div class="who"><div class="name">' + esc(x.name) + '</div><div class="meta">' +
          '<span class="tag' + (done ? ' done' : '') + '">' + esc(done ? T.sent : T.waiting) + '</span> ' + esc(showPhone(x.phone)) + '</div></div>' +
          '<div class="people">' + esc(T.people(x.people)) + '</div>' +
          '<div class="actions">' + link +
          (done ? '<button class="btn small" data-act="unmark-sent" data-id="' + esc(x.id) + '">' + esc(T.unmarkSent) + '</button>' :
            '<button class="btn small" data-act="mark-sent" data-id="' + esc(x.id) + '">✓ ' + esc(T.markSent) + '</button>') + '</div></div>';
      };
      var days = [];
      r.items.forEach(function (x) {
        var last = days[days.length - 1];
        if (!last || last.date !== x.date) days.push(last = { date: x.date, items: [] });
        last.items.push(x);
      });
      var many = days.length > 1 || (days.length === 1 && days[0].date !== r.date);
      body = r.items.length ? '<p class="muted" style="margin-top:0">' + esc(T.remindHelp) + '</p>' + days.map(function (d) {
        return (many ? '<div class="section-title">' + esc(d.date === r.today ? T.today : dateLong(d.date)) + '</div>' : '') +
          '<div class="list">' + d.items.map(card).join('') + '</div>';
      }).join('') : '<div class="card empty">' + esc(T.remindNone) + '</div>';
      if (r.noConsent.length) {
        body += '<div class="section-title">' + esc(T.noConsent) + '</div><div class="card" style="padding:4px 14px">' +
          r.noConsent.map(function (x) { return '<p>' + esc(x.time + ' · ' + x.name + ' · ' + T.people(x.people)) + '</p>'; }).join('') + '</div>';
      }
    }
    var dates = r ? (r.dates || [r.date]) : [];
    if (r && r.items.some(function (x) { return x.date !== dates[0]; })) dates = []; // day titles in the list say it
    frame(T.remindTitle, dates.length ? dateLong(dates[0]) + (dates.length > 1 ? ' – ' + dateLong(dates[dates.length - 1]) : '') : '', body);
  }

  function markSent(id, btn, undo) {
    btn.disabled = true;
    call('remind', { id: id, undo: !!undo }).then(function (res) {
      if (!res.ok) { btn.disabled = false; toast(res.reason === 'network' ? T.network : T.error); return; }
      loadReminders();
    });
  }

  // ---------- settings ----------

  function pushState() {
    if (isIos() && !standalone()) return 'ios';
    if (!pushSupported()) return 'none';
    if (Notification.permission === 'denied') return 'denied';
    return state.start.me.push && Notification.permission === 'granted' ? 'on' : 'off';
  }

  function renderMore() {
    var me = state.start.me;
    var ps = pushState();
    var body = '<div class="card person"><div class="who"><div class="name">' + esc(me.name) + '</div><div class="meta">' + esc(T.you + ' · ' + T.role[me.role]) + '</div></div></div>';
    body += '<div class="section-title">' + esc(T.appLang) + '</div><div class="card" style="padding:14px">' + langSwitch() +
      '<p class="muted hint" style="margin:10px 0 0;text-align:center">' + esc(T.appLangHelp) + '</p></div>';
    body += '<div class="section-title">' + esc(T.notif) + '</div><div class="card" style="padding:14px">';
    if (ps === 'on') {
      body += '<p style="margin-top:0">' + esc(T.notifOn) + '</p><div style="display:flex;gap:8px">' +
        '<button class="btn small" data-act="push-test">' + esc(T.notifTest) + '</button>' +
        '<button class="btn small" data-act="push-off">' + esc(T.notifDisable) + '</button></div>';
    } else if (ps === 'off') {
      body += '<p style="margin-top:0">' + esc(T.notifOff) + '</p><button class="btn primary block" data-act="push-on">' + esc(T.notifEnable) + '</button>';
    } else {
      body += '<p style="margin:0">' + esc(ps === 'ios' ? T.notifIos : ps === 'denied' ? T.notifDenied : T.notifNo) + '</p>';
    }
    body += '</div>';
    if (me.role === 'vadovas') {
      if (halls()) body += '<div class="section-title">' + esc(T.sitTitle) + '</div><div class="card sit">' + sitHtml() + '</div>';
      body += '<div class="section-title">' + esc(T.peopleTitle) + '</div>';
      if (!state.people) body += '<div class="card empty">' + esc(T.loading) + '</div>';
      else body += '<div class="list">' + state.people.map(function (p) {
        var meta = p.status === 'pakviestas' ? T.invited(p.codeUntil) : T.role[p.role] + ' · ' + T.active + ' · ' + (p.push ? T.pushOn : T.pushOff);
        if (several()) meta = p.rests.map(restName).join(', ') + ' · ' + meta;
        return '<div class="card person"><div class="who"><div class="name">' + esc(p.name) + '</div><div class="meta">' + esc(meta) + '</div></div>' +
          (!p.canRemove ? '' : '<button class="btn small danger" data-act="remove" data-id="' + esc(p.id) + '" data-name="' + esc(p.name) + '">' + esc(T.remove) + '</button>') + '</div>';
      }).join('') + '</div>';
      body += '<div class="section-title">' + esc(T.inviteTitle) + '</div><div class="card" style="padding:4px 14px 14px">';
      if (state.invite) {
        body += '<div class="code-box"><div class="muted">' + esc(state.invite.name + ' · ' + T.inviteCode) + '</div>' +
          '<div class="code">' + esc(state.invite.code) + '</div><div class="muted">' + esc(T.inviteUntil(state.invite.until)) + '</div></div>' +
          '<button class="btn primary block" data-act="share">' + esc(T.inviteShare) + '</button>';
      }
      body += '<form data-form="invite"><label class="field"><span>' + esc(T.inviteName) + '</span><input type="text" name="name" maxlength="40" autocomplete="off"></label>' +
        '<label class="field"><span>' + esc(T.inviteRole) + '</span><select name="role"><option value="darbuotojas">' + esc(T.roleStaff) + '</option>' +
        '<option value="vadovas">' + esc(T.roleManager) + '</option></select></label>' +
        (several() ? '<fieldset class="rests"><legend>' + esc(T.inviteRests) + '</legend>' + state.start.restaurants.map(function (x) {
          return '<label class="check"><input type="checkbox" name="rests" value="' + esc(x.id) + '"' + (x.id === state.rest ? ' checked' : '') + '><span>' + esc(x.name) + '</span></label>';
        }).join('') + '</fieldset>' : '') +
        '<button class="btn block" type="submit">' + esc(T.inviteBtn) + '</button></form></div>';
    }
    body += '<p style="margin-top:28px"><button class="btn block danger" data-act="logout">' + esc(T.logout) + '</button></p>';
    body += '<p class="muted version">' + esc(T.version(VERSION, state.start.version)) + '</p>';
    frame(T.moreTitle, restSub(), body);
  }

  function sitHtml() {
    var m = tableLen();
    var st = state.stats;
    var out = '<p class="sit-now">' + esc(T.sitNow(m)) + '</p>';
    var c = state.sitClash;
    if (c && c.clashCount) {
      out += '<div class="hint warn"><p>' + esc(T.sitClash(c.clashCount)) + '</p><ul>' + c.clashes.map(function (x) {
        return '<li>' + esc(T.sitClashLine(dateChip(x.date), x.table, x.first, x.second)) + '</li>';
      }).join('') + (c.clashCount > c.clashes.length ? '<li>' + esc(T.sitClashMore(c.clashCount - c.clashes.length)) + '</li>' : '') + '</ul></div>';
    }
    if (!st) out += '<p class="muted">' + esc(T.loading) + '</p>';
    else if (st.failed) out += '<p class="muted">' + esc(T.network) + '</p>';
    else if (st.suggest == null) out += '<p class="muted">' + esc(T.sitFew(st.count)) + '</p>';
    else {
      out += '<p>' + esc(T.sitHave(st.count, st.days, st.minutes)) + '</p><div class="sit-groups">' + st.groups.map(function (g) {
        return '<div><span>' + esc(T.sitGroup(g.from, g.to)) + '</span><b>' + (g.minutes != null ? esc(T.minShort(g.minutes)) : '–') + '</b></div>';
      }).join('') + '</div><p><b>' + esc(T.sitSuggest(st.suggest)) + '</b></p>' +
        (st.suggest !== m ? '<button class="btn small" data-act="sit-use" data-m="' + st.suggest + '">' + esc(T.sitUse) + '</button>' : '');
    }
    var opts = '';
    for (var v = 60; v <= 300; v += 15) opts += '<option value="' + v + '"' + (v === m ? ' selected' : '') + '>' + v + '</option>';
    return out + '<form data-form="minutes" class="sit-form"><label class="field"><span>' + esc(T.sitPick) + '</span><select name="minutes">' + opts + '</select></label>' +
      '<button class="btn block" type="submit">' + esc(T.sitSave) + '</button></form>';
  }

  function loadStats() {
    if (state.start.me.role !== 'vadovas' || !halls()) return;
    call('stats').then(function (res) {
      state.stats = res.ok ? res : { failed: true };
      if (state.tab === 'more' && !document.querySelector('.backdrop')) render();
    });
  }

  function saveMinutes(m) {
    var was = state.start.tableMinutes;
    if (!m || m === tableLen()) return;
    state.start.tableMinutes = m;
    state.sitClash = null;
    render();
    toast(T.sitSaved);
    call('minutes', { minutes: m }).then(function (res) {
      if (res.ok) {
        // The server lists bookings that now share a table, so the manager can move them.
        state.sitClash = res.clashCount ? res : null;
        if (res.clashCount && state.tab === 'more') render();
        return;
      }
      state.start.tableMinutes = was;
      if (state.tab === 'more') render();
      toast(res.reason === 'network' ? T.network : T.error);
    });
  }

  function stepBy(k, delta, t) {
    var max = state.start.maxPhoneGroup || 20;
    if (k === 'pick' && state.pick) {
      state.pick.people = Math.max(1, Math.min(max, state.pick.people + delta));
      resheet(pickHtml());
    } else if (k === 'q' && state.queueForm) {
      state.queueForm.people = Math.max(1, Math.min(max, state.queueForm.people + delta));
      resheet(queueHtml());
    } else if (k === 'seats') {
      stepSeats(t, delta);
    }
  }

  function loadPeople() {
    if (state.start.me.role !== 'vadovas') return;
    call('people').then(function (res) {
      if (res.ok) state.people = res.items;
      if (state.tab === 'more') render();
    });
  }

  function b64ToBytes(b64) {
    var s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4));
    var out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }

  // Must start from a tap: iPhone only asks for permission then.
  function enablePush() {
    if (!pushSupported()) return Promise.resolve();
    return Notification.requestPermission().then(function (perm) {
      if (perm !== 'granted') { render(); return; }
      return navigator.serviceWorker.ready.then(function (reg) {
        return reg.pushManager.getSubscription().then(function (old) {
          return old || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(state.start.vapidPublic) });
        });
      }).then(function (sub) {
        return call('subscribe', { sub: { endpoint: sub.endpoint } });
      }).then(function (res) {
        if (res.ok) state.start.me.push = true;
        else toast(res.reason === 'network' ? T.network : T.error);
        render();
      });
    }).catch(function (err) {
      console.error('Pranešimų įjungimas:', err);
      toast(T.error);
    });
  }

  function disablePush() {
    var done = function () { return call('unsubscribe').then(function () { state.start.me.push = false; render(); }); };
    if (!pushSupported()) return done();
    return navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); })
      .then(function (sub) { return sub && sub.unsubscribe(); })
      .then(done, done);
  }

  // Phone changed its push address (or the server forgot it): send the current one again.
  function refreshPush() {
    if (!pushSupported() || Notification.permission !== 'granted') return;
    navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (sub) {
      if (sub) call('subscribe', { sub: { endpoint: sub.endpoint } }).then(function (res) { if (res.ok) state.start.me.push = true; });
    }).catch(function (err) { console.error('Pranešimų atnaujinimas:', err); });
  }

  function askPush() {
    sheet('<h2>' + esc(T.notifAsk) + '</h2><p class="muted">' + esc(T.notifAskText) + '</p>' +
      '<div class="row"><button class="btn" data-act="close">' + esc(T.later) + '</button>' +
      '<button class="btn primary" data-act="push-on-sheet">' + esc(T.notifEnable) + '</button></div>');
  }

  function shareInvite() {
    var text = T.inviteText(state.invite.code);
    if (navigator.share) {
      navigator.share({ text: text }).catch(function () { /* closed by the user */ });
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(function () { toast(T.inviteCopied); });
    }
  }

  // ---------- events ----------

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act], [data-tab]');
    if (!el) return;
    if (el.dataset.tab) return switchTab(el.dataset.tab);
    var act = el.dataset.act;
    var id = el.dataset.id;
    switch (act) {
      case 'setup-skip': state.showSetup = false; renderJoin(); break;
      case 'copy-link':
        if (!navigator.clipboard) { toast(T.copyFail); break; }
        navigator.clipboard.writeText(location.origin + location.pathname).then(function () { toast(T.inviteCopied); }, function (err) {
          console.warn('copy link: ' + err);
          toast(T.copyFail);
        });
        break;
      case 'install':
        state.installPrompt.prompt();
        state.installPrompt = null;
        break;
      case 'lang': setLang(el.dataset.l); break;
      case 'retry': state.error = ''; loadDay(state.date); break;
      case 'pick-day': state.open = null; loadDay(el.dataset.date); break;
      case 'hall': state.hall = el.dataset.h; render(); break;
      case 'table': openTable(el.dataset.t); break;
      case 'cal-open': keepTyped(); openCal(el.dataset.mode); break;
      case 'cal-month': {
        if (el.dataset.inline) {
          var fb = cur();
          fb.calMonth = shiftMonth(fb.calMonth || fb.date.slice(0, 7), Number(el.dataset.n));
          var ib = app.querySelector('.cal.inline');
          if (ib) ib.innerHTML = calHtml({ mode: 'form', month: fb.calMonth }, true);
          break;
        }
        state.cal.month = shiftMonth(state.cal.month, Number(el.dataset.n));
        var box = document.querySelector('.backdrop .cal');
        if (box) box.innerHTML = calHtml();
        break;
      }
      case 'cal-pick': pickDate(el.dataset.date); break;
      case 'open-found': openFound(el.dataset.date, id); break;
      case 'arrive': doArrive(id, el.dataset.v, el); break;
      case 'edit': startEdit(id); break;
      case 'edit-back': state.edit = null; render(); window.scrollTo(0, 0); break;
      case 'note-add': addNote(el.dataset.text); break;
      case 'b-lang': keepTyped(); cur().lang = el.dataset.l; cur().langManual = true; showLang(el.dataset.l); break;
      case 'close-open': openClose(); break;
      case 'close-mode':
        keepClose();
        state.closing.whole = el.dataset.whole === '1';
        state.closing.error = '';
        resheet(closeHtml());
        break;
      case 'close-back': resheet(closeHtml()); break;
      case 'close-force': submitClose(true, el); break;
      case 'reopen': askReopen(id); break;
      case 'reopen-yes': doReopen(id, el); break;
      case 'toggle':
        if (e.target.closest('a, button')) return;
        state.open = state.open === id ? null : id;
        render();
        break;
      case 'cancel': askCancel(id); break;
      case 'cancel-yes': doCancel(id, el); break;
      case 'close': closeSheet(); break;
      case 'walkin': state.pick = null; openPick('walkin', null, el.dataset.t); break;
      case 'move': openPick('move', findItem(id)); break;
      case 'pick-t': togglePick(el.dataset.t); break;
      case 'pick-ok': pickOk(el); break;
      case 'step': stepBy(el.dataset.k, Number(el.dataset.d), el.dataset.t); break;
      case 'seats-reset': resetSeats(el.dataset.t); break;
      case 'q-open': openQueue(); break;
      case 'q-here': doArrive(id, 'atvyko', el, [el.dataset.t]); break;
      case 'unqueue': askUnqueue(id); break;
      case 'unqueue-yes': closeSheet(); doUnqueue(id); break;
      case 'terrace': toggleTerrace(); break;
      case 'f-tables': keepTyped(); openPick('form'); break;
      case 'sit-use': saveMinutes(Number(el.dataset.m)); break;
      case 'b-date': keepTyped(); cur().date = el.dataset.date; cur().error = ''; loadTimes(); break;
      case 'b-people': keepTyped(); cur().bigPeople = false; cur().people = Number(el.dataset.n); cur().error = ''; loadTimes(); break;
      case 'b-big': keepTyped(); cur().bigPeople = true; cur().people = 0; cur().time = ''; render(); focusLater('[data-act=b-people-input]'); break;
      case 'b-time': keepTyped(); cur().time = el.dataset.t; cur().error = ''; fitTables(cur()); render(); break;
      case 'book-again': closeSheet(); break;
      case 'see-day': closeSheet(); state.tab = 'list'; state.day = null; loadDay(el.dataset.date); break;
      case 'mark-sent': markSent(id, el); break;
      case 'unmark-sent': markSent(id, el, true); break;
      case 'push-on': enablePush(); break;
      case 'push-on-sheet': closeSheet(); enablePush(); break;
      case 'push-off': disablePush(); break;
      case 'push-test':
        el.disabled = true;
        call('testpush').then(function (res) {
          el.disabled = false;
          toast(res.ok ? T.notifTestSent : res.reason === 'network' ? T.network : T.error);
        });
        break;
      case 'remove':
        sheet('<h2>' + esc(T.removeQ(el.dataset.name)) + '</h2><p class="muted">' + esc(T.removeText) + '</p>' +
          '<div class="row"><button class="btn" data-act="close">' + esc(T.no) + '</button>' +
          '<button class="btn primary" data-act="remove-yes" data-id="' + esc(id) + '">' + esc(T.remove) + '</button></div>');
        break;
      case 'remove-yes':
        el.disabled = true;
        call('remove', { id: id }).then(function (res) {
          closeSheet();
          toast(res.ok ? T.removed : T.error);
          loadPeople();
        });
        break;
      case 'share': shareInvite(); break;
      case 'rest': if (el.dataset.r !== state.rest) switchRest(el.dataset.r); break;
      case 'logout':
        sheet('<h2>' + esc(T.logoutQ) + '</h2><p class="muted">' + esc(T.logoutText) + '</p>' +
          (state.start.soleManager ? '<p class="hint warn">' + esc(T.logoutSole) + '</p>' : '') +
          '<div class="row"><button class="btn" data-act="close">' + esc(T.no) + '</button>' +
          '<button class="btn primary" data-act="logout-yes">' + esc(T.logoutYes) + '</button></div>');
        break;
      case 'logout-yes':
        closeSheet();
        // The server stops this phone's key too, so a copied key no longer works.
        disablePush().then(function () { return call('logout'); }).then(function () { forget(); renderJoin(); });
        break;
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeSheet();
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-act=toggle], [data-act=open-found]')) { e.preventDefault(); e.target.click(); }
  });

  document.addEventListener('change', function (e) {
    var el = e.target;
    if (el.name === 'from' && el.closest('form[data-form=close]')) { keepClose(); resheet(closeHtml()); }
    if (el.name === 'cc' && el.closest('form[data-form=book]')) {
      var b = cur();
      if (b) { b.cc = el.value; if (!b.langManual) { b.lang = guessLang(el.form.phone.value, b.cc); showLang(b.lang); } }
    }
    if (el.dataset.in === 'q-cc' && state.queueForm) state.queueForm.cc = el.value;
  });

  var peopleTimer;
  document.addEventListener('input', function (e) {
    var el = e.target;
    if (el.dataset.act === 'search') return onSearch(el.value);
    if (el.name === 'phone' && el.closest('form[data-form=book]')) {
      var f = cur();
      var cc = syncCc(el);
      if (f) f.cc = cc;
      if (f && !f.langManual) { f.lang = guessLang(el.value, cc); showLang(f.lang); }
      return;
    }
    if (el.dataset.in === 'pick-name' && state.pick) { state.pick.name = el.value; return; }
    if (el.dataset.in === 'q-name' && state.queueForm) { state.queueForm.name = el.value; return; }
    if (el.dataset.in === 'q-phone' && state.queueForm) { state.queueForm.phone = el.value; state.queueForm.cc = syncCc(el); return; }
    if (el.dataset.act !== 'b-people-input') return;
    var n = Number(el.value);
    clearTimeout(peopleTimer);
    peopleTimer = setTimeout(function () {
      keepTyped();
      cur().people = n >= 1 ? Math.floor(n) : 0;
      loadTimes();
      focusLater('[data-act=b-people-input]', true);
    }, 600);
  });

  function focusLater(sel, toEnd) {
    setTimeout(function () {
      var el = app.querySelector(sel);
      if (!el) return;
      el.focus();
      if (toEnd) { var v = el.value; el.value = ''; el.value = v; }
    }, 0);
  }

  document.addEventListener('submit', function (e) {
    var f = e.target;
    e.preventDefault();
    if (f.dataset.form === 'join') {
      f.querySelector('button').disabled = true;
      join(f.code.value);
    } else if (f.dataset.form === 'book') {
      saveForm(f);
    } else if (f.dataset.form === 'queue') {
      submitQueue();
    } else if (f.dataset.form === 'minutes') {
      saveMinutes(Number(f.elements.minutes.value));
    } else if (f.dataset.form === 'close') {
      submitClose(false, f.querySelector('button[type=submit]'));
    } else if (f.dataset.form === 'invite') {
      var btn = f.querySelector('button');
      var rests = Array.prototype.map.call(f.querySelectorAll('input[name=rests]:checked'), function (x) { return x.value; });
      if (several() && !rests.length) { toast(T.pickRest); return; }
      btn.disabled = true;
      call('invite', { name: f.name.value, role: f.role.value, rests: rests }).then(function (res) {
        btn.disabled = false;
        if (!res.ok) { toast(res.reason === 'invalid' && res.field === 'rests' ? T.pickRest : res.reason === 'invalid' ? T.badName : res.reason === 'manager' ? T.managerOnly : T.error); return; }
        state.invite = res;
        loadPeople();
        render();
        var box = app.querySelector('.code-box');
        if (box) box.scrollIntoView({ block: 'center' });
      });
    }
  });

  function switchTab(tab) {
    if (state.tab === 'book') keepTyped();
    state.tab = tab;
    state.edit = null;
    state.q = '';
    state.found = null;
    closeSheet();
    if (tab === 'list' || tab === 'plan') loadDay(state.date);
    if (tab === 'book' && !state.book) newBooking(state.date >= state.start.today ? state.date : state.start.today);
    if (tab === 'book' && state.book.people && !state.book.times) return loadTimes();
    if (tab === 'remind') loadReminders();
    if (tab === 'more') { state.invite = null; loadPeople(); loadStats(); }
    render();
    window.scrollTo(0, 0);
  }

  // Another restaurant: its own settings, list, reminders and booking form.
  // What was typed into the booking form (guest, phone, notes) is kept.
  function switchRest(id) {
    if (state.tab === 'book') keepTyped();
    var old = state.book;
    setRest(id);
    state.edit = null; state.open = null; state.q = ''; state.found = null;
    state.day = null; state.reminders = null; state.error = ''; state.pick = null; state.stats = null; state.queueForm = null;
    closeSheet();
    app.querySelectorAll('[data-act=rest]').forEach(function (b) { b.disabled = true; b.setAttribute('aria-pressed', String(b.dataset.r === id)); });
    return call('start').then(function (res) {
      if (!res.ok) { toast(res.reason === 'network' ? T.network : T.error); render(); return; }
      state.start = res;
      setRest(res.rest);
      state.book = null;
      state.hall = null;
      if (state.tab === 'plan' && !res.layout) state.tab = 'list';
      if (old) {
        newBooking(old.date);
        ['people', 'bigPeople', 'name', 'phone', 'cc', 'consent', 'notes', 'lang', 'langManual'].forEach(function (k) { state.book[k] = old[k]; });
      }
      loadReminders();
      if (state.tab === 'book' && state.book.people) return loadTimes();
      if (state.tab === 'list' || state.tab === 'plan') loadDay(state.date);
      else render();
    });
  }

  // Opened from a notification, or the service worker says something changed.
  function openFrom(params) {
    if (params.r && params.r !== state.rest && state.start.restaurants.some(function (x) { return x.id === params.r; })) {
      return switchRest(params.r).then(function () { openFrom({ view: params.view, date: params.date }); });
    }
    if (params.view === 'reminders') return switchTab('remind');
    if (realDate(params.date)) { state.tab = 'list'; state.edit = null; state.q = ''; state.found = null; state.day = null; loadDay(params.date); }
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(function (err) { console.error('Service worker:', err); });
    // A new version took over this page (the first install does not count): offer to reload.
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (hadWorker) offerUpdate();
      hadWorker = true;
    });
    navigator.serviceWorker.addEventListener('message', function (e) {
      if (!state.start || !e.data) return;
      if (e.data.type === 'open') openFrom(e.data);
      if (e.data.type === 'changed') { if (dayView()) loadDay(state.date); loadReminders(); }
    });
  }
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    state.installPrompt = e;
    if (!state.key) renderJoin();
  });

  var hadWorker = 'serviceWorker' in navigator && !!navigator.serviceWorker.controller;
  function offerUpdate() {
    if (document.getElementById('update')) return;
    var bar = document.createElement('div');
    bar.id = 'update';
    bar.setAttribute('role', 'status');
    bar.innerHTML = '<span>' + esc(T.updateReady) + '</span><button class="btn primary" type="button">' + esc(T.updateNow) + '</button>';
    bar.querySelector('button').addEventListener('click', function () { location.reload(); });
    document.body.appendChild(bar);
    document.body.classList.add('has-update');
  }
  // The browser looks for a new version when the app is opened; an app left open all day asks every 30 minutes.
  var lastCheck = Date.now();
  function checkUpdate() {
    if (!('serviceWorker' in navigator) || Date.now() - lastCheck < 30 * 60000) return;
    lastCheck = Date.now();
    navigator.serviceWorker.getRegistration().then(function (reg) { return reg && reg.update(); })
      .catch(function (err) { console.error('Service worker update:', err); });
  }

  // The restaurant's date by this phone's clock.
  function restDay() {
    var p = {};
    new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    return p.year + '-' + p.month + '-' + p.day;
  }
  // Someone is in the middle of something: a window is open, a booking is being edited or typed.
  function busy() {
    if (document.querySelector('.backdrop') || state.edit) return true;
    return state.tab === 'book' && Array.prototype.some.call(app.querySelectorAll('form input[type=text], form input[type=tel], form textarea'),
      function (x) { return x.value.trim(); });
  }
  // Opened without internet: once the connection is back, the app starts again with fresh data.
  function backOnline() {
    if (!state.offline || busy()) return false;
    call('start').then(function (res) {
      if (!res.ok || !state.offline) return;
      state.offline = false;
      daySeq++;
      state.start = null;
      state.day = null;
      state.stale = false;
      boot();
    });
    return true;
  }

  // After midnight the app starts again on the new day, as if it had just been opened.
  function newDay() {
    if (!state.start || state.bootDay === restDay() || busy()) return false;
    daySeq++;
    state.start = null;
    state.day = null;
    state.book = null;
    state.stale = false;
    state.error = '';
    state.q = '';
    state.found = null;
    boot();
    return true;
  }

  // Fresh list and plan when the phone comes back to the app, and every 20 seconds while open.
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible') return;
    checkUpdate();
    if (backOnline() || newDay() || !state.start) return;
    if (dayView()) loadDay(state.date);
    loadReminders();
  });
  setInterval(function () {
    if (document.visibilityState !== 'visible') return;
    checkUpdate();
    if (backOnline()) return;
    if (newDay()) return;
    if (state.start && dayView() && !document.querySelector('.backdrop')) loadDay(state.date);
  }, 20000);

  // ---------- start ----------

  function boot() {
    app.innerHTML = '<div class="empty" style="padding-top:40vh">' + esc(T.loading) + '</div>';
    return call('start').then(function (res) {
      var cached = !res.ok && res.reason === 'network' ? offlineStart() : null;
      if (!res.ok && !cached) {
        if (res.reason !== 'auth') app.innerHTML = '<div class="join">' + errorBox(res.reason === 'network' ? T.network : T.error) + '</div>';
        return;
      }
      // No internet: the last saved start, and a fresh start once the connection is back.
      state.offline = !!cached;
      if (cached) res = cached;
      else offlineSaveStart(res);
      var q = new URLSearchParams(location.search);
      if (q.get('r') && q.get('r') !== res.rest && res.restaurants.some(function (x) { return x.id === q.get('r'); })) {
        setRest(q.get('r'));
        return boot();
      }
      state.start = res;
      state.bootDay = restDay();
      setRest(res.rest);
      state.date = realDate(q.get('date')) ? q.get('date') : res.today;
      if (!realDate(q.get('date'))) state.tab = res.layout ? 'plan' : 'list';
      if (cached) { loadDay(state.date); return; }
      // Events already in the inbox are not news for this phone.
      call('inbox', { since: 0 }).then(function (r) {
        var last = r.ok && r.events.length ? r.events[r.events.length - 1].seq : 0;
        readSwConfig().then(function (cfg) { saveSwConfig({ key: state.key, since: Math.max(cfg.since || 0, last) }); });
      });
      refreshPush();
      loadReminders();
      if (q.get('view') === 'reminders') switchTab('remind');
      else loadDay(state.date);
      if (q.has('view') || q.has('date') || q.has('r')) history.replaceState(null, '', location.pathname);
    });
  }

  app.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act=retry]');
    if (b && !state.start) boot();
  });

  document.documentElement.lang = curLang;
  saveSwConfig({ lang: curLang });
  if (state.key) boot();
  else renderJoin();
})();

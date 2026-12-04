import rawConfig from '../../site.config.json';
import waveformsRaw from './waveforms.json';

export const siteConfig = rawConfig;

export const whatsappDigits = siteConfig.contact.whatsappNumber.replace(/\D/g, '');
export const phoneDisplay = '389 144 4555';
export const whatsappBaseUrl = `https://wa.me/${whatsappDigits}`;
export const whatsappDefaultUrl = `${whatsappBaseUrl}?text=${encodeURIComponent(
  siteConfig.contact.whatsappDefaultMessage
)}`;
export const telHref = `tel:${siteConfig.contact.phone}`;
export const mapsUrl = 'https://maps.app.goo.gl/rm5xjPbCA1ny1ETV8';
export const instagramUrl = 'https://www.instagram.com/nice87041/';
export const instagramHandle = '@nice87041';

export const mainNavLinks = [
  { href: '/', label: 'Console' },
  { href: '/il-club', label: 'Il Club' },
  { href: '/prevendite', label: 'Prevendite' },
  { href: '/galleria', label: 'Galleria' },
  { href: '/contatti', label: 'Contatti' },
];

export const consoleQuickCuts = [
  { href: '/il-club', label: 'Il Club', hint: 'Atmosfera & serate' },
  { href: '/prevendite', label: 'Prevendite € 30', hint: 'Biglietti & tavoli' },
  { href: '/galleria', label: 'Galleria', hint: 'Scatti del locale' },
  { href: '/contatti', label: 'Orari & Sede', hint: 'Acri · Maps & WA' },
];

type WaveformMap = Record<string, { duration: number; peaks: number[] }>;
const waveforms = waveformsRaw as WaveformMap;

export interface SerataTrack {
  id: string;
  dateShort: string;
  dayName: string;
  title: string;
  songTitle: string;
  artist: string;
  subtitle: string;
  audioUrl: string;
  duration: number;
  peaks: number[];
  bpm: number;
  style: 0 | 1 | 2 | 3 | 4;
  tr: number;
  key: string;
  genre: string;
  featured?: boolean;
}

function makeTrack(
  slug: string,
  base: Omit<SerataTrack, 'audioUrl' | 'duration' | 'peaks'>
): SerataTrack {
  const wf = waveforms[slug] || { duration: 180, peaks: Array(240).fill(0.55) };
  return {
    ...base,
    audioUrl: `/audio/${slug}`,
    duration: wf.duration,
    peaks: wf.peaks,
  };
}

export const serateTracks: SerataTrack[] = [
  makeTrack('01-bicep-you.mp3', {
    id: '2026-12-04',
    dateShort: '04 DIC',
    dayName: 'Ven',
    title: 'Opening Friday',
    songTitle: 'You',
    artist: 'Bicep vs Ejeca',
    subtitle: 'Disco & Bar · 22:00–03:00',
    bpm: 124,
    style: 0,
    tr: 1,
    key: 'Am',
    genre: 'House Break',
  }),
  makeTrack('02-shlow-motion.mp3', {
    id: '2026-12-05',
    dateShort: '05 DIC',
    dayName: 'Sab',
    title: 'Sabato Different',
    songTitle: 'Shlow Motion Pt. 1',
    artist: 'oomiee',
    subtitle: 'Saturday Night · 22:00–03:00',
    bpm: 126,
    style: 1,
    tr: 1.05946,
    key: 'Bbm',
    genre: 'Electro Groove',
  }),
  makeTrack('03-the-purge-20syl.mp3', {
    id: '2026-12-11',
    dateShort: '11 DIC',
    dayName: 'Ven',
    title: 'Unusual Pulse',
    songTitle: 'The Purge (20syl Remix)',
    artist: 'Schoolboy Q',
    subtitle: 'Disco & Bar · 22:00–03:00',
    bpm: 125,
    style: 2,
    tr: 0.8909,
    key: 'Gm',
    genre: 'Electronic Remix',
  }),
  makeTrack('04-dont-let-me-go-remix.mp3', {
    id: '2026-12-12',
    dateShort: '12 DIC',
    dayName: 'Sab',
    title: 'Midnight Session',
    songTitle: "Don't Let Me Go (DN4)",
    artist: 'The Kid Ryan ft. Molia',
    subtitle: 'Club Set · 22:00–03:00',
    bpm: 128,
    style: 3,
    tr: 1.12246,
    key: 'Bm',
    genre: 'Dance Remix',
  }),
  makeTrack('05-vice-city-hemp.mp3', {
    id: '2026-12-18',
    dateShort: '18 DIC',
    dayName: 'Ven',
    title: 'Velvet Bass',
    songTitle: 'Vice City (H.E.M.P Remix)',
    artist: 'Night Remix',
    subtitle: 'Disco & Bar · 22:00–03:00',
    bpm: 122,
    style: 4,
    tr: 0.94387,
    key: 'G#m',
    genre: 'Late Night',
  }),
  makeTrack('06-baller-dababy.mp3', {
    id: '2026-12-19',
    dateShort: '19 DIC',
    dayName: 'Sab',
    title: 'Red Room',
    songTitle: 'BALLER',
    artist: 'DaBaby ft. Migos',
    subtitle: 'Urban & Club · 22:00–03:00',
    bpm: 130,
    style: 1,
    tr: 1.18921,
    key: 'Cm',
    genre: 'Urban Club',
  }),
  makeTrack('07-slide.mp3', {
    id: '2026-12-25',
    dateShort: '25 DIC',
    dayName: 'Ven',
    title: 'Christmas Night',
    songTitle: 'SLIDE',
    artist: 'NICE Selection',
    subtitle: 'Natale al NICE · 22:00–03:00',
    bpm: 123,
    style: 2,
    tr: 1.25992,
    key: 'C#m',
    genre: 'Club Select',
  }),
  makeTrack('08-all-day.mp3', {
    id: '2026-12-26',
    dateShort: '26 DIC',
    dayName: 'Sab',
    title: 'Boxing Club',
    songTitle: 'All Day',
    artist: 'Mainfloor Edit',
    subtitle: 'Santo Stefano · 22:00–03:00',
    bpm: 131,
    style: 3,
    tr: 0.8409,
    key: 'F#m',
    genre: 'Peak Energy',
  }),
  makeTrack('09-memories-guetta-mashup.mp3', {
    id: '2026-12-31',
    dateShort: '31 DIC',
    dayName: 'Gio',
    title: 'Capodanno 2027',
    songTitle: 'Memories × Guetta Mashup',
    artist: 'NYE Special Mix',
    subtitle: 'Veglione · Apertura 01:00',
    bpm: 132,
    style: 4,
    tr: 1.33484,
    key: 'Dm',
    genre: 'NYE Finale',
    featured: true,
  }),
];

export interface OfferItem {
  id: 'prevendita' | 'champagne' | 'prosecco';
  title: string;
  priceLabel: string;
  priceValue: number | null;
  minGuests: number;
  summary: string;
  details: string[];
}

export const offers: OfferItem[] = [
  {
    id: 'prevendita',
    title: 'Prevendita',
    priceLabel: '€ 30,00',
    priceValue: 30,
    minGuests: 1,
    summary: 'Ingresso garantito per la notte di San Silvestro con drink incluso.',
    details: [
      '1 ingresso al NICE | Unusual Club',
      '1 cocktail Premium incluso',
      'Consegna concordata su WhatsApp',
    ],
  },
  {
    id: 'champagne',
    title: 'Champagne Experience',
    priceLabel: 'Su richiesta',
    priceValue: null,
    minGuests: 10,
    summary: 'Spazio riservato in area privé per festeggiare il 2027 con il tuo gruppo.',
    details: [
      'Minimo 10 persone',
      '1 Champagne',
      '1 Distillato Premium',
      'Tavolo riservato',
    ],
  },
  {
    id: 'prosecco',
    title: 'Prosecco Experience',
    priceLabel: 'Su richiesta',
    priceValue: null,
    minGuests: 10,
    summary: 'Soluzione tavolo dedicata per gruppi numerosi, flessibile sulle bottiglie.',
    details: [
      'Minimo 10 persone',
      '1 Prosecco',
      '2 Distillati Base',
      'Tavolo riservato',
    ],
  },
];

export const scheduleRows = [
  {
    item: 'Veglione di Capodanno',
    format: '31 Dicembre 2026 · Notte di San Silvestro',
    access: 'Ingresso selezionato',
    note: 'Apertura ore 01:00',
  },
  {
    item: 'Programmazione weekend',
    format: 'Ogni Venerdì e Sabato · Disco e Bar',
    access: 'Acri (CS)',
    note: '22:00 – 03:00',
  },
  {
    item: 'Ritiro prevendite',
    format: 'Concordato direttamente con lo staff per luogo e orario',
    access: '389 144 4555',
    note: 'WhatsApp diretto',
  },
  {
    item: 'Ente e sede',
    format: 'Associazione NICE Club · Via Aldo Moro 171, 87041 Acri (CS)',
    access: 'Senza scopo di lucro',
    note: 'Instagram @nice87041',
  },
];

export const galleryImages = [
  {
    src: '/images/nice-club-dancefloor.jpg',
    width: 576,
    height: 1024,
    alt: 'Pista da ballo e tralicci illuminati di rosso al NICE Unusual Club',
  },
  {
    src: '/images/disco-ball-david-vega.jpg',
    width: 1920,
    height: 2880,
    alt: 'Sfera a specchi illuminata da luci calde e rosse nella notte del club',
  },
  {
    src: '/images/dark-dj-turntable-hand-music-revised-2019.jpg',
    width: 1024,
    height: 683,
    alt: 'Console DJ illuminata di rosso e viola durante la selezione musicale',
  },
  {
    src: '/images/daedelus-flagstaff-az-october-2014-the-light.jpg',
    width: 1024,
    height: 1024,
    alt: 'Fasci di luce scenica attraverso la foschia in sala buia',
  },
  {
    src: '/images/sparkler.jpg',
    width: 1920,
    height: 1440,
    alt: 'Scintille dorate per il brindisi di mezzanotte del 31 dicembre',
  },
  {
    src: '/images/a-tall-clear-glass-filled-with-a.jpg',
    width: 1542,
    height: 2048,
    alt: 'Cocktail servito su tavolo scuro per la serata di Capodanno',
  },
];

export const imageCredits = [
  {
    title: 'Watergate Nightclub Berlin LED Lights',
    author: 'foldscheap',
    licence: 'CC0',
    licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/deed.en/',
    sourceUrl: 'https://commons.wikimedia.org/w/index.php?curid=90519951',
    platform: 'Wikimedia Commons',
  },
  {
    title: 'Disco Ball David Vega',
    author: 'David Vega',
    licence: 'CC BY 2.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/2.0/',
    sourceUrl: 'https://commons.wikimedia.org/w/index.php?curid=45579509',
    platform: 'Wikimedia Commons',
  },
  {
    title: 'Dark Dj Turntable Hand Music Revised 2019',
    author: 'chocolatedazzles',
    licence: 'CC BY 2.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/2.0/',
    sourceUrl: 'https://www.flickr.com/photos/186095195@N02/49294303172',
    platform: 'Flickr',
  },
  {
    title: 'Daedelus - Flagstaff AZ October 2014 - The Light Brigade',
    author: 'kevin dooley',
    licence: 'CC BY 2.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/2.0/',
    sourceUrl: 'https://www.flickr.com/photos/12836528@N00/15491106278',
    platform: 'Flickr',
  },
  {
    title: 'Sparkler',
    author: 'Gabriel Pollard',
    licence: 'CC BY-SA 2.5',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/2.5',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Sparkler.JPG',
    platform: 'Wikimedia Commons',
  },
  {
    title: 'Refreshing drink on dark tabletop',
    author: 'Chand Parvani',
    licence: 'CC0',
    licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    sourceUrl: 'https://wordpress.org/photos/photo/6456ae4718/',
    platform: 'WordPress Photo Directory',
  },
];

import rawConfig from '../../site.config.json';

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
    summary: 'Assicurati il tuo ingresso per festeggiare con noi l’arrivo del nuovo anno.',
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
    summary: 'Pacchetto tavolo riservato per gruppi da almeno 10 persone.',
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
    summary: 'Pacchetto tavolo riservato per festeggiare insieme in uno spazio dedicato.',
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
    item: 'Prevendita ingresso',
    format: '1 ingresso + 1 cocktail Premium',
    access: '€ 30,00',
    note: 'Consegna via WhatsApp',
  },
  {
    item: 'Champagne Experience',
    format: '1 Champagne + 1 Distillato Premium',
    access: 'Min. 10 persone',
    note: 'Tavolo riservato',
  },
  {
    item: 'Prosecco Experience',
    format: '1 Prosecco + 2 Distillati Base',
    access: 'Min. 10 persone',
    note: 'Tavolo riservato',
  },
  {
    item: 'Bottiglie aggiuntive',
    format: 'Personalizza la tua esperienza',
    access: 'Su richiesta',
    note: 'In prenotazione',
  },
  {
    item: 'Notte di Capodanno',
    format: '31 Dicembre 2026 — Veglione Capodanno 2027',
    access: 'NICE | Unusual Club',
    note: 'Apertura ore 01:00',
  },
  {
    item: 'Serate settimanali',
    format: 'Ogni Venerdì e Sabato · Disco e Bar',
    access: 'Acri (CS)',
    note: '22:00 – 03:00',
  },
  {
    item: 'Assistenza e consegna',
    format: 'Modalità, luogo e orario prevendite',
    access: '389 144 4555',
    note: 'Staff su WhatsApp',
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

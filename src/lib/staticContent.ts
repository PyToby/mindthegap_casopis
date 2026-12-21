/** Fixed site content that does not need the database. */

export const SITE_MARK_URL = '/uploads/seed-mark.svg';
export const GLOSSARY_START = '2026-12-01';

export const SECTIONS = [
  {
    key: 'tech',
    name: 'AI & TECH',
    description: 'Umělá inteligence, technologické firmy, startupy a automatizace. Jak mění práci a ekonomiku?',
    isSpecial: false,
  },
  {
    key: 'trh',
    name: 'TRH',
    description: 'Akcie, indexy, měnová politika a události, které hýbou cenami.',
    isSpecial: false,
  },
  {
    key: 'firma',
    name: 'FIRMA POD LUPOU',
    description: 'Jak firmy vydělávají, v čem mají náskok a kde se skrývají rizika.',
    isSpecial: false,
  },
  {
    key: 'tyden',
    name: '+/− POSLEDNÍHO TÝDNE',
    description: 'Kdo získává a kdo ztrácí, když se ve světě byznysu mění podmínky.',
    isSpecial: false,
  },
  {
    key: 'vyzkum',
    name: 'MĚSÍČNÍ VÝZKUM',
    description: 'Otázky, dotazníky a metodika vlastních šetření MIND THE GAP.',
    isSpecial: true,
  },
  {
    key: 'cesko',
    name: 'ČESKO',
    description: 'Domácí ekonomika, české firmy a lidé, kteří je zakládají.',
    isSpecial: true,
  },
  {
    key: 'rozhovor',
    name: 'ROZHOVOR',
    description: 'Otázky pro zakladatele, podnikatele a lidi z technologií. V betě tu najdeš přípravy rozhovorů bez smyšlených odpovědí.',
    isSpecial: true,
  },
];

export const STATIC_PAGES: Record<string, { title: string; body: string }> = {
  'o-nas': {
    title: 'O nás',
    body: 'Proč může firma růst a přitom jí docházejí peníze? Kdo vydělává na každé odpovědi chatbota? MIND THE GAP je nezávislý český týdeník pro čtenáře, kteří chtějí rozumět ekonomice i bez slovníku v druhém okně.\n\nBeta 0.1 obsahuje ukázkové texty. Zdroje najdeš pod jednotlivými články. Vlastní výzkumy představujeme ve fázi návrhu.',
  },
  kontakt: {
    title: 'Kontakt',
    body: 'Kontaktní e-mail redakce ani profily na sociálních sítích zatím nejsou zveřejněné.',
  },
  podminky: {
    title: 'Podmínky použití',
    body: 'Beta slouží k vyzkoušení čtení, vyhledávání a hlasování. Ukázkové výpočty vysvětlují pojmy a nejsou investičním doporučením.\n\nV každé týdenní anketě lze hlasovat jednou za účet. Výsledek popisuje jen odpovědi zapojených čtenářů. Během testování se obsah i dostupnost mohou měnit.',
  },
  soukromi: {
    title: 'Ochrana osobních údajů',
    body: 'Profil MTG ukládá e-mail, uživatelské jméno, kontrolní hodnotu hesla a nastavení odběru. Údaje slouží k provozu profilu, hlasování a evidenci zájmu o newsletter. Nepoužívej skutečné přístupové údaje v testovacím provozu.\n\nU ankety se zveřejňují jen souhrny. Účet i odběr lze zrušit v profilu. Odevzdané hlasy po smazání profilu zůstávají v součtech. Samostatnou registraci k odběru můžeš zrušit přes profil se stejnou adresou.\n\nFotografie a písma se mohou načítat z externích serverů, které při tom mohou obdržet IP adresu. Beta neobsahuje reklamní analytiku.',
  },
};

export const POLL_QUESTIONS: { question: string; options: string[] }[] = [
  { question: 'Jak často sleduješ ekonomické zprávy?', options: ['Denně', 'Několikrát týdně', 'Občas', 'Vůbec'] },
  { question: 'Na co nejčastěji používáš AI?', options: ['Studium', 'Práce', 'Zábava', 'Nepoužívám ji'] },
  { question: 'Kolik měsíčně odkládáš na spoření nebo investice?', options: ['Nic', 'Do 500 Kč', 'Nad 500 až 2 000 Kč', 'Více než 2 000 Kč'] },
  { question: 'Co bys chtěl lépe pochopit?', options: ['Rozpočet', 'Akcie', 'Podnikání', 'Umělou inteligenci'] },
  { question: 'Kde se dozvídáš o nových firmách?', options: ['Média', 'Sociální sítě', 'Škola a práce', 'Od přátel'] },
  { question: 'Co by tě nejvíc motivovalo podnikat?', options: ['Vlastní nápad', 'Nezávislost', 'Příjem', 'Spolupráce s přáteli'] },
  { question: 'Jak si hlídáš výdaje?', options: ['V bankovní aplikaci', 'V tabulce', 'Na papíře', 'Nehlídám'] },
  { question: 'Jak často platíš v hotovosti?', options: ['Denně', 'Týdně', 'Výjimečně', 'Nikdy'] },
];

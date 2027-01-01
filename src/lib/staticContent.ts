/** Fixed site content that does not need the database. */

export const SITE_MARK_URL = '/img/mark.svg';

/** GA4 measurement ID, configured as a tag inside the GTM container. The app does not load gtag.js directly. */
export const GA_MEASUREMENT_ID = 'G-ZHSY39J5DM';
/** Google Tag Manager container ID. Leave empty to keep analytics off. */
export const GTM_CONTAINER_ID = 'GTM-5FS8BMH2';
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
    name: 'POD LUPOU',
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

/** Identification of the site operator. Fill in the [DOPLNIT: ...] values with real data. */
export const OPERATOR = {
  name: 'Tobiáš Radkovský',
  address: 'Parléřova 2, 169 00 Praha 6',
  email: 'support@mindthegapcasopis.cz',
  phone: '+420 777 906 405',
  dataEmail: 'support@mindthegap.cz',
  updated: '1. ledna 2027',
};

export const STATIC_PAGES: Record<string, { title: string; body: string }> = {
  'o-nas': {
    title: 'O nás',
    body: `Proč může firma růst a přitom jí docházejí peníze? Kdo vydělává na každé odpovědi chatbota? MIND THE GAP je nezávislý český týdeník pro čtenáře, kteří chtějí rozumět ekonomice i bez slovníku v druhém okně.

Web je ve fázi beta. Články označené jako „Ukázkový obsah“ jsou ilustrativní a nejde o zpravodajství o skutečných událostech. Zdroje najdeš pod jednotlivými články. Vlastní výzkumy představujeme ve fázi návrhu.

Web provozuje {{name}}, adresa {{address}}. Kontakt: {{email}}.`,
  },
  kontakt: {
    title: 'Kontakt',
    body: `Provozovatel webu

{{name}}
Adresa: {{address}}

Kontaktní e-mail: {{email}}
Telefon: {{phone}}

Žádosti o osobní údaje (přístup, oprava, výmaz): {{dataEmail}}

Dotazy k obsahu a stížnosti vyřizujeme nejpozději do 30 dnů od doručení. Odpovídáme v češtině.`,
  },
  podminky: {
    title: 'Obchodní podmínky',
    body: `Úvodní ustanovení

Tyto podmínky používání upravují používání webu MIND THE GAP (dále jen „web“). Web provozuje {{name}}, adresa {{address}} (dále jen „provozovatel“). Kontakt: {{email}}, {{phone}}.

Web je bezplatný zpravodajský web ve fázi beta. Obsahuje články, slovníček pojmů, ankety, diskusi, uživatelské účty a odběr newsletteru. Používáním webu souhlasíš s těmito podmínkami a se [zásadami ochrany osobních údajů](/soukromi).

Obsah a informace

Texty mají informativní povahu. Nejsou investičním, právním ani daňovým poradenstvím. Články označené jako „Ukázkový obsah“ jsou ilustrativní a nejde o zpravodajství o skutečných událostech. U článků uvádíme zdroje; za správnost převzatých informací ručí jejich původci.

Uživatelský účet

Účet může založit osoba starší 15 let. Uveď pravdivé údaje a chraň své přihlašovací údaje. Jeden uživatel má jeden účet. Účet můžeš kdykoli nenávratně smazat v nastavení profilu.

Diskuse

V diskusi nesmí být obsah nezákonný, urážlivý, nenávistný, podvodný ani spam. Zpráva může mít nejvýš 2 000 znaků a 3 odkazy. Provozovatel může zprávy mazat nebo skrýt a účet omezit, pokud porušuje tyto podmínky. Vkládáním zprávy dáváš provozovateli bezplatnou nevýhradní licenci zprávu zobrazit na webu. Za obsah zpráv odpovídáš ty.

Ankety

V každé týdenní anketě lze hlasovat jednou za účet. Výsledek popisuje jen odpovědi zapojených čtenářů a není reprezentativním průzkumem.

Newsletter

Odběr newsletteru je zdarma a je podmíněný potvrzením e-mailu. Odběr můžeš kdykoli zrušit odkazem v e-mailu nebo v profilu.

Duševní vlastnictví a licence obrázků

Texty, grafika, logo a design webu jsou dílem provozovatele nebo jsou použity na základě licence. Ilustrační fotografie označené jako vytvořené pomocí AI jsou původní ilustrace provozovatele. Písma Inter a IBM Plex Mono jsou použita pod licencí SIL Open Font License 1.1. Obsah webu můžeš sdílet odkazem a citovat s uvedením zdroje. Bez souhlasu nesmíš web automaticky stahovat ani přebírat celé články.

Reklamace a kontakt

Reklamaci nebo stížnost pošli na {{email}} nebo {{dataEmail}}. Vyřídíme ji nejpozději do 30 dnů od doručení.

Odpovědnost

Web poskytujeme tak, jak je. V beta fázi můžeme měnit obsah, funkce i dostupnost webu. Neodpovídáme za výpadky a za škodu způsobenou použitím informací z webu v rozsahu, který zákon dovoluje.

Závěrečná ustanovení

Podmínky se řídí českým právem. Podmínky můžeme měnit; u změn, které se týkají uživatelů, zveřejníme nové znění na této stránce a uvedeme datum účinnosti. Neplatné ustanovení nahradí platné ustanovení nejbližší svým účelem.

Účinné od {{updated}}.`,
  },
  soukromi: {
    title: 'Ochrana osobních údajů',
    body: `Správce osobních údajů

Správcem je {{name}}, adresa {{address}}. Kontakt pro ochranu osobních údajů: {{dataEmail}}.

Jaké údaje zpracováváme

- Při registraci a přihlášení: e-mail, uživatelské jméno, kontrolní hash hesla, nastavení odběru newsletteru, datum registrace a posledních změn.
- Při používání účtu: tvoje hlasování v anketách, zprávy a odpovědi v diskusi a označení „líbí se mi“.
- Při odběru newsletteru: e-mail, stav odběru, potvrzovací a odhlašovací token.
- Technické údaje: IP adresa a e-mail pro omezení počtu pokusů při registraci a přihlášení, technické záznamy serveru pro bezpečnost provozu.

Nesbíráme telefonní číslo ani adresu. Nepoužíváme reklamní nástroje ani profilování k reklamě a nepoužíváme automatizované rozhodování. Návštěvnost měříme přes Google Analytics 4 (načítaný přes Google Tag Manager) jen s tvým souhlasem.

Proč údaje zpracováváme a na jakém základě

- Plnění smlouvy (čl. 6 odst. 1 písm. b) GDPR): provoz účtu, diskuse, lajků a hlasování v anketách.
- Oprávněný zájem (čl. 6 odst. 1 písm. f) GDPR): ochrana webu, prevence zneužití, omezení počtu pokusů a technické záznamy.
- Souhlas (čl. 6 odst. 1 písm. a) GDPR): odběr newsletteru a zasílání e-mailů. Souhlas potvrzuješ odkazem v potvrzovacím e-mailu (double opt-in) a můžeš ho kdykoli odvolat odkazem v e-mailu nebo v profilu. Pro registraci účet potvrzuješ odkazem v e-mailu.

Jak dlouho údaje ukládáme

- Účet a jeho obsah: do smazání účtu v nastavení profilu. Smazáním účtu se odstraní i tvé zprávy, lajky, hlasy a odběr newsletteru.
- Přihlašovací relace: 30 dní od přihlášení nebo do odhlášení.
- Potvrzovací odkazy: 1 hodina (účet, obnova hesla), 24 hodiny (newsletter).
- Počítadla pokusů (IP adresa a e-mail): nejvýš 24 hodin.
- Odběr newsletteru: do odhlášení nebo smazání účtu.
- Technické záznamy serveru: nejvýš 30 dní.

Komu údaje předáváme

Údaje zpracovávají naši dodavatelé jako zpracovatelé podle čl. 28 GDPR: poskytovatel databáze a úložiště obrázků Supabase, poskytovatel hostingu a sítě Cloudflare, poskytovatel odesílání e-mailů Rosti.cz (SMTP server cow1.rosti.cz), poskytovatel serveru Rosti.cz a po tvém souhlasu také Google Ireland Limited pro Google Analytics 4 a Google Tag Manager. Cloudflare Workers AI používáme výhradně pro návrhy pojmů do slovníčku z redakčních dat, nikoli pro osobní údaje uživatelů.

Databáze a obrázky jsou uložené u Supabase v Irsku (EU). Google Analytics předává údaje Googlu do USA; toto předání kryje rámec EU–USA pro ochranu osobních údajů (Data Privacy Framework). Osobní údaje neprodáváme.

Veřejný obsah

Uživatelské jméno, zprávy v diskusi, odpovědi a počet lajků jsou veřejné. Do diskuse nepiš citlivé ani osobní údaje své ani jiných lidí. Ankety zveřejňují jen souhrnné výsledky.

Tvoje práva

Máš právo na přístup k údajům, jejich opravu, výmaz, omezení zpracování, přenositelnost a právo vznést námitku proti zpracování na základě oprávněného zájmu. Souhlas s newsletterem můžeš kdykoli odvolat. Účet můžeš smazat sám v profilu. U ostatních žádostí napiš na {{dataEmail}}; vyřídíme je nejpozději do 1 měsíce. Máš právo podat stížnost u Úřadu pro ochranu osobních údajů, Pplk. Sochora 27, 170 00 Praha 7, [uoou.gov.cz](https://www.uoou.gov.cz).

Cookies a ukládání v prohlížeči

Web používá technické a funkční cookies a úložiště prohlížeče. Pro měření návštěvnosti používáme Google Analytics 4 a Google Tag Manager, ale jen po tvém předchozím souhlasu. Souhlas můžeš kdykoli odvolat. Podrobnosti a seznam cookies najdeš na stránce [Cookies](/cookies).

Zabezpečení a děti

Údaje chráníme šifrovaným přenosem, hašováním hesel a omezením přístupu. Web není určený dětem mladším 15 let. Pokud zjistíš, že účet vytvořil někdo mladší, napiš nám a účet odstraníme.

Závěrečná ustanovení

Zásady můžeme aktualizovat. Nové znění zveřejníme na této stránce s datem účinnosti. Účinné od {{updated}}.`,
  },
  cookies: {
    title: 'Cookies a ukládání dat v prohlížeči',
    body: `Co jsou cookies

Cookies jsou malé soubory, které web ukládá do tvého prohlížeče. Vedle cookies používáme i místní úložiště prohlížeče (localStorage a sessionStorage). Všechny tyto technologie zpracovávají údaje v tvém zařízení. Podle § 89 odst. 3 zákona č. 127/2005 Sb., o elektronických komunikacích, potřebujeme předchozí prokazatelný souhlas pro cokoli, co není nezbytně nutné pro fungování služby, kterou jsi výslovně vyžádal.

Musíš dát souhlas s cookies?

Web používá technické a funkční cookies, které jsou nezbytné pro přihlášení, odběr newsletteru a uložení tvé volby vzhledu. Ty nepotřebují souhlas. Pro měření návštěvnosti používáme Google Analytics 4 a Google Tag Manager. Ty ukládají analytické cookies, a proto je načteme až poté, co klikneš na „Přijmout vše“. Dokud nesouhlasíš, žádné analytické cookies se neuloží. Svou volbu můžeš kdykoli změnit tlačítkem „Nastavení cookies“ v patičce.

| Název | Kde | Účel | Kategorie | Doba |
| --- | --- | --- | --- | --- |
| mtg_session | cookie | Přihlášení do uživatelského účtu | Nezbytná | 30 dní |
| mtg_nl | cookie | Zobrazení stavu odběru newsletteru | Funkční, po přihlášení k odběru | 1 rok |
| mtg-theme | localStorage | Zapamatování zvoleného světlého nebo tmavého vzhledu | Funkční, po kliknutí na přepínač | Do vymazání prohlížeče |
| mtg-nl-dismissed | sessionStorage | Skrytí nabídky newsletteru do konce relace | Funkční | Do zavření karty |
| mtg-consent | localStorage | Zapamatování tvé volby souhlasu s analytickými cookies | Nezbytná | Do vymazání prohlížeče |
| _ga, _ga_<ID> | cookie | Měření návštěvnosti přes Google Analytics 4, jen po souhlasu | Analytická | Až 2 roky |

Souhlas s cookies

Cookie mtg_session je technická a potřebná pro fungování účtu. Cookie mtg_nl nastavíme jen po tvém výslovném odběru newsletteru a po odhlášení nebo odhlášení odběru ji smažeme. Volbu vzhledu ukládáme jen poté, co ji sám změníš. Cookie mtg-consent ukládá jen tvoji volbu souhlasu, abychom se neptali pořád dokola. Tyto technologie nejsou používané ke sledování ani k reklamě.

Analytické a reklamní nástroje

Pro měření návštěvnosti používáme Google Analytics 4 a Google Tag Manager od společnosti Google. Skripty se načtou až po tvém souhlasu s analytickými cookies. Souhlas je dobrovolný a můžeš ho kdykoli odvolat tlačítkem „Nastavení cookies“ v patičce; po odvolání smažeme analytické cookies a stránku znovu načteme bez Analytics. Tlačítko „Odmítnout“ je hned vedle tlačítka „Přijmout vše“ ve stejné vrstvě. Reklamní ani profilovací nástroje nepoužíváme.

Služby a obsah třetích stran

Písma, styly a skripty načítáme z našeho serveru, ne z externích sítí. Fotografie mohou být uložené v úložišti Supabase; při jejich načtení obdrží tento poskytovatel technické údaje, typicky IP adresu, jako každý server. Po udělení souhlasu načítáme Google Analytics 4 a Google Tag Manager od Googlu, které při tom obdrží IP adresu a údaje o návštěvě. Data Google zpracovává také mimo EU; předání kryje rámec EU–USA pro ochranu osobních údajů (Data Privacy Framework). Nevkládáme do webu sledovací pixely ani pluginy sociálních sítí. Odkazy na sociální sítě jsou jen obyčejné odkazy.

Jak cookies smazat

Cookies a úložiště můžeš kdykoli smazat v nastavení prohlížeče. Odhlášením nebo odhlášením odběru newsletteru smažeme cookie mtg_nl. Smazáním účtu se zruší odběr a odstraní se i cookie mtg_nl.

Kontakt

Dotazy k cookies a osobním údajům posílej na {{dataEmail}}. Více o zpracování údajů najdeš v [zásadách ochrany osobních údajů](/soukromi).`,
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

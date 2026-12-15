import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pages = ['', 'about', 'producers', 'mentors', 'authors', 'speakers', 'events', 'participate', 'press', 'shop'];
const locales = {
  es: { html: 'es-MX', og: 'es_MX', file: 'translations/es.json' },
  it: { html: 'it', og: 'it_IT', file: 'translations/it.json' },
  vi: { html: 'vi', og: 'vi_VN', file: 'translations/vi.json' }
};

const domain = 'https://womeninwineandspirit.com';

function sourceFile(page) {
  return path.join(root, page, 'index.html');
}

function localizedUrl(locale, page) {
  return `${domain}/${locale}/${page ? `${page}/` : ''}`;
}

function replaceRelativePaths(html, page) {
  const from = page ? '../' : './';
  const to = page ? '../../' : '../';
  const shared = ['assets/', 'js/', 'data/', 'styles.css'];
  for (const resource of shared) {
    html = html.replaceAll(`href="${from}${resource}`, `href="${to}${resource}`)
      .replaceAll(`src="${from}${resource}`, `src="${to}${resource}`);
  }
  if (!page) html = html.replaceAll('href="styles.css', 'href="../styles.css');
  return html;
}

function translate(html, dictionary) {
  const translateValue = value => {
    const leading = value.match(/^\s*/)?.[0] ?? '';
    const trailing = value.match(/\s*$/)?.[0] ?? '';
    const normalized = value.trim().replace(/\s+/g, ' ');
    return dictionary[normalized] ? `${leading}${dictionary[normalized]}${trailing}` : value;
  };

  html = html.replace(/>([^<>]+)</g, (_, value) => `>${translateValue(value)}<`);
  html = html.replace(/\b(aria-label|title|placeholder|alt|content)="([^"]*)"/g, (match, attribute, value) => {
    return dictionary[value] ? `${attribute}="${dictionary[value]}"` : match;
  });
  return html;
}

function addAlternates(html, locale, page) {
  const links = [
    `<link rel="alternate" hreflang="en" href="${localizedUrl('', page).replace(`${domain}//`, `${domain}/`)}">`,
    `<link rel="alternate" hreflang="es-MX" href="${localizedUrl('es', page)}">`,
    `<link rel="alternate" hreflang="it" href="${localizedUrl('it', page)}">`,
    `<link rel="alternate" hreflang="vi" href="${localizedUrl('vi', page)}">`,
    `<link rel="alternate" hreflang="x-default" href="${localizedUrl('', page).replace(`${domain}//`, `${domain}/`)}">`
  ].join('\n  ');
  html = html.replace(/<link rel="canonical"[^>]+>/, `<link rel="canonical" href="${localizedUrl(locale, page)}">\n  ${links}`);
  return html;
}

function localizeMetadata(html, locale, config, page) {
  html = html.replace('<html lang="en">', `<html lang="${config.html}">`)
    .replace('<html lang="en"><head>', `<html lang="${config.html}"><head>`)
    .replaceAll('content="en_US"', `content="${config.og}"`)
    .replaceAll('"inLanguage": "en"', `"inLanguage": "${config.html}"`)
    .replaceAll(`${domain}/${page ? `${page}/` : ''}`, localizedUrl(locale, page));
  return addAlternates(html, locale, page);
}

function localizeEventLinks(html, locale) {
  return html.replaceAll('https://winesexperience.com/ho-chi-minh-city-wine-expo-2027', `https://winesexperience.com/${locale}/ho-chi-minh-city-wine-expo-2027`)
    .replaceAll('https://winesexperience.com/london-wine-expo-2027', `https://winesexperience.com/${locale}/london-wine-expo-2027`)
    .replaceAll('https://winesexperience.com/mexico-city-wine-expo-2027', `https://winesexperience.com/${locale}/mexico-city-wine-expo-2027`);
}

for (const [locale, config] of Object.entries(locales)) {
  const dictionary = JSON.parse(fs.readFileSync(path.join(root, config.file), 'utf8'));
  for (const page of pages) {
    let html = fs.readFileSync(sourceFile(page), 'utf8');
    html = replaceRelativePaths(html, page);
    html = localizeMetadata(html, locale, config, page);
    html = localizeEventLinks(html, locale);
    html = translate(html, dictionary);
    const targetDir = path.join(root, locale, page);
    fs.mkdirSync(targetDir, { recursive: true });
    fs.writeFileSync(path.join(targetDir, 'index.html'), html);
  }
}

console.log(`Built ${Object.keys(locales).length * pages.length} localized pages.`);

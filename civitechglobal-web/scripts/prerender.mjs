#!/usr/bin/env node
/**
 * Prerenders the public routes of the built SPA into static HTML files.
 *
 * Why: the app shell in dist/index.html is byte-identical for every route —
 * titles, descriptions, canonical and hreflang links are all written at
 * runtime by useDocumentTitle. Google executes the scripts and sees them;
 * every crawler and link preview that does not (Telegram, WhatsApp, most
 * non-Google bots) sees one generic page. This script renders each route in
 * a real browser after `vite build` and writes the rendered HTML next to the
 * shell, so nginx's `try_files $uri $uri/ /index.html` serves the
 * route-specific HTML to anything that asks for it.
 *
 * Usage:  npm run build && npm run prerender
 *
 * Mirrors scripts/build-sitemap.mjs: same pages, same locales, same href
 * rules. When a public route is added or removed, update both.
 */
import { createServer } from 'node:http';
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  statSync,
  readdirSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIST = resolve(HERE, '..', 'dist');
const PORT = 4173;

/** Mirrors src/i18n/locales.ts and build-sitemap.mjs. */
const LOCALES = ['fa', 'en', 'tr', 'de', 'fr', 'es'];
const DEFAULT_LOCALE = 'fa';

/** Mirrors the PAGES array in scripts/build-sitemap.mjs. */
const PAGES = [
  '/',
  '/services',
  '/start-project',
  '/jobs',
  '/projects',
  '/programs',
  '/books',
  '/consult',
  '/experts',
  '/pricing',
  '/portfolio',
  '/customers',
  '/partners',
  '/volunteer',
  '/join',
  '/about',
  '/team',
  '/insurance',
  '/contact',
  // The blog index exists in every locale, like the pages above.
  '/blog',
  // The help centre's index. The guide pages themselves are not prerendered:
  // there are over two hundred of them, which would more than double the
  // build, and each guide's text is already in the prerendered HTML of the
  // module page it belongs to. They are in the sitemap for crawlers that run
  // scripts.
  '/help',
  '/privacy',
  // The app's download page. Its links come from the API after load; the
  // prerendered copy carries the title and description for link previews.
  '/app',
];

/**
 * Blog articles, read from the same Markdown files the app bundles — see
 * scripts/build-sitemap.mjs for the why. Articles are Persian-first: fa-only
 * URLs, no locale expansion.
 */
function blogArticleRoutes() {
  const dir = resolve(HERE, '..', 'src', 'content', 'blog');
  try {
    return readdirSync(dir)
      .filter((name) => name.endsWith('.md'))
      .map((name) => {
        const raw = readFileSync(resolve(dir, name), 'utf8');
        const slug = /slug:\s*(.+)/.exec(raw)?.[1]?.trim() ?? '';
        // The language lives in the filename — see src/content/blog.ts — and
        // each edition has its own address, so each is prerendered.
        const suffix = /\.([a-z]{2})\.md$/.exec(name);
        return { slug, locale: suffix ? suffix[1] : 'fa' };
      })
      .filter((post) => post.slug)
      .map(({ slug, locale }) => {
        // Persian owns the root, as everywhere else on the site; the other
        // languages sit under their prefix. Mirrors localeHref.
        const prefix = locale === 'fa' ? '' : `/${locale}`;
        return {
          url: `${prefix}/blog/${slug}`,
          out: join(DIST, ...(locale === 'fa' ? [] : [locale]), 'blog', slug, 'index.html'),
        };
      });
  } catch {
    return [];
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
  '.gz': 'application/gzip',
  '.br': 'application/octet-stream',
  '.json': 'application/json',
};

function routes() {
  return [
    ...PAGES.flatMap((path) =>
      LOCALES.map((locale) => ({
        // The URL the browser visits.
        url: locale === DEFAULT_LOCALE ? path : `/${locale}${path === '/' ? '' : path}`,
        // Where the rendered HTML lands inside dist. nginx serves
        // `try_files $uri $uri/ /index.html`, so $uri/ resolves these.
        out:
          locale === DEFAULT_LOCALE
            ? join(DIST, path, 'index.html')
            : join(DIST, locale, path, 'index.html'),
      }))
    ),
    ...blogArticleRoutes(),
    // Static intent landings, Persian-first (see scripts/build-sitemap.mjs).
    { url: '/insurance/third-party', out: join(DIST, 'insurance', 'third-party', 'index.html') },
  ];
}

/** A tiny static server for dist/ — `vite preview` would do, minus the API. */
function serveDist() {
  const server = createServer((req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    let file = join(DIST, urlPath);
    if (!existsSync(file) || statSync(file).isDirectory()) {
      // As nginx does: the neutral shell, never the prerendered home page.
      file = join(DIST, SHELL);
    }
    try {
      const body = readFileSync(file);
      const ext = file.slice(file.lastIndexOf('.'));
      res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  return new Promise((resolvePromise) => server.listen(PORT, () => resolvePromise(server)));
}

/** Chrome/Edge on this machine — no Chromium download (puppeteer-core). */
function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    // Linux, which is where this actually runs that matters: the image build.
    // Alpine's chromium package has moved the binary between releases, so both
    // names are tried rather than pinning the one this week's image happens to
    // ship.
    '/usr/bin/chromium-browser',
    '/usr/bin/chromium',
    '/usr/bin/google-chrome',
  ].filter(Boolean);
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) {
    throw new Error('No Chrome or Edge found. Set CHROME_PATH to a browser executable.');
  }
  return found;
}

/**
 * The neutral shell, kept before the home page overwrites index.html.
 *
 * nginx falls back to a shell for every address with no prerendered file of
 * its own: insurance products, help guides, listings. It used to fall back
 * to index.html, which by then is the prerendered home page, so each of those
 * pages arrived declaring the home page's title, description, language and
 * canonical link. Google took them at their word: Search Console filed them
 * as duplicates of the home page, and a product page was shown for its
 * Turkish address instead of its own. The raw shell names no canonical, so
 * the page's own, written when it renders, is the only one there is.
 */
const SHELL = 'app-shell.html';

function keepShell() {
  const index = join(DIST, 'index.html');
  const shell = join(DIST, SHELL);
  const html = readFileSync(index, 'utf8');
  // Only the untouched build output: a second run must not save the
  // prerendered home page as the "neutral" shell.
  if (html.includes('rel="canonical"')) {
    if (!existsSync(shell)) throw new Error('index.html is already prerendered and no shell was kept');
    return;
  }
  writeFileSync(shell, html);
}

async function main() {
  keepShell();
  const server = await serveDist();
  console.log(`serving dist/ on :${PORT}, launching ${findBrowser()}`);

  const browser = await puppeteer.launch({
    executablePath: findBrowser(),
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-background-networking',
      `--user-data-dir=${join(DIST, '..', '.prerender-profile')}`,
    ],
  });
  console.log('browser up');

  const failures = [];
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });

    /*
     * Only our own files load; anything from another host is refused at once.
     *
     * The page shows the Enamad trust seal, an <img> from trustseal.enamad.ir.
     * From the production host in Iran it answers immediately; from CI's
     * runners abroad it hangs for twenty seconds or more, and since 'load'
     * waits for every image, every route waited with it. 107 of 211 routes
     * timed out in CI that way, and the build failed after 73 minutes. The
     * snapshot needs the <img> tag, which stays in the HTML, not the picture.
     */
    await page.setRequestInterception(true);
    page.on('request', (request) => {
      const { hostname } = new URL(request.url());
      if (hostname === 'localhost' || hostname === '127.0.0.1' || request.url().startsWith('data:')) {
        request.continue();
      } else {
        request.abort();
      }
    });

    for (const route of routes()) {
      try {
        // 'load' rather than 'networkidle0': pages hit /api/, which this
        // static server does not have, and a query client retrying against a
        // dead endpoint can keep the network busy past any idle window.
        await page.goto(`http://localhost:${PORT}${route.url}`, {
          waitUntil: 'load',
          timeout: 30_000,
        });
        /*
         * Wait for this route, not for a fixed time.
         *
         * A fixed 1.2 s used to stand here, and on the production host it was
         * not enough for a lazy route's chunk to arrive: the page still showed
         * the fallback shell — which, by then, is the home page this script had
         * already prerendered into dist/index.html — and that HTML was saved as
         * /start-project, /fr/jobs and /projects, home title and all. The
         * canonical link is written by the route's own useDocumentTitle with
         * its own path, so once it names this address the route has rendered.
         * A route that never gets there fails the build rather than shipping
         * another page's head.
         */
        const expected = route.url.replace(/\/+$/, '') || '/';
        await page.waitForFunction(
          (path) => {
            const href = document.querySelector('link[rel="canonical"]')?.getAttribute('href');
            if (!href) return false;
            return (new URL(href).pathname.replace(/\/+$/, '') || '/') === path;
          },
          { timeout: 30_000, polling: 100 },
          expected
        );
        // Then a beat for what renders after the route itself: the page's
        // guide, which arrives as its own language chunk, and the fonts.
        await new Promise((wait) => setTimeout(wait, 1500));
        const html = await page.content();

        /*
         * A page with no canonical is not a page worth publishing.
         *
         * The app writes canonical, hreflang and og:url only when it knows its
         * own origin, and the origin arrives as a build argument. An image
         * built without one therefore prerenders perfectly valid HTML carrying
         * none of its indexing metadata — which is what shipped, unnoticed,
         * because every page looked right and every test passed. The build now
         * refuses it, which is the only place this can be caught.
         */
        const canonical = html.match(/<link rel="canonical" href="([^"]*)"/)?.[1];
        if (!canonical || /localhost|127\.0\.0\.1/.test(canonical)) {
          throw new Error(
            `canonical is ${canonical ? `"${canonical}"` : 'missing'} — ` +
              'VITE_CANONICAL_ORIGIN was not set at build time'
          );
        }

        mkdirSync(dirname(route.out), { recursive: true });
        writeFileSync(route.out, html);

        const title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '(no title)';
        console.log(`✓ ${route.url.padEnd(20)} → ${route.out.replace(DIST, 'dist')}  | ${title}`);
      } catch (error) {
        failures.push(route.url);
        console.error(`✗ ${route.url}: ${error.message}`);
      }
    }
  } finally {
    await browser.close();
    server.close();
  }

  if (failures.length) {
    console.error(`\n${failures.length} route(s) failed: ${failures.join(', ')}`);
    process.exit(1);
  }
  console.log(`\nPrerendered ${routes().length} pages.`);
}

main();

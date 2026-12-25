import { Router } from 'express';
import authRoutes from './auth.routes.js';
import phoneRoutes from './phone.routes.js';
import requestRoutes from './request.routes.js';
import dashboardRoutes from './dashboard.routes.js';
import insuranceRoutes from './insurance.routes.js';
import adminRoutes from './admin.routes.js';
import projectRoutes from './project.routes.js';
import contactRoutes from './contact.routes.js';
import teamRoutes from './team.routes.js';
import showcaseRoutes from './showcase.routes.js';
import capabilitiesRoutes from './capabilities.routes.js';
import consultationRoutes from './consultation.routes.js';
import i18nRoutes from './i18n.routes.js';
import telemetryRoutes from './telemetry.routes.js';
import marketplaceRoutes from './marketplace.routes.js';
import tradeMasterRoutes from './trademaster.routes.js';
import jobsRoutes from './jobs.routes.js';
import workRoutes from './work.routes.js';
import bookshopRoutes from './bookshop.routes.js';
import demoRoutes from './demo.routes.js';
import resumeRoutes from './resume.routes.js';
import trackRoutes from './track.routes.js';
import sitemapRoutes from './sitemap.routes.js';
import pushRoutes from './push.routes.js';
import billingRoutes from './billing.routes.js';
import paymentsRoutes from './payments.routes.js';
import cryptoRoutes from './crypto.routes.js';
import programsRoutes from './programs.routes.js';
import siteRoutes from './site.routes.js';
import businessRoutes from './business.routes.js';
import eventRoutes from './events.routes.js';
import scorecardRoutes from './scorecard.routes.js';

const router = Router();

router.use('/auth', authRoutes);
// The account's phone and SMS password reset; see phone.routes.ts.
router.use('/auth', phoneRoutes);
// Admin-side queue: list, assign, progress an enquiry. Was /leads; renamed with
// the model it serves. The 'leads' permission string is unchanged — see
// request.routes.ts for why.
router.use('/requests', requestRoutes);
router.use('/admin/dashboard', dashboardRoutes);
// The weekly scorecard (W8). Before '/admin' for the same reason as the demo
// routes below: that router demands the 'users' permission of everything
// under it, and the scorecard's readers hold 'analytics'.
router.use('/admin/scorecard', scorecardRoutes);
// Before '/admin': that router applies authenticate to everything under it, so
// mounted after, a request here would be answered 401 by it rather than 404 by
// the production guard below — which is the difference between 'this does not
// exist' and 'this exists, bring a token'.
router.use('/admin/demo', demoRoutes);
router.use('/admin', adminRoutes);
// Public: catalog, phone verification, submission, tracking.
router.use('/insurance', insuranceRoutes);
// Software project enquiries: public intake and tracking, admin triage and
// proposals. The main service line, so it sits alongside insurance rather
// than under it.
router.use('/projects', projectRoutes);
// Public contact form, and the inbox behind it.
router.use('/contact', contactRoutes);

// The public "تیم ما" page, and the super admin's control over it.
router.use('/team', teamRoutes);

// Runtime settings of the public site — the social/shortcut rail today.
// Read publicly by every page, written only by the super admin.
router.use('/site', siteRoutes);

// The club of experts, and the consultations they give.
router.use('/consult', consultationRoutes);

// The customers club, the partners page and the projects page.
router.use('/showcase', showcaseRoutes);

// What this deployment can do — read before offering email or SMS steps.
router.use('/capabilities', capabilitiesRoutes);

// The mobile app's phones, for pushing notifications to.
router.use('/push', pushRoutes);

// Which language to open in, for a visitor who has not chosen one.
router.use('/i18n', i18nRoutes);
// Talent intake: CV in, tracking code out, and the pile behind it.
router.use('/resumes', resumeRoutes);
// One box for any tracking code, whichever intake issued it.
router.use('/track', trackRoutes);

// The dynamic half of the sitemap: catalog products and open marketplace
// listings. Served by nginx at /sitemap-extras.xml.
router.use('/sitemap', sitemapRoutes);

// The job and freelance boards, their selling-only verification gate, and
// their queues.
router.use('/market', marketplaceRoutes);

// TradeMaster: shops and their catalogues. Every route inside answers 404
// unless FEATURE_TRADEMASTER is on, so mounting it here does not expose it.
router.use('/trademaster', tradeMasterRoutes);

// The job board's second generation: company pages, saved jobs, alerts and
// matching. Every route answers 404 unless FEATURE_JOBS_V2 is on.
router.use('/jobs', jobsRoutes);

// The freelance side's second generation: the service catalogue, talent,
// invitations, NDAs, alerts and timesheets. Every route answers 404 unless
// FEATURE_PROJECTS_V2 is on.
router.use('/work', workRoutes);

// The book market's second generation: the catalogue, offers with photos,
// purchase requests and their threads. Every route answers 404 unless
// FEATURE_BOOKS_V2 is on.
router.use('/bookshop', bookshopRoutes);

router.use('/billing', billingRoutes);

// The shared Business record's staff side: one merchant's footprint, and the
// team that runs it. Not under /trademaster — the footprint spans modules
// that are not behind the trademaster flag.
router.use('/businesses', businessRoutes);

// The public event beacon: views, calls and clicks on a business's pages,
// feeding the weekly merchant report. Unauthenticated; see events.routes.ts.
router.use('/events', eventRoutes);

// The payment gateway's callback: unauthenticated by design — the buyer
// arrives from the gateway's redirect, possibly with no session at all.
router.use('/payments', paymentsRoutes);
router.use('/crypto', cryptoRoutes);

// Courses, internships and other programs, and registering in them.
router.use('/programs', programsRoutes);

// Browser error reports and the Prometheus scrape endpoint. Mounted at the
// root of /api rather than under a prefix: /api/metrics is where a scraper
// looks, and /api/client-errors is quoted in the browser bundle.
router.use('/', telemetryRoutes);

export default router;

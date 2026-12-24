import { Outlet } from 'react-router';
import {
  Package,
  BarChart3,
  BookOpen,
  Bitcoin,
  Briefcase,
  Building2,
  ClipboardList,
  Code2,
  Database,
  FileText,
  FolderGit2,
  FolderKanban,
  FolderTree,
  Gavel,
  GraduationCap,
  Handshake,
  Inbox,
  LayoutDashboard,
  Mail,
  MessageCircle,
  ScrollText,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  Sparkles,
  SquarePlus,
  Store,
  Tags,
  UserPlus,
  UserRound,
  Users,
  UsersRound,
  Layers,
  Library,
  Link2,
  School,
  BadgeDollarSign,
  CalendarCheck,
  CreditCard,
  HandCoins,
  MessageSquareText,
  KeyRound,
} from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { useAuth } from '@/contexts/AuthProvider';
import { useWorkload } from '@/api/admin';
import { AppShell } from '@/components/app/AppShell';
import type { NavItem, NavModule, NavSection } from '@/components/app/navigation';
import type { QueueKey } from '@/types/admin';
import { features } from '@/lib/features';

/**
 * The admin panel's navigation, as modules on the rail and screens in the
 * sidebar.
 *
 * A super admin reaches everything; an admin reaches what it was granted. A
 * screen the reader cannot open is not listed, and a module left with nothing
 * in it is not shown — otherwise the links that are not theirs answer 403,
 * which reads as the site being broken rather than as access they do not have.
 */
export function AdminLayout() {
  const { t } = useLocale();
  const n = t.dashNav;
  const { user } = useAuth();
  const { data: workload } = useWorkload(Boolean(user));

  const isSuper = user?.role === 'SUPER_ADMIN';
  const can = (permission: string) => isSuper || (user?.permissions ?? []).includes(permission);
  const open = (key: QueueKey) => workload?.queues[key]?.open;

  /** One entry per queue, used both in its own module and in "waiting on you". */
  const queue = {
    projects: { to: '/admin/projects', label: t.proposal.adminTitle, icon: <Code2 />, count: open('projects') },
    resumes: { to: '/admin/resumes', label: t.join.adminTitle, icon: <UserPlus />, count: open('resumes') },
    programme: {
      to: '/admin/programme',
      label: t.volunteer.adminTitle,
      icon: <GraduationCap />,
      count: open('programme'),
    },
    insurance: { to: '/admin/requests', label: t.admin.requests, icon: <ClipboardList />, count: open('insurance') },
    messages: { to: '/admin/messages', label: t.contact.inboxTitle, icon: <Mail />, count: open('messages') },
    verification: {
      to: '/admin/verifications',
      label: t.market.queueVerifications,
      icon: <ShieldCheck />,
      count: open('verification'),
    },
    jobPosts: { to: '/admin/job-postings', label: t.market.queueJobs, icon: <Briefcase />, count: open('jobPosts') },
    applications: {
      to: '/admin/applications',
      label: t.market.queueApplications,
      icon: <FileText />,
      count: open('applications'),
    },
    freelanceProjects: {
      to: '/admin/freelance-projects',
      label: t.market.queueProjects,
      icon: <FolderKanban />,
      count: open('freelanceProjects'),
    },
    bids: { to: '/admin/bids', label: t.market.queueBids, icon: <Gavel />, count: open('bids') },
    books: { to: '/admin/books', label: t.books.queueTitle, icon: <BookOpen />, count: open('books') },
    tradeMasterShops: {
      to: '/admin/trademaster/shops',
      // Exact: /shops/new is its own entry, and both lit up as one.
      end: true,
      label: t.trademaster.queueShops,
      icon: <Store />,
      count: open('tradeMasterShops'),
    },
    tradeMasterProducts: {
      to: '/admin/trademaster/products',
      label: t.trademaster.queueProducts,
      icon: <Package />,
      count: open('tradeMasterProducts'),
    },
    consultations: {
      to: '/admin/consultations',
      label: t.consult.queueTitle,
      icon: <MessageCircle />,
      count: open('consultations'),
    },
  } satisfies Partial<Record<QueueKey, NavItem>>;

  /**
   * Not a queue, so not in the map above: that one is keyed by QueueKey and
   * feeds "waiting on you", and a screen with no backlog would sit there
   * forever at zero. It still belongs beside the two queues in the sidebar —
   * filing the catalogue and judging what goes in it are the same desk's job.
   */
  const tradeMasterCategories: NavItem = {
    to: '/admin/trademaster/categories',
    label: t.categoryDesk.title,
    icon: <FolderTree />,
  };

  /** The guild list — what kind of business each shop is. Same desk, same permission. */
  /** The desk opens shops itself, for members or for the company. */
  const tradeMasterOpenShop: NavItem = {
    to: '/admin/trademaster/shops/new',
    label: t.trademaster.desk.openShop,
    icon: <SquarePlus />,
  };

  const tradeMasterGuilds: NavItem = {
    to: '/admin/trademaster/business-categories',
    label: t.trademaster.hub.guildDeskTitle,
    icon: <Tags />,
  };

  /** Company pages — not a queue; the jobs desk takes one down when it must. */
  const companies: NavItem = {
    to: '/admin/companies',
    label: t.jobs.companiesTitle,
    icon: <Building2 />,
  };

  /** One merchant's footprint across every module, with its team. */
  const businessOverview: NavItem = {
    to: '/admin/businesses',
    label: t.bizOverview.title,
    icon: <Store />,
  };

  const when = (condition: boolean, ...items: NavItem[]) => (condition ? items : []);

  // Everything with work waiting, busiest first — the overview module's
  // sidebar doubles as a to-do list across every desk the reader holds.
  const waiting = Object.values(queue)
    .filter((item) => (item.count ?? 0) > 0)
    .sort((a, b) => (b.count ?? 0) - (a.count ?? 0))
    .map((item) => ({ ...item, shortcut: true }));

  // A labelled section with nothing the reader may open is left out, so a
  // partly-granted admin never sees a heading over an empty list.
  const sections = (...list: NavSection[]) => list.filter((section) => section.items.length > 0);

  /**
   * Six modules on the rail, each split into a few labelled sections of two to
   * five screens. The marketplace used to be one unlabelled list of fifteen
   * screens; it is now one section per board, and the local market's desk —
   * five screens of its own — has a module of its own.
   */
  const modules: NavModule[] = [
    {
      id: 'home',
      label: t.app.home,
      icon: <LayoutDashboard />,
      sections: [
        { id: 'main', items: [{ to: '/admin', label: t.admin.dashboard, icon: <LayoutDashboard />, end: true }] },
        { id: 'waiting', label: t.app.waitingOnYou, hint: n.staffWaitingHint, items: waiting },
      ],
    },
    {
      id: 'intake',
      label: t.admin.groupIntake,
      icon: <Inbox />,
      sections: sections(
        {
          id: 'clients',
          label: t.admin.navClientRequests,
          hint: n.staffClientsHint,
          items: [
            ...when(can('projects'), queue.projects),
            ...when(can('insurance'), queue.insurance),
            ...when(can('consultations'), queue.consultations),
          ],
        },
        {
          id: 'recruitment',
          label: t.admin.navRecruitment,
          hint: n.staffRecruitmentHint,
          items: when(can('resumes'), queue.resumes, queue.programme),
        },
        { id: 'contact', label: t.admin.navContact, hint: n.staffContactHint, items: when(can('messages'), queue.messages) }
      ),
    },
    {
      id: 'marketplace',
      label: t.market.groupMarketplace,
      icon: <Briefcase />,
      sections: sections(
        // Verification first: it is the door to every board below.
        { id: 'trust', label: t.admin.navTrust, hint: n.staffTrustHint, items: when(can('verification'), queue.verification) },
        {
          id: 'jobs',
          label: t.nav.jobs,
          hint: n.staffJobsHint,
          // Postings and the applications answering them are one desk: whoever
          // decides a role belongs on the board judges the replies to it.
          items: [...when(can('jobs'), queue.jobPosts, queue.applications), ...when(can('jobs') && features.jobsV2, companies)],
        },
        {
          id: 'freelance',
          label: t.nav.freelance,
          hint: n.staffFreelanceHint,
          items: [
            ...when(can('freelance'), queue.freelanceProjects, queue.bids),
            ...when(can('freelance') && features.projectsV2, {
              to: '/admin/services-queue',
              label: t.work.serviceQueueTitle,
              icon: <Layers />,
              count: open('services'),
            }),
          ],
        },
        {
          id: 'books',
          label: t.nav.books,
          hint: n.staffBooksHint,
          items: [
            ...when(can('books'), queue.books),
            ...when(can('books') && features.booksV2, { to: '/admin/book-catalog', label: t.bookshop.navCatalog, icon: <Library /> }),
          ],
        },
        {
          id: 'insights',
          label: t.analytics.title,
          hint: n.staffInsightsHint,
          items: when(
            can('analytics'),
            { to: '/admin/marketplace', label: t.analytics.title, icon: <BarChart3 /> },
            { to: '/admin/scorecard', label: t.scorecard.title, icon: <CalendarCheck /> }
          ),
        }
      ),
    },
    {
      // The local market's desk. Both halves behind one permission: a shop and
      // its catalogue are judged together, and a refused shop whose products
      // nobody on that desk could take down would be a strange arrangement.
      id: 'local-market',
      label: t.nav.localMarket,
      icon: <Store />,
      sections: sections(
        {
          id: 'review',
          label: t.admin.navReview,
          hint: n.staffReviewHint,
          items: when(features.tradeMaster && can('trademaster'), queue.tradeMasterShops, queue.tradeMasterProducts),
        },
        {
          id: 'setup',
          label: t.admin.navSetup,
          hint: n.staffSetupHint,
          items: when(
            features.tradeMaster && can('trademaster'),
            tradeMasterOpenShop,
            tradeMasterCategories,
            tradeMasterGuilds,
            businessOverview
          ),
        }
      ),
    },
    {
      // What the public site says about the company: who we work with, what
      // we built, and the people we vouch for.
      id: 'site',
      label: n.staffSiteContent,
      icon: <Sparkles />,
      sections: sections(
        {
          id: 'showcase',
          label: n.staffShowcase,
          hint: n.staffShowcaseHint,
          items: [
            ...when(
              can('showcase'),
              { to: '/admin/customers', label: t.showcase.adminCustomersTitle, icon: <Building2 /> },
              { to: '/admin/partners', label: t.showcase.adminPartnersTitle, icon: <Handshake /> },
              { to: '/admin/portfolio', label: t.showcase.adminProjectsTitle, icon: <FolderGit2 /> }
            ),
            ...when(can('programs'), { to: '/admin/programs', label: t.nav.programs, icon: <School /> }),
            // Super admin only, and not a grantable permission — like the team
            // page: what the company's own site shows is not delegated.
            ...when(isSuper, { to: '/admin/social-rail', label: t.socialRail.adminTitle, icon: <Share2 /> }),
          ],
        },
        {
          id: 'people',
          label: n.staffSitePeople,
          hint: n.staffSitePeopleHint,
          items: [
            // The club is editorial too, but its own permission: who we vouch
            // for is a different decision from which logos are on the wall.
            ...when(can('experts'), { to: '/admin/experts', label: t.experts.adminTitle, icon: <UserRound /> }),
            // Super admin only, and not a grantable permission: who represents
            // the company on its own page is not a module of work to delegate.
            ...when(isSuper, { to: '/admin/team', label: t.team.adminTitle, icon: <UsersRound /> }),
          ],
        }
      ),
    },
    {
      // Who can sign in and what they hold: access, the accounts the desk
      // opened in person, and the plans and texts that cost money.
      id: 'people-plans',
      label: n.staffPeoplePlans,
      icon: <Settings />,
      sections: sections(
        {
          id: 'access',
          label: t.admin.navAccess,
          hint: n.staffAccessHint,
          items: when(
            can('users'),
            { to: '/admin/users', label: t.admin.users, icon: <Users /> },
            { to: '/admin/roles', label: t.admin.roles, icon: <Shield /> }
          ),
        },
        {
          id: 'accounts',
          label: n.staffAccounts,
          hint: n.staffAccountsHint,
          items: when(can('accounts'), { to: '/admin/accounts', label: t.plans.adminAccountsTitle, icon: <KeyRound /> }),
        },
        {
          id: 'billing',
          label: n.staffBilling,
          hint: n.staffBillingHint,
          items: when(
            can('billing'),
            { to: '/admin/plans', label: t.plans.adminPlansTitle, icon: <BadgeDollarSign /> },
            { to: '/admin/payment-links', label: t.payLinks.title, icon: <Link2 /> },
            { to: '/admin/crypto', label: t.crypto.adminTitle, icon: <Bitcoin /> },
            { to: '/admin/payments', label: t.payments.adminTitle, icon: <CreditCard /> },
            { to: '/admin/revenue', label: t.revenue.adminTitle, icon: <HandCoins /> },
            { to: '/admin/sms', label: t.sms.adminTitle, icon: <MessageSquareText /> },
          ),
        },
        {
          id: 'system',
          label: t.admin.navSystem,
          hint: n.staffSystemHint,
          items: [
            ...when(isSuper, { to: '/admin/audit', label: t.audit.title, icon: <ScrollText /> }),
            // Only in development: features.demoData is false in a production
            // build, so this link cannot appear on the live site even for the
            // owner. Super admin as well, because in development the staff
            // accounts are real accounts.
            ...when(features.demoData && isSuper, { to: '/admin/demo', label: t.demo.title, icon: <Database /> }),
          ],
        }
      ),
    },
  ];

  return (
    <AppShell panel="admin" modules={modules}>
      <Outlet />
    </AppShell>
  );
}

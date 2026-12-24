import { Outlet } from 'react-router';
import {
  Bell,
  BellPlus,
  BellRing,
  Bookmark,
  BookmarkPlus,
  BookOpen,
  Briefcase,
  Building2,
  ClipboardList,
  CreditCard,
  FileText,
  FolderKanban,
  Gavel,
  Handshake,
  School,
  LayoutDashboard,
  Layers,
  MailPlus,
  MessagesSquare,
  Package,
  Presentation,
  ReceiptText,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Store,
  UserCircle,
  BriefcaseBusiness,
  Wallet,
} from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { useUnreadCounts } from '@/api/marketplace';
import { useMemberAreas } from '@/api/workspace';
import { AppShell } from '@/components/app/AppShell';
import type { NavItem, NavModule } from '@/components/app/navigation';
import { features } from '@/lib/features';
import { SellerStatus } from '@/components/app/SellerStatus';

/**
 * The account holder's panel, arranged by what somebody came to do.
 *
 *   - Home: what is waiting for me: the overview, agreed work, the inbox.
 *   - Buy & hire: what I bought, the people I hire, the projects I post.
 *   - Find work: jobs I applied to and projects I might take.
 *   - Sell: shops, books, proposals, service packages and consulting.
 *   - Account: who I am here, my plan and my requests.
 *
 * Verification is asked only before something goes up for sale, so it is
 * mentioned in one place: the seller status at the top of Sell. Every other
 * area, and every Sell screen itself, stays open to look around in.
 *
 * A member is usually one or two of the people the marketplace serves, so the
 * sections they do not use wait under "More" (see `splitSections`). Which ones
 * they use comes from `/market/me/areas`; until it answers, everything shows,
 * which is the safe way to be wrong.
 */
export function UserLayout() {
  const { t } = useLocale();
  const n = t.dashNav;
  const { data: unread } = useUnreadCounts();
  const { data: areas } = useMemberAreas();
  const uses = (area: keyof NonNullable<typeof areas>) => (areas ? areas[area] : undefined);
  const only = (on: boolean, ...items: NavItem[]) => (on ? items : []);

  const modules: NavModule[] = [
    {
      id: 'home',
      label: t.app.home,
      icon: <LayoutDashboard />,
      sections: [
        {
          id: 'main',
          items: [
            { to: '/dashboard', label: t.dashboard.overview, icon: <LayoutDashboard />, end: true },
            // Agreed work belongs to both sides of a deal, so it sits here
            // rather than under buying or selling.
            { to: '/dashboard/awards', label: n.agreedWork, icon: <Handshake />, hint: n.hintAwards },
            { to: '/dashboard/programs', label: t.programs.myTitle, icon: <School /> },
          ],
        },
        {
          id: 'inbox',
          label: t.app.inbox,
          items: [
            { to: '/dashboard/messages', label: t.market.messagesNav, icon: <MessagesSquare />, count: unread?.messages },
            { to: '/dashboard/notifications', label: t.market.notificationsNav, icon: <Bell />, count: unread?.notifications },
          ],
        },
      ],
    },
    {
      id: 'buy',
      label: n.buyHire,
      icon: <ShoppingCart />,
      sections: [
        {
          id: 'buying',
          label: n.buying,
          hint: n.buyingHint,
          inUse: uses('buying'),
          items: [
            ...only(features.tradeMaster && features.tradeMasterOrders, {
              to: '/dashboard/orders',
              label: t.trademaster.myOrders,
              icon: <Package />,
            }),
            ...only(features.booksV2, { to: '/dashboard/book-purchases', label: t.bookshop.navPurchases, icon: <ShoppingCart /> }),
          ],
        },
        {
          id: 'client',
          label: n.client,
          hint: n.clientHint,
          inUse: areas ? areas.client || areas.collaborations : undefined,
          items: [{ to: '/dashboard/projects', label: t.market.myProjects, icon: <FolderKanban /> }],
        },
        {
          id: 'hiring',
          label: n.hiring,
          hint: n.hiringHint,
          inUse: uses('hiring'),
          items: [
            { to: '/dashboard/jobs', label: t.market.myJobs, icon: <Briefcase /> },
            ...only(features.jobsV2, { to: '/dashboard/company', label: t.jobs.navCompany, icon: <Building2 />, hint: n.hintCompany }),
          ],
        },
      ],
    },
    {
      id: 'work',
      label: n.findWork,
      icon: <BriefcaseBusiness />,
      sections: [
        {
          id: 'job-search',
          label: n.jobSearch,
          hint: n.jobSearchHint,
          inUse: uses('jobSearch'),
          items: [
            { to: '/dashboard/applications', label: t.market.myApplications, icon: <FileText /> },
            ...only(
              features.jobsV2,
              { to: '/dashboard/saved-jobs', label: t.jobs.navSavedJobs, icon: <Bookmark /> },
              { to: '/dashboard/job-alerts', label: t.jobs.navAlerts, icon: <BellRing />, hint: n.hintAlerts },
            ),
          ],
        },
        {
          id: 'find-projects',
          label: n.findProjects,
          hint: n.findProjectsHint,
          inUse: uses('freelance'),
          items: only(
            features.projectsV2,
            { to: '/dashboard/invites', label: t.work.navInvites, icon: <MailPlus />, hint: n.hintInvites },
            { to: '/dashboard/saved-projects', label: t.work.navSavedProjects, icon: <BookmarkPlus /> },
            { to: '/dashboard/project-alerts', label: t.work.navProjectAlerts, icon: <BellPlus />, hint: n.hintAlerts },
          ),
        },
      ],
    },
    {
      id: 'sell',
      label: n.sell,
      icon: <Store />,
      banner: <SellerStatus />,
      sections: [
        {
          id: 'shops',
          label: n.shops,
          hint: n.shopsHint,
          inUse: uses('shops'),
          items: only(features.tradeMaster, { to: '/dashboard/shops', label: t.trademaster.myShops, icon: <ShoppingBag /> }),
        },
        {
          id: 'selling',
          label: n.selling,
          hint: n.sellingHint,
          inUse: uses('freelance'),
          items: [
            { to: '/dashboard/bids', label: features.projectsV2 ? t.work.navProposals : t.market.myBids, icon: <Gavel /> },
            ...only(
              features.projectsV2,
              { to: '/dashboard/services', label: t.work.navMyServices, icon: <Layers /> },
              { to: '/dashboard/service-orders', label: t.work.navOrders, icon: <ReceiptText />, hint: n.hintServiceOrders },
            ),
          ],
        },
        {
          id: 'books',
          label: n.books,
          hint: n.booksHint,
          inUse: uses('books'),
          items: [{ to: '/dashboard/books', label: features.booksV2 ? t.bookshop.navMyBooks : t.books.myBooks, icon: <BookOpen /> }],
        },
        {
          id: 'consulting',
          label: n.consulting,
          hint: n.consultingHint,
          items: [{ to: '/dashboard/expert', label: t.plans.navExpert, icon: <Presentation />, hint: n.hintExpert }],
        },
      ],
    },
    {
      id: 'account',
      label: n.account,
      icon: <UserCircle />,
      sections: [
        {
          id: 'profile',
          label: n.profile,
          hint: n.profileHint,
          items: [
            { to: '/dashboard/profile', label: t.dashboard.profile, icon: <UserCircle /> },
            { to: '/dashboard/verification', label: t.market.verificationTitle, icon: <ShieldCheck />, hint: n.hintVerification },
          ],
        },
        {
          id: 'plan',
          label: n.planServices,
          hint: n.planServicesHint,
          items: [
            { to: '/dashboard/billing', label: t.plans.navBilling, icon: <CreditCard />, hint: n.hintBilling },
            { to: '/dashboard/payouts', label: t.crypto.payoutsTitle, icon: <Wallet /> },
            { to: '/dashboard/requests', label: t.workspace.navRequests, icon: <ClipboardList />, hint: n.hintRequests },
          ],
        },
      ],
    },
  ];

  return (
    <AppShell panel="user" modules={modules} notificationsLink="/dashboard/notifications">
      <Outlet />
    </AppShell>
  );
}

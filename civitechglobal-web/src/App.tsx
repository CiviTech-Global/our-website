import { lazy, Suspense } from 'react';
import { Navigate, Routes, Route } from 'react-router';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { UserLayout } from '@/components/layout/UserLayout';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { ProtectedRoute } from '@/components/layout/ProtectedRoute';
import { RequirePermission } from '@/components/layout/RequirePermission';
import { Spinner } from '@/components/ui/Spinner';
import { features } from '@/lib/features';
import { HelpProvider } from '@/components/help/HelpContext';

// HomePage stays eager: it is the landing route, and lazy-loading the first
// thing a visitor sees would trade bundle size for a blank frame and an extra
// round trip on the one page where speed is most visible.
import HomePage from '@/pages/public/HomePage';

// Everything else is reached by a click, which is ample time to fetch a few
// kilobytes. Keeping these eager put all of them — plus their forms and
// validation — into the chunk the landing page had to download first.
const AboutPage = lazy(() => import('@/pages/public/AboutPage'));
const ServicesPage = lazy(() => import('@/pages/public/ServicesPage'));
const ContactPage = lazy(() => import('@/pages/public/ContactPage'));
const LoginPage = lazy(() => import('@/pages/public/LoginPage'));
const RegisterPage = lazy(() => import('@/pages/public/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('@/pages/public/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('@/pages/public/ResetPasswordPage'));
const VerifyEmailPage = lazy(() => import('@/pages/public/VerifyEmailPage'));
const NotFoundPage = lazy(() => import('@/pages/public/NotFoundPage'));
const PublicProfilePage = lazy(() => import('@/pages/public/ProfilePage'));

// Route-split: the insurance section carries the catalog, the dynamic form and
// the OTP step, none of which the landing page needs in its bundle.
const InsurancePage = lazy(() => import('@/pages/public/InsurancePage'));
// Static intent landing for the "third-party insurance price" query. The
// static segment outranks /insurance/:slug in the router, so no conflict.
const ThirdPartyLandingPage = lazy(() => import('@/pages/public/ThirdPartyLandingPage'));
// The main service line, and a heavy form: split out so the home page does
// not carry it.
const StartProjectPage = lazy(() => import('./pages/public/StartProjectPage'));
const ProposalDocumentPage = lazy(() => import('@/pages/public/ProposalDocumentPage'));
const JoinUsPage = lazy(() => import('@/pages/public/JoinUsPage'));
const AppDownloadPage = lazy(() => import('@/pages/public/AppDownloadPage'));
const PrivacyPage = lazy(() => import('@/pages/public/PrivacyPage'));
const ProjectsPage = lazy(() => import('@/pages/admin/ProjectsPage'));
const AdminResumesPage = lazy(() => import('@/pages/admin/ResumesPage'));
const AdminResumeDetailPage = lazy(() => import('@/pages/admin/ResumeDetailPage'));
const MessagesPage = lazy(() => import('@/pages/admin/MessagesPage'));
const ProjectDetailPage = lazy(() => import('@/pages/admin/ProjectDetailPage'));
const InsuranceProductPage = lazy(() => import('@/pages/public/InsuranceProductPage'));
const TrackRequestPage = lazy(() => import('@/pages/public/TrackRequestPage'));
const CryptoPayPage = lazy(() => import('@/pages/public/CryptoPayPage'));
const PayRequestPage = lazy(() => import('@/pages/public/PayRequestPage'));

// The marketplace. Split out as its own set: the boards carry their own
// filters, forms and money formatting, and none of it belongs in the bundle a
// visitor downloads to read the landing page.
const TeamPage = lazy(() => import('@/pages/public/TeamPage'));
// The blog: index and posts, both fed by the Markdown files in src/content/blog.
const BlogIndexPage = lazy(() => import('@/pages/public/BlogIndexPage'));
const BlogPostPage = lazy(() => import('@/pages/public/BlogPostPage'));
// The help centre: every guide, grouped and searchable, and one page per guide.
const HelpCentrePage = lazy(() => import('@/pages/public/HelpCentrePage'));
const HelpArticlePage = lazy(() => import('@/pages/public/HelpArticlePage'));
const OrganizationsPage = lazy(() => import('@/pages/public/OrganizationsPage'));
const PortfolioPage = lazy(() => import('@/pages/public/PortfolioPage'));
const WorkPage = lazy(() => import('@/pages/public/WorkPage'));
const VolunteerPage = lazy(() => import('@/pages/public/VolunteerPage'));
const ConsultPage = lazy(() => import('@/pages/public/ConsultPage'));
const ExpertsPage = lazy(() => import('@/pages/public/ExpertsPage'));
const ExpertProfilePage = lazy(() => import('@/pages/public/ExpertProfilePage'));
const PricingPage = lazy(() => import('@/pages/public/PricingPage'));
const BillingPage = lazy(() => import('@/pages/dashboard/BillingPage'));
const BillingReturnPage = lazy(() => import('@/pages/dashboard/BillingReturnPage'));
const ExpertSelfPage = lazy(() => import('@/pages/dashboard/ExpertSelfPage'));
const AdminPlansPage = lazy(() => import('@/pages/admin/PlansPage'));
const AdminPaymentsPage = lazy(() => import('@/pages/admin/PaymentsPage'));
const AdminAccountsPage = lazy(() => import('@/pages/admin/AccountsPage'));
const AdminSmsPage = lazy(() => import('@/pages/admin/SmsPage'));
const BooksPage = lazy(() => import('@/pages/public/BooksPage'));
const ShopsPage = lazy(() => import('@/pages/public/ShopsPage'));
const MarketplaceHomePage = lazy(() => import('@/pages/public/MarketplaceHomePage'));
const MarketplaceJoinPage = lazy(() => import('@/pages/public/MarketplaceJoinPage'));
const CartPage = lazy(() => import('@/pages/public/CartPage'));
const ShopDetailPage = lazy(() => import('@/pages/public/ShopDetailPage'));
const MarketProductsPage = lazy(() => import('@/pages/public/MarketProductsPage'));
const MarketProductDetailPage = lazy(() => import('@/pages/public/MarketProductDetailPage'));
const BookDetailPage = lazy(() => import('@/pages/public/BookDetailPage'));
// The book market's second generation (features.booksV2).
const BookshopPage = lazy(() => import('@/pages/public/BookshopPage'));
const BookPage = lazy(() => import('@/pages/public/BookPage'));
const SellBookPage = lazy(() => import('@/pages/dashboard/SellBookPage'));
const MyBookOffersPage = lazy(() => import('@/pages/dashboard/MyBookOffersPage'));
const BookPurchasesPage = lazy(() => import('@/pages/dashboard/BookPurchasesPage'));
const BookOfferQueuePage = lazy(() => import('@/pages/admin/BookOfferQueuePage'));
const BookCatalogPage = lazy(() => import('@/pages/admin/BookCatalogPage'));
const JobsPage = lazy(() => import('@/pages/public/JobsPage'));
const JobDetailPage = lazy(() => import('@/pages/public/JobDetailPage'));
const FreelanceProjectsPage = lazy(() => import('@/pages/public/FreelanceProjectsPage'));
const FreelanceProjectDetailPage = lazy(
  () => import('@/pages/public/FreelanceProjectDetailPage')
);

const UserDashboardPage = lazy(() => import('@/pages/dashboard/DashboardPage'));
const ProfilePage = lazy(() => import('@/pages/dashboard/ProfilePage'));
const VerificationPage = lazy(() => import('@/pages/dashboard/VerificationPage'));
const MyBooksPage = lazy(() => import('@/pages/dashboard/MyBooksPage'));
const MyShopsPage = lazy(() => import('@/pages/dashboard/MyShopsPage'));
const MyOrdersPage = lazy(() => import('@/pages/dashboard/MyOrdersPage'));
const ShopOrdersPage = lazy(() => import('@/pages/dashboard/ShopOrdersPage'));
const ShopProductsPage = lazy(() => import('@/pages/dashboard/ShopProductsPage'));
const MyJobsPage = lazy(() => import('@/pages/dashboard/MyJobsPage'));
const JobBoardPage = lazy(() => import('@/pages/public/JobBoardPage'));
const CompaniesPage = lazy(() => import('@/pages/public/CompaniesPage'));
const CompanyPage = lazy(() => import('@/pages/public/CompanyPage'));
const MyCompanyPage = lazy(() => import('@/pages/dashboard/MyCompanyPage'));
const SavedJobsPage = lazy(() => import('@/pages/dashboard/SavedJobsPage'));
const ProgramsPage = lazy(() => import('@/pages/public/ProgramsPage'));
const ProgramPage = lazy(() => import('@/pages/public/ProgramPage'));
const PayoutsPage = lazy(() => import('@/pages/dashboard/PayoutsPage'));
const MyProgramsPage = lazy(() => import('@/pages/dashboard/MyProgramsPage'));
const AdminProgramsPage = lazy(() => import('@/pages/admin/ProgramsPage'));
const CryptoPage = lazy(() => import('@/pages/admin/CryptoPage'));
const PaymentLinksPage = lazy(() => import('@/pages/admin/PaymentLinksPage'));
const MyRequestsPage = lazy(() => import('@/pages/dashboard/MyRequestsPage'));
const JobAlertsPage = lazy(() => import('@/pages/dashboard/JobAlertsPage'));
const MyApplicationsPage = lazy(() => import('@/pages/dashboard/MyApplicationsPage'));
const MyProjectsPage = lazy(() => import('@/pages/dashboard/MyProjectsPage'));
const MyBidsPage = lazy(() => import('@/pages/dashboard/MyBidsPage'));
const MyAwardsPage = lazy(() => import('@/pages/dashboard/MyAwardsPage'));
// The freelance side's second generation (features.projectsV2).
const ProjectBoardPage = lazy(() => import('@/pages/public/ProjectBoardPage'));
const ProjectPage = lazy(() => import('@/pages/public/ProjectPage'));
const ServiceCatalogPage = lazy(() => import('@/pages/public/ServiceCatalogPage'));
const ServicePage = lazy(() => import('@/pages/public/ServicePage'));
const TalentPage = lazy(() => import('@/pages/public/TalentPage'));
const ClientProjectsPage = lazy(() => import('@/pages/dashboard/ClientProjectsPage'));
const PostProjectPage = lazy(() => import('@/pages/dashboard/PostProjectPage'));
const MyProposalsPage = lazy(() => import('@/pages/dashboard/MyProposalsPage'));
const ProjectInvitesPage = lazy(() => import('@/pages/dashboard/ProjectInvitesPage'));
const SavedProjectsPage = lazy(() => import('@/pages/dashboard/SavedProjectsPage'));
const ProjectAlertsPage = lazy(() => import('@/pages/dashboard/ProjectAlertsPage'));
const MyServicesPage = lazy(() => import('@/pages/dashboard/MyServicesPage'));
const ServiceEditorPage = lazy(() => import('@/pages/dashboard/ServiceEditorPage'));
const ServiceOrdersPage = lazy(() => import('@/pages/dashboard/ServiceOrdersPage'));
const ServiceQueuePage = lazy(() => import('@/pages/admin/ServiceQueuePage'));
const ConversationsPage = lazy(() => import('@/pages/dashboard/ConversationsPage'));
const ConversationThreadPage = lazy(() => import('@/pages/dashboard/ConversationThreadPage'));
const NotificationsPage = lazy(() => import('@/pages/dashboard/NotificationsPage'));

const AdminDashboardPage = lazy(() => import('@/pages/admin/DashboardPage'));
const RequestsPage = lazy(() => import('@/pages/admin/RequestsPage'));
const RequestDetailPage = lazy(() => import('@/pages/admin/RequestDetailPage'));
const UsersPage = lazy(() => import('@/pages/admin/UsersPage'));
const RolesPage = lazy(() => import('@/pages/admin/RolesPage'));
const AdminTeamPage = lazy(() => import('@/pages/admin/TeamPage'));
const SocialRailPage = lazy(() => import('@/pages/admin/SocialRailPage'));
const ShowcaseOrganizationsPage = lazy(() => import('@/pages/admin/ShowcaseOrganizationsPage'));
const ShowcaseProjectsPage = lazy(() => import('@/pages/admin/ShowcaseProjectsPage'));
const VerificationQueuePage = lazy(() => import('@/pages/admin/VerificationQueuePage'));
const AdminExpertsPage = lazy(() => import('@/pages/admin/ExpertsPage'));
const ConsultationQueuePage = lazy(() => import('@/pages/admin/ConsultationQueuePage'));
const BookQueuePage = lazy(() => import('@/pages/admin/BookQueuePage'));
const ShopQueuePage = lazy(() => import('@/pages/admin/ShopQueuePage'));
const StaffShopCreatePage = lazy(() => import('@/pages/admin/StaffShopCreatePage'));
const StaffProductCreatePage = lazy(() => import('@/pages/admin/StaffProductCreatePage'));
const StaffServiceCreatePage = lazy(() => import('@/pages/admin/StaffServiceCreatePage'));
const ProductQueuePage = lazy(() => import('@/pages/admin/ProductQueuePage'));
const ProductCategoriesPage = lazy(() => import('@/pages/admin/ProductCategoriesPage'));
const BusinessCategoriesPage = lazy(() => import('@/pages/admin/BusinessCategoriesPage'));
const CompaniesAdminPage = lazy(() => import('@/pages/admin/CompaniesAdminPage'));
const JobQueuePage = lazy(() => import('@/pages/admin/JobQueuePage'));
const MarketplaceAnalyticsPage = lazy(() => import('@/pages/admin/MarketplaceAnalyticsPage'));
const ScorecardPage = lazy(() => import('@/pages/admin/ScorecardPage'));
const BusinessOverviewPage = lazy(() => import('@/pages/admin/BusinessOverviewPage'));
const AdminRevenuePage = lazy(() => import('@/pages/admin/RevenuePage'));
const AuditLogPage = lazy(() => import('@/pages/admin/AuditLogPage'));
const ApplicationQueuePage = lazy(() => import('@/pages/admin/ApplicationQueuePage'));
const ProjectQueuePage = lazy(() => import('@/pages/admin/ProjectQueuePage'));
const BidQueuePage = lazy(() => import('@/pages/admin/BidQueuePage'));
/**
 * Null in a production build, so the page is not merely unreachable there but
 * absent from the bundle.
 *
 * `import.meta.env.PROD` is substituted literally by Vite, so this folds to
 * `null`, the dynamic import goes with it and Rollup emits no chunk. A plain
 * `lazy(...)` behind a runtime flag does not do that: the call is a side
 * effect Rollup keeps, and the chunk ships — measured, because that is exactly
 * what the first version of this did. Worth the odd shape here and nowhere
 * else: this page's buttons delete rows.
 */
const DemoDataPage = import.meta.env.PROD ? null : lazy(() => import('@/pages/admin/DemoDataPage'));
// The dashboard materials on one screen, for judging the look. Development only, like the demo panel.
const DashboardKitPage = import.meta.env.PROD ? null : lazy(() => import('@/pages/dev/DashboardKitPage'));
const JobCardsKitPage = import.meta.env.PROD ? null : lazy(() => import('@/pages/dev/JobCardsKitPage'));

function RouteLoadingFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <Spinner size={32} label="Loading..." />
    </div>
  );
}

export default function App() {
  return (
    // One boundary around the whole tree, so a lazy route does not need its own
    // wrapper to be safe. The per-route boundaries below stay because they keep
    // an already-rendered layout on screen while only the panel swaps.
    // The help system sits above every layout, so the navbar, the dashboard top
    // bar and the in-page guide all open the same panel on the same guide.
    <HelpProvider>
    <Suspense fallback={<RouteLoadingFallback />}>
      <Routes>
      <Route
        path="/proposal/:code"
        element={
          <Suspense fallback={<RouteLoadingFallback />}>
            <ProposalDocumentPage />
          </Suspense>
        }
      />

      {/* Staff preview of a proposal before it is sent. Outside AdminLayout for
          the same reason the public one is outside PublicLayout: the page is
          the document, and there is no chrome to strip when printing. */}
      <Route
        path="/proposal/preview/:proposalId"
        element={
          <ProtectedRoute roles={['ADMIN', 'SUPER_ADMIN']}>
            <Suspense fallback={<RouteLoadingFallback />}>
              <ProposalDocumentPage />
            </Suspense>
          </ProtectedRoute>
        }
      />

      <Route element={<PublicLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/services" element={<ServicesPage />} />
        <Route path="/join" element={<JoinUsPage />} />
        <Route
          path="/app"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <AppDownloadPage />
            </Suspense>
          }
        />
        <Route
          path="/privacy"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <PrivacyPage />
            </Suspense>
          }
        />
        <Route
          path="/start-project"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <StartProjectPage />
            </Suspense>
          }
        />
        <Route
          path="/insurance"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <InsurancePage />
            </Suspense>
          }
        />
        <Route
          path="/insurance/third-party"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <ThirdPartyLandingPage />
            </Suspense>
          }
        />
        <Route
          path="/insurance/:slug"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <InsuranceProductPage />
            </Suspense>
          }
        />
        <Route
          path="/track"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <TrackRequestPage />
            </Suspense>
          }
        />
        <Route
          path="/pay"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <PayRequestPage />
            </Suspense>
          }
        />
        <Route
          path="/pay/crypto"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <CryptoPayPage />
            </Suspense>
          }
        />
        <Route
          path="/consult"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <ConsultPage />
            </Suspense>
          }
        />
        <Route
          path="/experts"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <ExpertsPage />
            </Suspense>
          }
        />
        <Route
          path="/experts/:slug"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <ExpertProfilePage />
            </Suspense>
          }
        />
        <Route
          path="/pricing"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <PricingPage />
            </Suspense>
          }
        />
        {features.tradeMaster && (
          <>
            {/* The module's front door: the map, with search and filters. */}
            <Route
              path="/marketplace"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <MarketplaceHomePage />
                </Suspense>
              }
            />
            {/* How a shop gets listed, and the button for the next step. */}
            <Route
              path="/marketplace/join"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <MarketplaceJoinPage />
                </Suspense>
              }
            />
            <Route
              path="/marketplace/shops"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <ShopsPage />
                </Suspense>
              }
            />
            <Route
              path="/marketplace/shops/:slug"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <ShopDetailPage />
                </Suspense>
              }
            />
            {/* The basket only exists while buying does. */}
            {features.tradeMasterOrders && (
              <Route
                path="/marketplace/cart"
                element={
                  <Suspense fallback={<RouteLoadingFallback />}>
                    <CartPage />
                  </Suspense>
                }
              />
            )}
            <Route
              path="/marketplace/products"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <MarketProductsPage />
                </Suspense>
              }
            />
            <Route
              path="/marketplace/products/:shopSlug/:productSlug"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <MarketProductDetailPage />
                </Suspense>
              }
            />
          </>
        )}
        <Route
          path="/books"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              {features.booksV2 ? <BookshopPage /> : <BooksPage />}
            </Suspense>
          }
        />
        {features.booksV2 && (
          <Route
            path="/books/shelf/:shelf"
            element={
              <Suspense fallback={<RouteLoadingFallback />}>
                <BookshopPage />
              </Suspense>
            }
          />
        )}
        <Route
          path="/books/:code"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              {features.booksV2 ? <BookPage /> : <BookDetailPage />}
            </Suspense>
          }
        />
        <Route
          path="/jobs"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              {features.jobsV2 ? <JobBoardPage /> : <JobsPage />}
            </Suspense>
          }
        />
        {features.jobsV2 && (
          <>
            {/* Landing pages: the board with one filter fixed by the address. */}
            <Route
              path="/jobs/in/:province"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <JobBoardPage />
                </Suspense>
              }
            />
            <Route
              path="/jobs/category/:category"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <JobBoardPage />
                </Suspense>
              }
            />
            {/* A country's roles, and the worldwide remote ones: the board is not only Iran's. */}
            <Route
              path="/jobs/country/:country"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <JobBoardPage />
                </Suspense>
              }
            />
            <Route
              path="/companies"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <CompaniesPage />
                </Suspense>
              }
            />
            <Route
              path="/companies/:slug"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <CompanyPage />
                </Suspense>
              }
            />
          </>
        )}
        {/* The code, not the id: it is what somebody can quote, and it does not
            leak how many postings there have ever been. */}
        <Route
          path="/jobs/:code"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <JobDetailPage />
            </Suspense>
          }
        />
        <Route
          path="/projects"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              {features.projectsV2 ? <ProjectBoardPage /> : <FreelanceProjectsPage />}
            </Suspense>
          }
        />
        <Route
          path="/projects/:code"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              {features.projectsV2 ? <ProjectPage /> : <FreelanceProjectDetailPage />}
            </Suspense>
          }
        />
        {features.projectsV2 && (
          <>
            <Route
              path="/projects/category/:category"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <ProjectBoardPage />
                </Suspense>
              }
            />
            <Route
              path="/freelance-services"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <ServiceCatalogPage />
                </Suspense>
              }
            />
            <Route
              path="/freelance-services/:code"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <ServicePage />
                </Suspense>
              }
            />
            <Route
              path="/freelancers"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <TalentPage />
                </Suspense>
              }
            />
          </>
        )}
        <Route path="/profiles/:username" element={<PublicProfilePage />} />
        <Route
          path="/team"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <TeamPage />
            </Suspense>
          }
        />
        <Route
          path="/customers"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <OrganizationsPage kind="CUSTOMER" />
            </Suspense>
          }
        />
        <Route
          path="/partners"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <OrganizationsPage kind="PARTNER" />
            </Suspense>
          }
        />
        <Route
          path="/programs"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <ProgramsPage />
            </Suspense>
          }
        />
        <Route
          path="/programs/:slug"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <ProgramPage />
            </Suspense>
          }
        />
        <Route
          path="/portfolio"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <PortfolioPage />
            </Suspense>
          }
        />
        <Route
          path="/portfolio/:id"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <WorkPage />
            </Suspense>
          }
        />
        <Route
          path="/volunteer"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <VolunteerPage />
            </Suspense>
          }
        />
        <Route
          path="/blog"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <BlogIndexPage />
            </Suspense>
          }
        />
        <Route
          path="/blog/:slug"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <BlogPostPage />
            </Suspense>
          }
        />
        <Route
          path="/help"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <HelpCentrePage />
            </Suspense>
          }
        />
        <Route
          path="/help/:id"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <HelpArticlePage />
            </Suspense>
          }
        />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        {/* Both reached from a link in an email, and both read their token from
            the query string rather than the path — a token in a path segment
            ends up in referrer headers and server access logs. */}
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <UserLayout />
          </ProtectedRoute>
        }
      >
        <Route
          index
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <UserDashboardPage />
            </Suspense>
          }
        />
        <Route
          path="profile"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <ProfilePage />
            </Suspense>
          }
        />
        <Route
          path="verification"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <VerificationPage />
            </Suspense>
          }
        />
        <Route
          path="payouts"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <PayoutsPage />
            </Suspense>
          }
        />
        <Route
          path="billing"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <BillingPage />
            </Suspense>
          }
        />
        <Route
          path="billing/return"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <BillingReturnPage />
            </Suspense>
          }
        />
        <Route
          path="expert"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <ExpertSelfPage />
            </Suspense>
          }
        />
        <Route
          path="requests"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <MyRequestsPage />
            </Suspense>
          }
        />
        <Route
          path="programs"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <MyProgramsPage />
            </Suspense>
          }
        />
        {features.tradeMaster && (
          <>
            <Route
              path="shops"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <MyShopsPage />
                </Suspense>
              }
            />
            {features.tradeMasterOrders && (
              <>
                <Route
                  path="orders"
                  element={
                    <Suspense fallback={<RouteLoadingFallback />}>
                      <MyOrdersPage />
                    </Suspense>
                  }
                />
                <Route
                  path="shops/:shopId/orders"
                  element={
                    <Suspense fallback={<RouteLoadingFallback />}>
                      <ShopOrdersPage />
                    </Suspense>
                  }
                />
              </>
            )}
            <Route
              path="shops/:shopId/products"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <ShopProductsPage />
                </Suspense>
              }
            />
          </>
        )}
        <Route
          path="books"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              {features.booksV2 ? <MyBookOffersPage /> : <MyBooksPage />}
            </Suspense>
          }
        />
        {features.booksV2 && (
          <>
            <Route
              path="books/sell"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <SellBookPage />
                </Suspense>
              }
            />
            <Route
              path="books/:id/edit"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <SellBookPage />
                </Suspense>
              }
            />
            <Route
              path="book-purchases"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <BookPurchasesPage />
                </Suspense>
              }
            />
          </>
        )}
        <Route
          path="jobs"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <MyJobsPage />
            </Suspense>
          }
        />
        <Route
          path="applications"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <MyApplicationsPage />
            </Suspense>
          }
        />
        {features.jobsV2 && (
          <>
            <Route
              path="company"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <MyCompanyPage />
                </Suspense>
              }
            />
            <Route
              path="saved-jobs"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <SavedJobsPage />
                </Suspense>
              }
            />
            <Route
              path="job-alerts"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <JobAlertsPage />
                </Suspense>
              }
            />
          </>
        )}
        <Route
          path="projects"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              {features.projectsV2 ? <ClientProjectsPage /> : <MyProjectsPage />}
            </Suspense>
          }
        />
        <Route
          path="bids"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              {features.projectsV2 ? <MyProposalsPage /> : <MyBidsPage />}
            </Suspense>
          }
        />
        <Route
          path="awards"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <MyAwardsPage />
            </Suspense>
          }
        />
        {features.projectsV2 && (
          <>
            <Route
              path="projects/new"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <PostProjectPage />
                </Suspense>
              }
            />
            <Route
              path="projects/:id/edit"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <PostProjectPage />
                </Suspense>
              }
            />
            <Route
              path="invites"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <ProjectInvitesPage />
                </Suspense>
              }
            />
            <Route
              path="saved-projects"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <SavedProjectsPage />
                </Suspense>
              }
            />
            <Route
              path="project-alerts"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <ProjectAlertsPage />
                </Suspense>
              }
            />
            <Route
              path="services"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <MyServicesPage />
                </Suspense>
              }
            />
            <Route
              path="services/new"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <ServiceEditorPage />
                </Suspense>
              }
            />
            <Route
              path="services/:id/edit"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <ServiceEditorPage />
                </Suspense>
              }
            />
            <Route
              path="service-orders"
              element={
                <Suspense fallback={<RouteLoadingFallback />}>
                  <ServiceOrdersPage />
                </Suspense>
              }
            />
          </>
        )}
        <Route
          path="messages"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <ConversationsPage />
            </Suspense>
          }
        />
        {/* Message notifications written before the thread kind was in the
            link (/dashboard/messages/<id>): to the list, not the not-found page. */}
        <Route path="messages/:threadId" element={<Navigate to="/dashboard/messages" replace />} />
        <Route
          path="messages/:kind/:threadId"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <ConversationThreadPage />
            </Suspense>
          }
        />
        <Route
          path="notifications"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <NotificationsPage />
            </Suspense>
          }
        />
      </Route>

      <Route
        path="/admin"
        element={
          <ProtectedRoute roles={['ADMIN', 'SUPER_ADMIN']}>
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route
          index
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <AdminDashboardPage />
            </Suspense>
          }
        />
        <Route
          path="requests"
          element={
            <RequirePermission permission="insurance">
              <Suspense fallback={<RouteLoadingFallback />}>
                <RequestsPage />
              </Suspense>
            </RequirePermission>
          }
        />
        <Route
          path="projects"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <ProjectsPage />
            </Suspense>
          }
        />
        <Route
          path="resumes"
          element={
            <RequirePermission permission="resumes">
              <Suspense fallback={<RouteLoadingFallback />}>
                <AdminResumesPage />
              </Suspense>
            </RequirePermission>
          }
        />
        <Route
          path="programme"
          element={
            <RequirePermission permission="resumes">
              <Suspense fallback={<RouteLoadingFallback />}>
                <AdminResumesPage programme />
              </Suspense>
            </RequirePermission>
          }
        />
        <Route
          path="resumes/:id"
          element={
            <RequirePermission permission="resumes">
              <Suspense fallback={<RouteLoadingFallback />}>
                <AdminResumeDetailPage />
              </Suspense>
            </RequirePermission>
          }
        />
        <Route
          path="messages"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <MessagesPage />
            </Suspense>
          }
        />
        <Route
          path="projects/:id"
          element={
            <RequirePermission permission="projects">
              <Suspense fallback={<RouteLoadingFallback />}>
                <ProjectDetailPage />
              </Suspense>
            </RequirePermission>
          }
        />
        <Route
          path="requests/:id"
          element={
            <RequirePermission permission="insurance">
              <Suspense fallback={<RouteLoadingFallback />}>
                <RequestDetailPage />
              </Suspense>
            </RequirePermission>
          }
        />
        <Route
          path="users"
          element={
            <RequirePermission permission="users">
              <Suspense fallback={<RouteLoadingFallback />}>
                <UsersPage />
              </Suspense>
            </RequirePermission>
          }
        />
        <Route
          path="roles"
          element={
            <RequirePermission permission="users">
              <Suspense fallback={<RouteLoadingFallback />}>
                <RolesPage />
              </Suspense>
            </RequirePermission>
          }
        />
        <Route
          path="team"
          element={
            <RequirePermission superAdminOnly>
              <Suspense fallback={<RouteLoadingFallback />}>
                <AdminTeamPage />
              </Suspense>
            </RequirePermission>
          }
        />
        {/* The public site's social/shortcut rail. Super admin only, like the
            team page: what the site itself shows is not a delegable module. */}
        <Route
          path="social-rail"
          element={
            <RequirePermission superAdminOnly>
              <Suspense fallback={<RouteLoadingFallback />}>
                <SocialRailPage />
              </Suspense>
            </RequirePermission>
          }
        />
        <Route
          path="customers"
          element={
            <RequirePermission permission="showcase">
              <Suspense fallback={<RouteLoadingFallback />}>
                <ShowcaseOrganizationsPage kind="CUSTOMER" />
              </Suspense>
            </RequirePermission>
          }
        />
        <Route
          path="partners"
          element={
            <RequirePermission permission="showcase">
              <Suspense fallback={<RouteLoadingFallback />}>
                <ShowcaseOrganizationsPage kind="PARTNER" />
              </Suspense>
            </RequirePermission>
          }
        />
        <Route
          path="portfolio"
          element={
            <RequirePermission permission="showcase">
              <Suspense fallback={<RouteLoadingFallback />}>
                <ShowcaseProjectsPage />
              </Suspense>
            </RequirePermission>
          }
        />
        <Route
          path="verifications"
          element={
            <RequirePermission permission="verification">
              <Suspense fallback={<RouteLoadingFallback />}>
                <VerificationQueuePage />
              </Suspense>
            </RequirePermission>
          }
        />
        <Route
          path="experts"
          element={
            <RequirePermission permission="experts">
              <Suspense fallback={<RouteLoadingFallback />}>
                <AdminExpertsPage />
              </Suspense>
            </RequirePermission>
          }
        />
        <Route
          path="plans"
          element={
            <RequirePermission permission="billing">
              <Suspense fallback={<RouteLoadingFallback />}>
                <AdminPlansPage />
              </Suspense>
            </RequirePermission>
          }
        />
        <Route
          path="programs"
          element={
            <RequirePermission permission="programs">
              <Suspense fallback={<RouteLoadingFallback />}>
                <AdminProgramsPage />
              </Suspense>
            </RequirePermission>
          }
        />
        <Route
          path="crypto"
          element={
            <RequirePermission permission="billing">
              <Suspense fallback={<RouteLoadingFallback />}>
                <CryptoPage />
              </Suspense>
            </RequirePermission>
          }
        />
        <Route
          path="payment-links"
          element={
            <RequirePermission permission="billing">
              <Suspense fallback={<RouteLoadingFallback />}>
                <PaymentLinksPage />
              </Suspense>
            </RequirePermission>
          }
        />
        <Route
          path="payments"
          element={
            <RequirePermission permission="billing">
              <Suspense fallback={<RouteLoadingFallback />}>
                <AdminPaymentsPage />
              </Suspense>
            </RequirePermission>
          }
        />
        <Route
          path="sms"
          element={
            <RequirePermission permission="billing">
              <Suspense fallback={<RouteLoadingFallback />}>
                <AdminSmsPage />
              </Suspense>
            </RequirePermission>
          }
        />
        {/* The revenue record and the books: hand-entered revenue, the list,
            and the trial balance that proves the ledger. */}
        <Route
          path="revenue"
          element={
            <RequirePermission permission="billing">
              <Suspense fallback={<RouteLoadingFallback />}>
                <AdminRevenuePage />
              </Suspense>
            </RequirePermission>
          }
        />
        <Route
          path="accounts"
          element={
            <RequirePermission permission="accounts">
              <Suspense fallback={<RouteLoadingFallback />}>
                <AdminAccountsPage />
              </Suspense>
            </RequirePermission>
          }
        />
        <Route
          path="consultations"
          element={
            <RequirePermission permission="consultations">
              <Suspense fallback={<RouteLoadingFallback />}>
                <ConsultationQueuePage />
              </Suspense>
            </RequirePermission>
          }
        />
        {features.tradeMaster && (
          <>
            <Route
              path="trademaster/shops"
              element={
                <RequirePermission permission="trademaster">
                  <Suspense fallback={<RouteLoadingFallback />}>
                    <ShopQueuePage />
                  </Suspense>
                </RequirePermission>
              }
            />
            <Route
              path="trademaster/shops/new"
              element={
                <RequirePermission permission="trademaster">
                  <Suspense fallback={<RouteLoadingFallback />}>
                    <StaffShopCreatePage />
                  </Suspense>
                </RequirePermission>
              }
            />
            <Route
              path="trademaster/shops/:shopId/products/new"
              element={
                <RequirePermission permission="trademaster">
                  <Suspense fallback={<RouteLoadingFallback />}>
                    <StaffProductCreatePage />
                  </Suspense>
                </RequirePermission>
              }
            />
            <Route
              path="trademaster/products"
              element={
                <RequirePermission permission="trademaster">
                  <Suspense fallback={<RouteLoadingFallback />}>
                    <ProductQueuePage />
                  </Suspense>
                </RequirePermission>
              }
            />
            <Route
              path="trademaster/categories"
              element={
                <RequirePermission permission="trademaster">
                  <Suspense fallback={<RouteLoadingFallback />}>
                    <ProductCategoriesPage />
                  </Suspense>
                </RequirePermission>
              }
            />
            <Route
              path="trademaster/business-categories"
              element={
                <RequirePermission permission="trademaster">
                  <Suspense fallback={<RouteLoadingFallback />}>
                    <BusinessCategoriesPage />
                  </Suspense>
                </RequirePermission>
              }
            />
            {/* The business overview: one merchant's footprint across every
                module, with its team. The picker reuses the shop queue's
                search — a shop IS the business. */}
            <Route
              path="businesses"
              element={
                <RequirePermission permission="trademaster">
                  <Suspense fallback={<RouteLoadingFallback />}>
                    <BusinessOverviewPage />
                  </Suspense>
                </RequirePermission>
              }
            />
            <Route
              path="businesses/:id"
              element={
                <RequirePermission permission="trademaster">
                  <Suspense fallback={<RouteLoadingFallback />}>
                    <BusinessOverviewPage />
                  </Suspense>
                </RequirePermission>
              }
            />
          </>
        )}
        {features.jobsV2 && (
          <Route
            path="companies"
            element={
              <RequirePermission permission="jobs">
                <Suspense fallback={<RouteLoadingFallback />}>
                  <CompaniesAdminPage />
                </Suspense>
              </RequirePermission>
            }
          />
        )}
        <Route
          path="books"
          element={
            <RequirePermission permission="books">
              <Suspense fallback={<RouteLoadingFallback />}>
                {features.booksV2 ? <BookOfferQueuePage /> : <BookQueuePage />}
              </Suspense>
            </RequirePermission>
          }
        />
        {features.booksV2 && (
          <Route
            path="book-catalog"
            element={
              <RequirePermission permission="books">
                <Suspense fallback={<RouteLoadingFallback />}>
                  <BookCatalogPage />
                </Suspense>
              </RequirePermission>
            }
          />
        )}
        <Route
          path="job-postings"
          element={
            <RequirePermission permission="jobs">
              <Suspense fallback={<RouteLoadingFallback />}>
                <JobQueuePage />
              </Suspense>
            </RequirePermission>
          }
        />
        <Route
          path="applications"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <ApplicationQueuePage />
            </Suspense>
          }
        />
        <Route
          path="freelance-projects"
          element={
            <RequirePermission permission="freelance">
              <Suspense fallback={<RouteLoadingFallback />}>
                <ProjectQueuePage />
              </Suspense>
            </RequirePermission>
          }
        />
        {features.projectsV2 && (
          <>
            <Route
              path="services-queue"
              element={
                <RequirePermission permission="freelance">
                  <Suspense fallback={<RouteLoadingFallback />}>
                    <ServiceQueuePage />
                  </Suspense>
                </RequirePermission>
              }
            />
            <Route
              path="services-queue/new"
              element={
                <RequirePermission permission="freelance">
                  <Suspense fallback={<RouteLoadingFallback />}>
                    <StaffServiceCreatePage />
                  </Suspense>
                </RequirePermission>
              }
            />
          </>
        )}
        <Route
          path="bids"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <BidQueuePage />
            </Suspense>
          }
        />
        <Route
          path="marketplace"
          element={
            <RequirePermission permission="analytics">
              <Suspense fallback={<RouteLoadingFallback />}>
                <MarketplaceAnalyticsPage />
              </Suspense>
            </RequirePermission>
          }
        />
        {/* The weekly scorecard: the analytics desk's Monday screen. */}
        <Route
          path="scorecard"
          element={
            <RequirePermission permission="analytics">
              <Suspense fallback={<RouteLoadingFallback />}>
                <ScorecardPage />
              </Suspense>
            </RequirePermission>
          }
        />
        <Route
          path="audit"
          element={
            <RequirePermission superAdminOnly>
              <Suspense fallback={<RouteLoadingFallback />}>
                <AuditLogPage />
              </Suspense>
            </RequirePermission>
          }
        />
        {/*
          Demo data: fill the site with example records, or empty it again.

          The route exists only if the component does — see above, where it is
          null in a production build. superAdminOnly then keeps it to the owner
          of the site in development, where staff accounts are real accounts
          too. The server refuses everybody else regardless, and answers 404
          rather than 403 outside development.
        */}
        {DemoDataPage && (
          <Route
            path="demo"
            element={
              <RequirePermission superAdminOnly>
                <Suspense fallback={<RouteLoadingFallback />}>
                  <DemoDataPage />
                </Suspense>
              </RequirePermission>
            }
          />
        )}
      </Route>
      {JobCardsKitPage && (
        <Route
          path="/dev/job-cards"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <JobCardsKitPage />
            </Suspense>
          }
        />
      )}
      {DashboardKitPage && (
        <Route
          path="/dev/dashboard-kit/*"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <DashboardKitPage />
            </Suspense>
          }
        />
      )}
      </Routes>
    </Suspense>
    </HelpProvider>
  );
}

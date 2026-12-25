import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/auth/session.dart';
import '../core/config.dart';
import '../core/links.dart';
import '../core/settings.dart';
import '../core/telemetry.dart';
import '../features/account/login_screen.dart';
import '../features/account/mfa_screen.dart';
import '../features/account/password_screens.dart';
import '../features/account/recovery_screens.dart';
import '../features/account/register_screen.dart';
import '../features/account/security_screen.dart';
import '../features/blog/blog.dart';
import '../features/books/book_screens.dart';
import '../features/books/my_books_screens.dart';
import '../features/books/sell_book_screen.dart';
import '../features/company/about_screen.dart';
import '../features/company/experts_screen.dart';
import '../features/company/services_screen.dart';
import '../features/company/showcase.dart';
import '../features/company/team_screen.dart';
import '../features/contact/contact_screen.dart';
import '../features/explore/explore_screen.dart';
import '../features/freelance/client_screens.dart';
import '../features/freelance/freelancer_screens.dart';
import '../features/freelance/project_board.dart';
import '../features/freelance/project_screen.dart';
import '../features/freelance/seller_screens.dart';
import '../features/freelance/services_screens.dart';
import '../features/help/help_centre_screen.dart';
import '../features/home/home_screen.dart';
import '../features/inbox/inbox_screen.dart';
import '../features/inbox/thread_screen.dart';
import '../features/insurance/apply_screen.dart';
import '../features/insurance/insurance_screen.dart';
import '../features/insurance/product_screen.dart';
import '../features/insurance/third_party_screen.dart';
import '../features/intake/consult_screen.dart';
import '../features/intake/resume_screen.dart';
import '../features/intake/start_project_screen.dart';
import '../features/intake/track_screen.dart';
import '../features/jobs/companies.dart';
import '../features/jobs/company_screen.dart';
import '../features/jobs/employer_screens.dart';
import '../features/jobs/job_board_screen.dart';
import '../features/jobs/job_editor_screen.dart';
import '../features/jobs/job_screen.dart';
import '../features/jobs/seeker_screens.dart';
import '../features/market/market_screens.dart';
import '../features/market/my_shops_screens.dart';
import '../features/me/me_screen.dart';
import '../features/me/requests_screen.dart';
import '../features/payments/payment_screens.dart';
import '../features/payments/payouts_screen.dart';
import '../features/plans/plans_screens.dart';
import '../features/profile/expert_self_screen.dart';
import '../features/profile/freelancer_card_screen.dart';
import '../features/profile/profile_screen.dart';
import '../features/profile/public_profile_screen.dart';
import '../features/profile/verification_screen.dart';
import '../features/programs/program_screens.dart';
import '../features/settings/language_choice_screen.dart';
import '../features/settings/settings_screen.dart';
import '../features/staff/staff_billing.dart';
import '../features/staff/staff_collection_screens.dart';
import '../features/staff/staff_people_screens.dart';
import '../features/staff/staff_proposal_screen.dart';
import '../features/staff/staff_screens.dart';
import '../l10n/l10n.dart';
import 'shell.dart';

/// Paths follow the website's wherever a screen exists on both
/// (/login, /register, /forgot-password, /reset-password, /verify-email), so a
/// link from an email or the site lands on the same screen in the app.
final routerProvider = Provider<GoRouter>((ref) {
  final refresh = ValueNotifier(0);
  ref
    ..listen(sessionProvider, (_, _) => refresh.value++)
    ..listen(
      settingsProvider.select((s) => s.language),
      (_, _) => refresh.value++,
    )
    ..onDispose(refresh.dispose);

  final router = GoRouter(
    initialLocation: '/',
    // A website link the app has no screen for opens that page in a browser
    // tab over the app. Not the outside browser: Android could hand a link
    // to this site straight back to the app.
    onException: (context, state, router) {
      launchUrl(
        AppConfig.website(
          state.uri.toString(),
          ref.read(l10nProvider).language,
        ),
        mode: LaunchMode.inAppBrowserView,
      );
      if (router.routerDelegate.currentConfiguration.isEmpty) router.go('/');
    },
    refreshListenable: refresh,
    redirect: (context, state) {
      final path = state.uri.path;
      // A website link carries its language as a prefix (/en/blog/...); the
      // app shows the same screen in the language it is already set to.
      if (stripLocalePrefix(path) case final bare when bare != path) {
        return state.uri.replace(path: bare).toString();
      }
      // The proposal document lives on the tracking screen in the app.
      if (path.startsWith('/proposal/') && !path.contains('/preview/')) {
        return Uri(
          path: '/track',
          queryParameters: {'code': path.substring('/proposal/'.length)},
        ).toString();
      }
      // The web's member inbox is the Inbox tab here. A message notice
      // written before the thread's kind was in its link
      // (/dashboard/messages/<id>) opens the list.
      if (path == '/dashboard/messages' ||
          RegExp(r'^/dashboard/messages/[^/]+$').hasMatch(path)) {
        return '/inbox';
      }
      if (path == '/dashboard/notifications') {
        return '/inbox?tab=notifications';
      }
      // A notice about a project's proposals opens its inbox, as the web
      // opens it in place with ?open=<id>.
      if (path == '/dashboard/projects') {
        if (state.uri.queryParameters['open'] case final id?
            when id.isNotEmpty) {
          return '/dashboard/projects/${Uri.encodeComponent(id)}/inbox';
        }
      }
      // The web's "open a shop" key is the shops page with ?new=1.
      if (path == '/dashboard/shops' &&
          state.uri.queryParameters['new'] == '1') {
        return '/dashboard/shops/new';
      }
      // The member home is the Me tab.
      if (path == '/dashboard') return '/me';
      // First run: the language comes before anything else.
      if (ref.read(settingsProvider).language == null) {
        return path == '/welcome' ? null : '/welcome';
      }
      if (path == '/welcome') return '/';

      // Screens that need an account send a signed-out visitor to sign in
      // and back again afterwards.
      final session = ref.read(sessionProvider);
      const private = ['/me/security', '/dashboard', '/staff'];
      if (!session.isLoading &&
          session.value == null &&
          private.any(path.startsWith)) {
        return Uri(path: '/login', queryParameters: {'from': path}).toString();
      }
      // The server refuses a member anyway; this keeps them off an empty desk.
      if (path.startsWith('/staff') && !(session.value?.isStaff ?? true)) {
        return '/me';
      }
      return null;
    },
    routes: [
      GoRoute(
        path: '/welcome',
        builder: (_, _) => const LanguageChoiceScreen(),
      ),
      StatefulShellRoute.indexedStack(
        builder: (context, state, shell) => AppShell(shell: shell),
        branches: [
          StatefulShellBranch(
            routes: [GoRoute(path: '/', builder: (_, _) => const HomeScreen())],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/explore',
                builder: (_, _) => const ExploreScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/inbox',
                builder: (_, state) =>
                    InboxScreen(tab: state.uri.queryParameters['tab']),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [GoRoute(path: '/me', builder: (_, _) => const MeScreen())],
          ),
        ],
      ),
      GoRoute(path: '/me/settings', builder: (_, _) => const SettingsScreen()),
      GoRoute(
        path: '/staff',
        builder: (_, _) => const StaffHomeScreen(),
        routes: [
          GoRoute(
            path: 'users',
            builder: (_, _) => const StaffUsersScreen(),
            routes: [
              GoRoute(
                path: 'new',
                builder: (_, _) => const StaffCreateAdminScreen(),
              ),
              GoRoute(
                path: ':id',
                builder: (_, state) => StaffUserScreen(
                  id: state.pathParameters['id']!,
                  row: state.extra is Map<String, Object?>
                      ? state.extra! as Map<String, Object?>
                      : null,
                ),
              ),
            ],
          ),
          GoRoute(path: 'roles', builder: (_, _) => const StaffRolesScreen()),
          GoRoute(
            path: 'manage/:collection',
            builder: (_, state) => StaffCollectionScreen(
              collection: state.pathParameters['collection']!,
            ),
            routes: [
              GoRoute(
                path: 'new',
                builder: (_, state) => StaffCollectionFormScreen(
                  collection: state.pathParameters['collection']!,
                ),
              ),
              GoRoute(
                path: ':id',
                builder: (_, state) => StaffCollectionFormScreen(
                  collection: state.pathParameters['collection']!,
                  row: state.extra is Map<String, Object?>
                      ? state.extra! as Map<String, Object?>
                      : null,
                ),
              ),
            ],
          ),
          GoRoute(
            path: 'analytics',
            builder: (_, _) => const StaffAnalyticsScreen(),
          ),
          GoRoute(path: 'audit', builder: (_, _) => const StaffAuditScreen()),
          GoRoute(
            path: 'plans',
            builder: (_, _) => const StaffPlansScreen(),
            routes: [
              GoRoute(
                path: 'grant',
                builder: (_, state) => StaffGrantScreen(
                  subject: state.uri.queryParameters['subject'],
                  holderId: state.uri.queryParameters['holder'],
                  holderName: state.uri.queryParameters['name'],
                ),
              ),
            ],
          ),
          GoRoute(
            path: 'accounts',
            builder: (_, _) => const StaffAccountsScreen(),
            routes: [
              GoRoute(
                path: 'company',
                builder: (_, _) => const StaffCompanyAccountScreen(),
              ),
            ],
          ),
          GoRoute(path: 'sms', builder: (_, _) => const StaffSmsScreen()),
          GoRoute(
            path: 'q/:queue',
            builder: (_, state) =>
                StaffQueueScreen(queueKey: state.pathParameters['queue']!),
            routes: [
              GoRoute(
                path: ':id',
                routes: [
                  GoRoute(
                    path: 'proposal',
                    builder: (_, state) => StaffProposalScreen(
                      requestId: state.pathParameters['id']!,
                      draft: state.extra is Map<String, Object?>
                          ? state.extra! as Map<String, Object?>
                          : null,
                    ),
                    routes: [
                      GoRoute(
                        path: ':proposalId',
                        builder: (_, state) => StaffProposalPreviewScreen(
                          proposalId: state.pathParameters['proposalId']!,
                        ),
                      ),
                    ],
                  ),
                ],
                builder: (_, state) => StaffItemScreen(
                  queueKey: state.pathParameters['queue']!,
                  id: state.pathParameters['id']!,
                  row: state.extra is Map<String, Object?>
                      ? state.extra! as Map<String, Object?>
                      : null,
                ),
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        path: '/dashboard/requests',
        builder: (_, _) => const RequestsScreen(),
      ),
      GoRoute(
        path: '/dashboard/applications',
        builder: (_, _) => const MyApplicationsScreen(),
      ),
      GoRoute(
        path: '/dashboard/saved-jobs',
        builder: (_, _) => const SavedJobsScreen(),
      ),
      GoRoute(
        path: '/dashboard/job-alerts',
        builder: (_, _) => const JobAlertsScreen(),
      ),
      GoRoute(
        path: '/dashboard/jobs',
        builder: (_, _) => const MyJobsScreen(),
        routes: [
          // The app's own pages; on the web these open in dialogs.
          GoRoute(path: 'new', builder: (_, _) => const JobEditorScreen()),
          GoRoute(
            path: ':jobId/edit',
            builder: (_, state) =>
                JobEditorScreen(jobId: state.pathParameters['jobId']),
          ),
          GoRoute(
            path: ':jobId/applicants',
            builder: (_, state) => ApplicantsScreen(
              jobId: state.pathParameters['jobId']!,
              title: state.uri.queryParameters['title'],
            ),
          ),
        ],
      ),
      GoRoute(
        path: '/dashboard/projects',
        builder: (_, _) => const ClientProjectsScreen(),
        routes: [
          GoRoute(path: 'new', builder: (_, _) => const PostProjectScreen()),
          GoRoute(
            path: ':id/edit',
            builder: (_, state) =>
                PostProjectScreen(projectId: state.pathParameters['id']),
          ),
          // The app's own page; on the web the inbox opens in place.
          GoRoute(
            path: ':id/inbox',
            builder: (_, state) =>
                ProjectInboxScreen(projectId: state.pathParameters['id']!),
          ),
        ],
      ),
      GoRoute(
        path: '/dashboard/bids',
        builder: (_, _) => const MyProposalsScreen(),
      ),
      GoRoute(
        path: '/dashboard/awards',
        builder: (_, _) => const AwardsScreen(),
      ),
      GoRoute(
        path: '/dashboard/invites',
        builder: (_, _) => const ProjectInvitesScreen(),
      ),
      GoRoute(
        path: '/dashboard/saved-projects',
        builder: (_, _) => const SavedProjectsScreen(),
      ),
      GoRoute(
        path: '/dashboard/project-alerts',
        builder: (_, _) => const ProjectAlertsScreen(),
      ),
      GoRoute(
        path: '/dashboard/services',
        builder: (_, _) => const MyServicesScreen(),
        routes: [
          GoRoute(path: 'new', builder: (_, _) => const ServiceEditorScreen()),
          GoRoute(
            path: ':id/edit',
            builder: (_, state) =>
                ServiceEditorScreen(serviceId: state.pathParameters['id']),
          ),
        ],
      ),
      GoRoute(
        path: '/dashboard/service-orders',
        builder: (_, state) => ServiceOrdersScreen(
          side: state.uri.queryParameters['side'] ?? 'buyer',
        ),
      ),
      GoRoute(
        path: '/dashboard/books',
        builder: (_, state) => MyBooksScreen(
          requests: state.uri.queryParameters['tab'] == 'requests',
        ),
        routes: [
          GoRoute(path: 'sell', builder: (_, _) => const SellBookScreen()),
          GoRoute(
            path: ':id/edit',
            builder: (_, state) =>
                SellBookScreen(offerId: state.pathParameters['id']),
          ),
        ],
      ),
      GoRoute(
        path: '/dashboard/book-purchases',
        builder: (_, _) => const BookPurchasesScreen(),
      ),
      GoRoute(
        path: '/dashboard/shops',
        builder: (_, _) => const MyShopsScreen(),
        routes: [
          GoRoute(path: 'new', builder: (_, _) => const ShopEditorScreen()),
          GoRoute(
            path: ':id/edit',
            builder: (_, state) =>
                ShopEditorScreen(shopId: state.pathParameters['id']),
          ),
          GoRoute(
            path: ':id/products',
            builder: (_, state) =>
                ShopListingsScreen(shopId: state.pathParameters['id']!),
            routes: [
              GoRoute(
                path: 'new',
                builder: (_, state) =>
                    ListingEditorScreen(shopId: state.pathParameters['id']!),
              ),
              GoRoute(
                path: ':productId/edit',
                builder: (_, state) => ListingEditorScreen(
                  shopId: state.pathParameters['id']!,
                  productId: state.pathParameters['productId'],
                ),
              ),
              GoRoute(
                path: ':productId/media',
                builder: (_, state) => ListingMediaScreen(
                  shopId: state.pathParameters['id']!,
                  productId: state.pathParameters['productId']!,
                ),
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        path: '/dashboard/company',
        builder: (_, _) => const MyCompanyScreen(),
      ),
      GoRoute(
        path: '/dashboard/profile',
        builder: (_, _) => const ProfileScreen(),
        routes: [
          GoRoute(
            path: 'freelancer',
            builder: (_, _) => const FreelancerCardScreen(),
          ),
        ],
      ),
      GoRoute(
        path: '/dashboard/expert',
        builder: (_, _) => const ExpertSelfScreen(),
      ),
      GoRoute(
        path: '/dashboard/billing',
        builder: (_, _) => const BillingScreen(),
      ),
      // Hosted checkout returns here as an App Link, with the reference the
      // server put into its own return URL.
      GoRoute(
        path: '/dashboard/billing/return',
        builder: (_, state) => PaymentReturnScreen(
          reference: state.uri.queryParameters['reference'] ?? '',
        ),
      ),
      GoRoute(
        path: '/dashboard/payouts',
        builder: (_, _) => const PayoutsScreen(),
      ),
      GoRoute(
        path: '/dashboard/transactions',
        builder: (_, _) => const TransactionsScreen(),
      ),
      // A public invoice, opened from a bill link or entered by code.
      GoRoute(
        path: '/pay',
        builder: (_, state) => PaymentRequestScreen(
          code: state.uri.queryParameters['code'] ?? '',
          reference: state.uri.queryParameters['reference'],
        ),
      ),
      GoRoute(
        path: '/dashboard/verification',
        builder: (_, _) => const VerificationScreen(),
      ),
      // Public: anyone may read a member's profile.
      GoRoute(
        path: '/profiles/:username',
        builder: (_, state) =>
            PublicProfileScreen(username: state.pathParameters['username']!),
      ),
      GoRoute(
        path: '/dashboard/messages/:kind/:threadId',
        builder: (_, state) => ThreadScreen(
          kind: state.pathParameters['kind']!,
          threadId: state.pathParameters['threadId']!,
        ),
      ),
      GoRoute(
        path: '/me/security',
        builder: (_, _) => const SecurityScreen(),
        routes: [
          GoRoute(
            path: 'two-factor',
            builder: (_, _) => const TwoFactorSetupScreen(),
          ),
          GoRoute(
            path: 'password',
            builder: (_, _) => const ChangePasswordScreen(),
          ),
          GoRoute(
            path: 'delete',
            builder: (_, _) => const DeleteAccountScreen(),
          ),
        ],
      ),
      GoRoute(
        path: '/login',
        builder: (_, state) =>
            LoginScreen(from: state.uri.queryParameters['from']),
        routes: [
          GoRoute(
            path: 'mfa',
            builder: (_, state) {
              final extra =
                  state.extra as ({String challengeToken, String? from})?;
              // A challenge lives only in memory; without one there is
              // nothing to answer, so start the sign-in again.
              if (extra == null) return const LoginScreen();
              return MfaScreen(
                challengeToken: extra.challengeToken,
                from: extra.from,
              );
            },
          ),
          // An account staff require two-factor on, before its first session.
          GoRoute(
            path: 'mfa-setup',
            builder: (_, state) {
              final extra = state.extra as ({String setupToken, String? from})?;
              if (extra == null) return const LoginScreen();
              return TwoFactorSetupScreen(
                setupToken: extra.setupToken,
                from: extra.from,
              );
            },
          ),
        ],
      ),
      // The company and its content, at the website's own paths.
      GoRoute(path: '/services', builder: (_, _) => const ServicesScreen()),
      GoRoute(path: '/about', builder: (_, _) => const AboutScreen()),
      GoRoute(path: '/team', builder: (_, _) => const TeamScreen()),
      GoRoute(path: '/portfolio', builder: (_, _) => const PortfolioScreen()),
      GoRoute(
        path: '/customers',
        builder: (_, _) => const OrganizationsScreen(customers: true),
      ),
      GoRoute(
        path: '/partners',
        builder: (_, _) => const OrganizationsScreen(customers: false),
      ),
      GoRoute(
        path: '/blog',
        builder: (_, _) => const BlogIndexScreen(),
        routes: [
          GoRoute(
            path: ':slug',
            builder: (_, state) => BlogPostScreen(
              slug: state.pathParameters['slug']!,
              locale: state.uri.queryParameters['lang'],
            ),
          ),
        ],
      ),
      GoRoute(
        path: '/insurance',
        builder: (_, _) => const InsuranceScreen(),
        routes: [
          // Before ':slug', which would otherwise take it as a product.
          GoRoute(
            path: 'third-party',
            builder: (_, _) => const ThirdPartyScreen(),
          ),
          GoRoute(
            path: ':slug',
            builder: (_, state) =>
                InsuranceProductScreen(slug: state.pathParameters['slug']!),
            routes: [
              GoRoute(
                path: 'apply',
                builder: (_, state) => InsuranceApplyScreen(
                  slug: state.pathParameters['slug']!,
                  initialStep:
                      int.tryParse(state.uri.queryParameters['step'] ?? '') ??
                      0,
                ),
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        path: '/programs',
        builder: (_, _) => const ProgramsScreen(),
        routes: [
          GoRoute(
            path: ':slug',
            builder: (_, state) =>
                ProgramScreen(slug: state.pathParameters['slug']!),
          ),
        ],
      ),
      GoRoute(
        path: '/dashboard/programs',
        builder: (_, _) => const MyProgramsScreen(),
      ),
      GoRoute(
        path: '/experts',
        builder: (_, _) => const ExpertsScreen(),
        routes: [
          GoRoute(
            path: ':slug',
            builder: (_, state) =>
                ExpertScreen(slug: state.pathParameters['slug']!),
          ),
        ],
      ),
      GoRoute(
        path: '/help',
        builder: (_, _) => const HelpCentreScreen(),
        routes: [
          // A guide's own address opens the centre with that guide on top.
          GoRoute(
            path: ':id',
            builder: (_, state) =>
                HelpCentreScreen(guide: state.pathParameters['id']),
          ),
        ],
      ),
      GoRoute(path: '/contact', builder: (_, _) => const ContactScreen()),
      GoRoute(
        path: '/pricing',
        builder: (_, state) =>
            PricingScreen(subject: state.uri.queryParameters['subject']),
      ),
      GoRoute(
        path: '/companies',
        builder: (_, _) => const CompaniesScreen(),
        routes: [
          GoRoute(
            path: ':slug',
            builder: (_, state) =>
                CompanyScreen(slug: state.pathParameters['slug']!),
          ),
        ],
      ),
      // The job board, its landing addresses, and a posting by its code.
      // The landing paths come first: 'in', 'category' and 'country' are
      // never codes.
      GoRoute(
        path: '/projects',
        builder: (_, state) =>
            ProjectBoardScreen(initial: state.uri.queryParameters),
        routes: [
          GoRoute(
            path: 'category/:category',
            builder: (_, state) => ProjectBoardScreen(
              categorySlug: state.pathParameters['category'],
            ),
          ),
          GoRoute(
            path: ':code',
            builder: (_, state) =>
                ProjectScreen(code: state.pathParameters['code']!),
          ),
        ],
      ),
      // The local market. The cart and orders stay on the website while
      // buying is off there too.
      GoRoute(
        path: '/marketplace',
        builder: (_, state) =>
            ShopsScreen(home: true, initial: state.uri.queryParameters),
        routes: [
          GoRoute(path: 'map', builder: (_, _) => const MarketMapScreen()),
          GoRoute(path: 'join', builder: (_, _) => const JoinMarketScreen()),
          GoRoute(
            path: 'shops',
            builder: (_, state) =>
                ShopsScreen(initial: state.uri.queryParameters),
            routes: [
              GoRoute(
                path: ':slug',
                builder: (_, state) => ShopScreen(
                  slug: state.pathParameters['slug']!,
                  kind: state.uri.queryParameters['kind'] ?? '',
                ),
              ),
            ],
          ),
          GoRoute(
            path: 'products',
            builder: (_, state) =>
                ProductsScreen(initial: state.uri.queryParameters),
            routes: [
              GoRoute(
                path: ':shop/:product',
                builder: (_, state) => ProductScreen(
                  shopSlug: state.pathParameters['shop']!,
                  slug: state.pathParameters['product']!,
                ),
              ),
            ],
          ),
        ],
      ),
      // The book market, a shelf's page and a book by its code; 'shelf'
      // is never a code.
      GoRoute(
        path: '/books',
        builder: (_, state) =>
            BookBoardScreen(initial: state.uri.queryParameters),
        routes: [
          GoRoute(
            path: 'shelf/:shelf',
            builder: (_, state) =>
                BookBoardScreen(shelfSlug: state.pathParameters['shelf']),
          ),
          GoRoute(
            path: ':code',
            builder: (_, state) =>
                BookScreen(code: state.pathParameters['code']!),
          ),
        ],
      ),
      GoRoute(
        path: '/freelancers',
        builder: (_, _) => TalentScreen(
          onInvite: (context, row) =>
              showInviteSheet(context, username: row.username),
        ),
      ),
      GoRoute(
        path: '/freelance-services',
        builder: (_, state) =>
            ServiceCatalogScreen(initial: state.uri.queryParameters),
        routes: [
          GoRoute(
            path: ':code',
            builder: (_, state) =>
                ServiceScreen(code: state.pathParameters['code']!),
          ),
        ],
      ),
      GoRoute(
        path: '/jobs',
        builder: (_, state) =>
            JobBoardScreen(initialParams: state.uri.queryParameters),
        routes: [
          GoRoute(
            path: 'in/:province',
            builder: (_, state) =>
                JobBoardScreen(provinceSlug: state.pathParameters['province']),
          ),
          GoRoute(
            path: 'category/:category',
            builder: (_, state) =>
                JobBoardScreen(categorySlug: state.pathParameters['category']),
          ),
          GoRoute(
            path: 'country/:country',
            builder: (_, state) =>
                JobBoardScreen(countryCode: state.pathParameters['country']),
          ),
          GoRoute(
            path: ':code',
            builder: (_, state) => JobScreen(
              code: state.pathParameters['code']!,
              toApply: state.uri.fragment == 'apply',
            ),
          ),
        ],
      ),
      // Client intake.
      GoRoute(
        path: '/start-project',
        builder: (_, state) => StartProjectScreen(
          need: state.uri.queryParameters['need'] ?? '',
          more: state.uri.queryParameters['more'] == '1',
        ),
      ),
      GoRoute(
        path: '/consult',
        builder: (_, state) =>
            ConsultScreen(expertSlug: state.uri.queryParameters['expert']),
      ),
      GoRoute(path: '/join', builder: (_, _) => const ResumeScreen()),
      GoRoute(
        path: '/volunteer',
        builder: (_, _) => const ResumeScreen(programme: true),
      ),
      GoRoute(
        path: '/track',
        builder: (_, state) =>
            TrackScreen(code: state.uri.queryParameters['code']),
      ),
      GoRoute(
        path: '/register',
        builder: (_, state) =>
            RegisterScreen(from: state.uri.queryParameters['from']),
      ),
      GoRoute(
        path: '/forgot-password',
        builder: (_, _) => const ForgotPasswordScreen(),
        routes: [
          GoRoute(path: 'sms', builder: (_, _) => const SmsResetScreen()),
        ],
      ),
      GoRoute(
        path: '/reset-password',
        builder: (_, state) =>
            ResetPasswordScreen(token: state.uri.queryParameters['token']),
      ),
      GoRoute(
        path: '/verify-email',
        builder: (_, state) =>
            VerifyEmailScreen(token: state.uri.queryParameters['token']),
      ),
    ],
  );

  // Crash reports say which screen they came from, never with its query
  // string: those carry reset and verification tokens.
  router.routerDelegate.addListener(() {
    Telemetry.route = router.routerDelegate.currentConfiguration.uri.path;
  });
  if (kDebugMode) GoRouter.optionURLReflectsImperativeAPIs = true;
  return router;
});

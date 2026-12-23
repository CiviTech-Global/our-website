import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api/api_client.dart';
import '../browse/browse.dart';

/// Courses, internships, projects and workshops, and registering in them.

const programKinds = ['COURSE', 'INTERNSHIP', 'PROJECT', 'WORKSHOP', 'OTHER'];

String? _text(Object? v) => v is String && v.trim().isNotEmpty ? v : null;
DateTime? _date(Object? v) => DateTime.tryParse(_text(v) ?? '');

/// One program, as the list, its own page and a registration all name it.
class Program {
  const Program({
    required this.id,
    required this.slug,
    required this.title,
    required this.kind,
    required this.format,
    required this.status,
    required this.price,
    this.summary = '',
    this.description,
    this.instructor,
    this.location,
    this.schedule,
    this.startsAt,
    this.endsAt,
    this.closesAt,
    this.coverUrl,
    this.seatsLeft,
    this.canRegister = false,
  });

  factory Program.fromJson(Map<String, Object?> j) => Program(
    id: '${j['id']}',
    slug: '${j['slug']}',
    title: '${j['title'] ?? ''}',
    kind: '${j['kind'] ?? 'OTHER'}',
    format: '${j['format'] ?? 'ONLINE'}',
    status: '${j['status'] ?? 'CLOSED'}',
    price: '${j['price'] ?? '0'}',
    summary: '${j['summary'] ?? ''}',
    description: _text(j['description']),
    instructor: _text(j['instructor']),
    location: _text(j['location']),
    schedule: _text(j['schedule']),
    startsAt: _date(j['startsAt']),
    endsAt: _date(j['endsAt']),
    closesAt: _date(j['registrationClosesAt']),
    coverUrl: _text(j['coverUrl']),
    seatsLeft: (j['seatsLeft'] as num?)?.toInt(),
    canRegister: j['canRegister'] == true,
  );

  final String id;
  final String slug;
  final String title;
  final String kind;
  final String format;
  final String status;

  /// Whole toman, as a string. "0" is free.
  final String price;
  final String summary;
  final String? description;
  final String? instructor;
  final String? location;
  final String? schedule;
  final DateTime? startsAt;
  final DateTime? endsAt;

  /// The last day to register.
  final DateTime? closesAt;
  final String? coverUrl;

  /// Null when there is no limit.
  final int? seatsLeft;
  final bool canRegister;
}

/// One registration of the signed-in member.
class Enrollment {
  const Enrollment({
    required this.id,
    required this.status,
    required this.lapsed,
    required this.price,
    required this.program,
    this.payCode,
    this.payBefore,
  });

  factory Enrollment.fromJson(Map<String, Object?> j) => Enrollment(
    id: '${j['id']}',
    status: '${j['status']}',
    lapsed: j['lapsed'] == true,
    price: '${j['price'] ?? '0'}',
    payCode: _text(j['payCode']),
    payBefore: _date(j['payBefore']),
    program: Program.fromJson(j['program']! as Map<String, Object?>),
  );

  final String id;
  final String status;

  /// Awaiting a payment that can no longer be made; the seat is gone.
  final bool lapsed;
  final String price;
  final String? payCode;
  final DateTime? payBefore;
  final Program program;

  /// A paid place is settled with us, not by a button.
  bool get canCancel =>
      !lapsed &&
      (status == 'PENDING_PAYMENT' || (status == 'CONFIRMED' && price == '0'));
}

BrowseQuery programsQuery(String? kind) =>
    BrowseQuery('/programs', {'kind': ?kind});

final programProvider = FutureProvider.autoDispose.family<Program, String>(
  (ref, slug) => ref
      .read(apiClientProvider)
      .get(
        '/programs/${Uri.encodeComponent(slug)}',
        parse: (d) => Program.fromJson(d! as Map<String, Object?>),
      ),
);

final myEnrollmentsProvider = FutureProvider.autoDispose<List<Enrollment>>(
  (ref) => ref
      .read(apiClientProvider)
      .get(
        '/programs/me/enrollments',
        parse: (d) => [
          for (final e in (d as List? ?? const []))
            if (e is Map<String, Object?>) Enrollment.fromJson(e),
        ],
      ),
);

final programActionsProvider = Provider<ProgramActions>(ProgramActions.new);

class ProgramActions {
  const ProgramActions(this._ref);

  final Ref _ref;

  /// Registers, and returns the code of the bill to pay, or null when the
  /// place is already confirmed.
  Future<String?> enroll(
    String slug, {
    required String fullName,
    required String phone,
    String note = '',
  }) async {
    final code = await _ref
        .read(apiClientProvider)
        .post(
          '/programs/${Uri.encodeComponent(slug)}/enroll',
          body: {
            'fullName': fullName.trim(),
            'phone': phone.trim(),
            if (note.trim().isNotEmpty) 'note': note.trim(),
          },
          parse: (d) => _text((d! as Map)['payCode']),
        );
    _refresh(slug);
    return code;
  }

  Future<void> cancel(Enrollment enrollment) async {
    await _ref
        .read(apiClientProvider)
        .post<Object?>('/programs/me/enrollments/${enrollment.id}/cancel');
    _refresh(enrollment.program.slug);
  }

  void _refresh(String slug) {
    _ref
      ..invalidate(myEnrollmentsProvider)
      ..invalidate(programProvider(slug));
  }
}

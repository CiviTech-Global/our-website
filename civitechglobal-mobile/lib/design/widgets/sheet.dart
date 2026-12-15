import 'package:flutter/material.dart';

/// Every sheet in the app opens through here.
///
/// On the root navigator, so a sheet always covers the tab bar instead of
/// opening underneath it. The theme draws the sheet and its drag handle.
///
/// Pass `framed: false` when the builder frames itself, as a draggable sheet
/// must (its frame has to be inside the drag, see [SheetFrame]).
Future<T?> showBaghSheet<T>(
  BuildContext context, {
  required WidgetBuilder builder,
  bool isScrollControlled = false,
  bool useSafeArea = false,
  bool framed = true,
}) => showModalBottomSheet<T>(
  context: context,
  useRootNavigator: true,
  isScrollControlled: isScrollControlled,
  useSafeArea: useSafeArea,
  // Clear of the system navigation bar: a sheet's last key sat under the
  // gesture bar on a phone with one.
  builder: (context) => SafeArea(
    top: false,
    child: framed ? SheetFrame(child: builder(context)) : builder(context),
  ),
);

/// A sheet's frame. The theme draws the sheet itself, so this only keeps the
/// call sites (a draggable sheet frames itself inside the drag) unchanged.
class SheetFrame extends StatelessWidget {
  const SheetFrame({required this.child, super.key});

  final Widget child;

  @override
  Widget build(BuildContext context) => child;
}

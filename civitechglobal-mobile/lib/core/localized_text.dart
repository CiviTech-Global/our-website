/// Server content is often stored as "Persian | English". Show the half that
/// belongs to the reader: a mixed-script title is what makes a Persian card
/// look broken, even though every glyph on it is fine. A plain value passes
/// through unchanged.
String localizedText(String value, String language) {
  if (!value.contains('|')) return value;
  final parts = value
      .split('|')
      .map((part) => part.trim())
      .where((part) => part.isNotEmpty)
      .toList();
  if (parts.isEmpty) return value;

  bool persian(String text) => text.runes.any(
    (rune) =>
        (rune >= 0x0600 && rune <= 0x06FF) ||
        (rune >= 0xFB1D && rune <= 0xFDFF),
  );

  if (language == 'fa') {
    return parts.firstWhere(persian, orElse: () => parts.last);
  }
  return parts.firstWhere((part) => !persian(part), orElse: () => parts.first);
}

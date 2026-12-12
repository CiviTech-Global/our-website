import 'package:civitech_global_flutter/core/localized_text.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  const bilingual = 'Backend Developer | بکاند دولوپر';
  const persianFirst = 'رایان تمدن جهان گستر | Rayan Tamaddon Jahan Gostar';

  test('Persian readers get only the Persian half', () {
    expect(localizedText(bilingual, 'fa'), 'بکاند دولوپر');
    expect(localizedText(persianFirst, 'fa'), 'رایان تمدن جهان گستر');
  });

  test('other languages get only the Latin half', () {
    expect(localizedText(bilingual, 'en'), 'Backend Developer');
    expect(localizedText(persianFirst, 'de'), 'Rayan Tamaddon Jahan Gostar');
  });

  test('a plain value is left alone', () {
    expect(
      localizedText('طراح رابط و تجربه کاربری', 'fa'),
      'طراح رابط و تجربه کاربری',
    );
    expect(localizedText('Remote', 'fa'), 'Remote');
  });
}

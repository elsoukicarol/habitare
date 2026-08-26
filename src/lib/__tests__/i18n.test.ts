import { t } from '../i18n';

describe('i18n', () => {
  describe('home.maintainerSubtitle', () => {
    it('pluralises to "buildings" when no building is assigned', () => {
      expect(t('home.maintainerSubtitle', { count: 0 })).toBe('0 buildings assigned.');
    });

    it('pluralises to "building" for a single assignment', () => {
      expect(t('home.maintainerSubtitle', { count: 1 })).toBe('1 building assigned.');
    });

    it('pluralises to "buildings" for several assignments', () => {
      expect(t('home.maintainerSubtitle', { count: 4 })).toBe('4 buildings assigned.');
    });
  });
});

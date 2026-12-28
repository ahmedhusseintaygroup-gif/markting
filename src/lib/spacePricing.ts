import { AdSpaceCategoryItem } from '../types';

export const DEFAULT_AVAILABLE_CLASSES: string[] = [
  'Class A+',
  'Class A',
  'Class B',
  'Class C'
];

export const buildDefaultClassPrices = (basePrice: number): Record<string, number> => ({
  'Class A+': Math.round((basePrice * 1.2) / 500) * 500,
  'Class A': basePrice,
  'Class B': Math.round((basePrice * 0.75) / 500) * 500,
  'Class C': Math.round((basePrice * 0.55) / 500) * 500
});

export const defaultSpaceCategories: AdSpaceCategoryItem[] = [
  {
    id: 'cat-facade',
    name: 'واجهة زجاجية',
    fullTitle: 'واجهة زجاجية رئيسية كاملة',
    defaultDimensions: '4.5م × 2.8م',
    defaultMonthlyPrice: 25000,
    classPrices: {
      'Class A+': 30000,
      'Class A': 25000,
      'Class B': 18500,
      'Class C': 13500
    },
    description: 'واجهة زجاجية رئيسية على الشارع العام بإضاءة كاملة ومعدل مشاهدة مرتفع',
    defaultPhotoUrl: 'facade',
    photos: []
  },
  {
    id: 'cat-lightbox',
    name: 'شاشة ضوئية',
    fullTitle: 'شاشة ضوئية إلكترونية على الواجهة',
    defaultDimensions: '3.0م × 2.0م',
    defaultMonthlyPrice: 22000,
    classPrices: {
      'Class A+': 26500,
      'Class A': 22000,
      'Class B': 16500,
      'Class C': 12000
    },
    description: 'شاشة ضوئية إلكترونية LED/Lightbox عالية السطوع على الواجهة',
    defaultPhotoUrl: 'facade',
    photos: []
  },
  {
    id: 'cat-gondola',
    name: 'رأس استاند جندولا',
    fullTitle: 'رأس استاند جندولا رئيسي',
    defaultDimensions: '1.2م × 1.9م',
    defaultMonthlyPrice: 18000,
    classPrices: {
      'Class A+': 22000,
      'Class A': 18000,
      'Class B': 13500,
      'Class C': 9500
    },
    description: 'موقع استراتيجي في تقاطع الممرات وأمام المدخل الرئيسي للصيدلية',
    defaultPhotoUrl: 'shelf',
    photos: []
  },
  {
    id: 'cat-eye-level',
    name: 'رف مستوى النظر',
    fullTitle: 'رف مستوى النظر الماسي (Eye-Level)',
    defaultDimensions: '1.0م × 0.4م',
    defaultMonthlyPrice: 14000,
    classPrices: {
      'Class A+': 17000,
      'Class A': 14000,
      'Class B': 10500,
      'Class C': 7500
    },
    description: 'رف مميز في مستوى نظر العميل داخل قسم التجميل والعناية الشخصية',
    defaultPhotoUrl: 'shelf',
    photos: []
  },
  {
    id: 'cat-pos',
    name: 'استاند كاشير POS',
    fullTitle: 'استاند كاشير الدفع السريع POS',
    defaultDimensions: '0.6م × 0.8م',
    defaultMonthlyPrice: 8500,
    classPrices: {
      'Class A+': 10500,
      'Class A': 8500,
      'Class B': 6500,
      'Class C': 4500
    },
    description: 'بجوار نقطة الدفع والمحاسبة الرئيسية للمنتجات سريعة الحركة',
    defaultPhotoUrl: 'shelf',
    photos: []
  },
  {
    id: 'cat-outdoor',
    name: 'مساحة خارجية',
    fullTitle: 'مساحة خارجية لجناح بروموتر ترويجي',
    defaultDimensions: '3.0م × 3.0م',
    defaultMonthlyPrice: 15000,
    classPrices: {
      'Class A+': 18000,
      'Class A': 15000,
      'Class B': 11500,
      'Class C': 8500
    },
    description: 'مساحة خارجية مجهزة أمام الفرع للفعاليات والقوافل الطبية',
    defaultPhotoUrl: 'promoter',
    photos: []
  }
];

export const normalizeSpaceCategoryItem = (cat: AdSpaceCategoryItem): AdSpaceCategoryItem => {
  const defaultMatch = defaultSpaceCategories.find(d => d.id === cat.id || d.name === cat.name);
  const baseFallbacks = defaultMatch?.classPrices || buildDefaultClassPrices(cat.defaultMonthlyPrice || 15000);
  return {
    ...cat,
    classPrices: {
      ...baseFallbacks,
      ...(cat.classPrices || {})
    }
  };
};

export const getSpacePriceForClassFromCategories = (
  spaceNameOrId: string,
  classTier?: string,
  categoriesSource: AdSpaceCategoryItem[] = defaultSpaceCategories
): number => {
  const cleanTarget = (spaceNameOrId || '').trim();
  const matchedCat =
    categoriesSource.find(
      c =>
        c.id === cleanTarget ||
        c.name === cleanTarget ||
        c.fullTitle === cleanTarget ||
        cleanTarget.includes(c.name) ||
        (c.fullTitle && cleanTarget.includes(c.fullTitle))
    ) || categoriesSource[0];

  if (!matchedCat) return 15000;

  if (classTier && matchedCat.classPrices && typeof matchedCat.classPrices[classTier] === 'number') {
    return matchedCat.classPrices[classTier];
  }

  return matchedCat.defaultMonthlyPrice || 15000;
};

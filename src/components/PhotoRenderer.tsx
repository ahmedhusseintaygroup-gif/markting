import React, { useState, useEffect } from 'react';
import {
  Store,
  Layers,
  Users,
  ShieldCheck,
  Sparkles,
  Flame,
  Eye,
  ImageOff,
  Pencil,
  Maximize2,
  Cloud
} from 'lucide-react';
import { PhotoEditorModal } from './PhotoEditorModal';
import {
  isPendingMediaRef,
  getCachedPendingObjectUrl,
  resolvePendingMediaFromIndexedDb,
  subscribeOfflineMediaFlushed
} from '../lib/offlineMediaQueue';

interface PhotoRendererProps {
  photoKey: string;
  title: string;
  category?: string;
  className?: string;
  galleryPhotos?: string[];
  enableEditor?: boolean;
  uploadFolder?: 'slots' | 'reports' | 'inspections' | 'artworks' | 'general';
  onSaveEditedPhoto?: (savedUrl: string) => void;
}

export const PhotoRenderer: React.FC<PhotoRendererProps> = ({
  photoKey = 'facade',
  title,
  category,
  className = 'w-full h-48',
  galleryPhotos = [],
  enableEditor = true,
  uploadFolder = 'general',
  onSaveEditedPhoto
}) => {
  const [localPhotoUrl, setLocalPhotoUrl] = useState<string>(photoKey);
  const [resolvedUrl, setResolvedUrl] = useState<string>(() =>
    isPendingMediaRef(photoKey) ? getCachedPendingObjectUrl(photoKey) || '' : photoKey
  );
  const [editorState, setEditorState] = useState<{ open: boolean; mode: 'view' | 'edit' }>({
    open: false,
    mode: 'view'
  });

  useEffect(() => {
    setLocalPhotoUrl(photoKey);
  }, [photoKey]);

  useEffect(() => {
    let active = true;
    if (!localPhotoUrl) {
      setResolvedUrl('');
      return;
    }
    if (isPendingMediaRef(localPhotoUrl)) {
      const cached = getCachedPendingObjectUrl(localPhotoUrl);
      if (cached) setResolvedUrl(cached);
      resolvePendingMediaFromIndexedDb(localPhotoUrl).then((objUrl) => {
        if (active && objUrl) setResolvedUrl(objUrl);
      });
    } else {
      setResolvedUrl(localPhotoUrl);
    }
    return () => {
      active = false;
    };
  }, [localPhotoUrl]);

  useEffect(() => {
    return subscribeOfflineMediaFlushed((pendingRef, cloudUrl) => {
      if (localPhotoUrl === pendingRef) {
        setLocalPhotoUrl(cloudUrl);
        setResolvedUrl(cloudUrl);
      }
    });
  }, [localPhotoUrl]);

  const isCompactThumb =
    className.includes('w-10') ||
    className.includes('w-11') ||
    className.includes('w-12') ||
    className.includes('w-14') ||
    className.includes('w-16') ||
    className.includes('h-10') ||
    className.includes('h-12');

  const handleSaveEdited = (editedDataUrl: string) => {
    setLocalPhotoUrl(editedDataUrl);
    if (onSaveEditedPhoto) {
      onSaveEditedPhoto(editedDataUrl);
    }
  };

  // شريط أزرار العرض المحسّن والتعديل والرسم على الصورة
  const renderInteractiveOverlay = () => {
    if (!enableEditor) return null;

    if (isCompactThumb) {
      return (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setEditorState({ open: true, mode: 'edit' });
          }}
          className="absolute inset-0 bg-black/45 opacity-0 group-hover/photo:opacity-100 transition-opacity flex items-center justify-center text-white cursor-pointer"
          title="عرض وتعديل الصورة وإضافة رسومات"
        >
          <Pencil className="w-3.5 h-3.5 text-amber-300" />
        </button>
      );
    }

    return (
      <div className="absolute bottom-2 left-2 z-20 flex items-center gap-1.5 opacity-95 sm:opacity-0 sm:group-hover/photo:opacity-100 transition-opacity">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setEditorState({ open: true, mode: 'view' });
          }}
          className="bg-slate-950/85 hover:bg-slate-900 backdrop-blur-xs text-white px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 border border-white/15 shadow-md cursor-pointer transition-all"
          title="معاينة وتكبير الصورة بجودة عالية"
        >
          <Maximize2 className="w-3 h-3 text-sky-400" />
          <span>تكبير</span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setEditorState({ open: true, mode: 'edit' });
          }}
          className="bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-700 hover:to-amber-700 text-white px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 border border-orange-400/40 shadow-md cursor-pointer transition-all"
          title="تعديل الصورة وإضافة رسومات وأسهم ومقاسات توضيحية"
        >
          <Pencil className="w-3 h-3" />
          <span>تعديل ورسم</span>
        </button>
      </div>
    );
  };

  const renderModal = () => {
    if (!enableEditor || !editorState.open) return null;
    return (
      <PhotoEditorModal
        isOpen={editorState.open}
        photoUrl={localPhotoUrl}
        title={title}
        category={category}
        galleryPhotos={galleryPhotos}
        uploadFolder={uploadFolder}
        initialMode={editorState.mode}
        onClose={() => setEditorState(prev => ({ ...prev, open: false }))}
        onSave={handleSaveEdited}
      />
    );
  };

  // في حال تم مسح الصورة explicitly
  if (!localPhotoUrl || localPhotoUrl === 'none') {
    return (
      <>
        <div
          className={`group/photo relative overflow-hidden rounded-xl bg-gradient-to-br from-slate-100 via-orange-50/40 to-slate-200/70 text-slate-500 flex flex-col justify-center items-center p-4 border-2 border-dashed border-orange-200 text-center ${className}`}
        >
          <ImageOff className="w-8 h-8 text-orange-400/80 mb-2" />
          <p className="text-xs font-extrabold text-slate-700 line-clamp-1">{title}</p>
          {!isCompactThumb && (
            <>
              <span className="text-[11px] text-orange-700 font-semibold mt-1">
                لا توجد صورة مرفوعة حالياً (اضغط لإضافة صورة أو رسم مخطط)
              </span>
              {enableEditor && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditorState({ open: true, mode: 'edit' });
                  }}
                  className="mt-2 px-2.5 py-1 bg-orange-600 hover:bg-orange-700 text-white text-[10px] rounded-lg font-bold flex items-center gap-1 shadow-xs cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                  <span>رسم مخطط توضيحي للمساحة</span>
                </button>
              )}
            </>
          )}
        </div>
        {renderModal()}
      </>
    );
  }

  // إذا كانت الصورة URL حقيقي أو صورة محفوظة مؤقتاً في IndexedDB
  if (
    resolvedUrl &&
    (resolvedUrl.startsWith('blob:') ||
      resolvedUrl.startsWith('data:image') ||
      resolvedUrl.startsWith('http') ||
      resolvedUrl.startsWith('/'))
  ) {
    return (
      <>
        <div className={`group/photo relative overflow-hidden rounded-xl bg-slate-950 ${className}`}>
          <img
            src={resolvedUrl}
            alt={title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover transition-transform duration-300 group-hover/photo:scale-103"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-60 pointer-events-none" />
          {isPendingMediaRef(localPhotoUrl) && !isCompactThumb && (
            <div className="absolute top-2 left-2 z-10 px-2 py-0.5 bg-amber-600/90 text-white text-[10px] rounded-md font-bold flex items-center gap-1 shadow-xs">
              <Cloud className="w-3 h-3" />
              <span>محفوظة مؤقتاً للرفع</span>
            </div>
          )}
          {category && !isCompactThumb && (
            <div className="absolute bottom-2 right-2 z-10 px-2.5 py-1 bg-black/75 backdrop-blur-sm text-amber-200 text-[11px] rounded-lg font-bold border border-amber-500/30 max-w-[55%] truncate">
              {category}
            </div>
          )}
          {renderInteractiveOverlay()}
        </div>
        {renderModal()}
      </>
    );
  }

  // تصاميم بصرية متقنة بديلة للصور بالألوان الساخنة (Warm Fiery Graphic Showcases) مع إمكانية الرسم عليها أيضاً
  switch (localPhotoUrl) {
    case 'facade':
      return (
        <>
          <div
            className={`group/photo relative overflow-hidden rounded-xl bg-gradient-to-br from-[#2a1306] via-[#1e0d04] to-[#130802] text-white flex flex-col justify-between p-4 border border-orange-800/40 shadow-inner ${className}`}
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs text-orange-300 font-bold">
                <Store className="w-4 h-4 text-orange-400" />
                <span>واجهة الصيدلية الزجاجية</span>
              </span>
              <span className="text-[11px] text-amber-300 bg-orange-950/80 border border-orange-800/50 px-2 py-0.5 rounded font-mono font-bold flex items-center gap-1">
                <Flame className="w-3 h-3 text-orange-500" />
                <span>إعلان مضاء 24/7</span>
              </span>
            </div>

            <div className="my-auto py-2">
              <div className="border border-orange-500/40 bg-gradient-to-r from-orange-950/40 to-orange-950/40 rounded-lg p-3 text-center backdrop-blur-xs">
                <p className="text-sm font-extrabold text-amber-100">{title}</p>
                <p className="text-[11px] text-orange-200/90 mt-1">مساحة رؤية مباشرة على الشارع الرئيسي وحركة المشاة</p>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-orange-200/80 border-t border-orange-950 pt-2">
              <span>دقة التركيب: 100%</span>
              <span className="text-amber-400 font-semibold">توثيق ميداني معتمد</span>
            </div>
            {renderInteractiveOverlay()}
          </div>
          {renderModal()}
        </>
      );

    case 'shelf':
      return (
        <>
          <div
            className={`group/photo relative overflow-hidden rounded-xl bg-gradient-to-br from-[#26150a] via-[#1a0c06] to-[#120703] text-white flex flex-col justify-between p-4 border border-orange-800/40 shadow-inner ${className}`}
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs text-orange-300 font-bold">
                <Layers className="w-4 h-4 text-amber-400" />
                <span>رأس استاند جندولا ورفوف</span>
              </span>
              <span className="text-[11px] text-amber-200 bg-orange-950/80 border border-orange-800/50 px-2 py-0.5 rounded font-mono font-bold flex items-center gap-1">
                <Eye className="w-3 h-3 text-amber-400" />
                <span>مستوى النظر Eye-Level</span>
              </span>
            </div>

            <div className="my-auto py-2">
              <div className="border border-orange-500/40 bg-gradient-to-r from-orange-950/40 to-amber-950/40 rounded-lg p-3 text-center backdrop-blur-xs">
                <p className="text-sm font-extrabold text-amber-100">{title}</p>
                <p className="text-[11px] text-orange-200/90 mt-1">تنسيق بلانوجرام رسمي مع بطاقات الأسعار الحصرية</p>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-orange-300/80 border-t border-orange-950 pt-2">
              <span>سعة المعروض: 140 عبوة</span>
              <span className="text-amber-400 font-semibold">جاهز للتسكين</span>
            </div>
            {renderInteractiveOverlay()}
          </div>
          {renderModal()}
        </>
      );

    case 'promoter':
      return (
        <>
          <div
            className={`group/photo relative overflow-hidden rounded-xl bg-gradient-to-br from-[#2c1406] via-[#200e04] to-[#140802] text-white flex flex-col justify-between p-4 border border-orange-800/40 shadow-inner ${className}`}
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs text-orange-300 font-bold">
                <Users className="w-4 h-4 text-amber-400" />
                <span>جناح بروموتر وفعالية ترويجية</span>
              </span>
              <span className="text-[11px] text-amber-300 bg-orange-950/80 border border-orange-800/50 px-2 py-0.5 rounded font-mono font-bold">
                فحص وتوزيع عينات
              </span>
            </div>

            <div className="my-auto py-2">
              <div className="border border-orange-500/40 bg-gradient-to-r from-orange-950/40 to-orange-950/30 rounded-lg p-3 text-center backdrop-blur-xs">
                <p className="text-sm font-extrabold text-amber-100">{title}</p>
                <p className="text-[11px] text-orange-200/90 mt-1">خيمة طبية مجهزة بجهاز تحليل الشعر والبشرة</p>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-orange-200/80 border-t border-orange-950 pt-2">
              <span>فريق معتمد (Promoters)</span>
              <span className="text-orange-400 font-semibold">تغطية حية</span>
            </div>
            {renderInteractiveOverlay()}
          </div>
          {renderModal()}
        </>
      );

    case 'inspection':
    case 'cold_chain':
      return (
        <>
          <div
            className={`group/photo relative overflow-hidden rounded-xl bg-gradient-to-br from-[#1f1609] via-[#140e04] to-[#0a0702] text-white flex flex-col justify-between p-4 border border-amber-800/40 shadow-inner ${className}`}
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs text-amber-300 font-bold">
                <ShieldCheck className="w-4 h-4 text-orange-400" />
                <span>فحص التفتيش الصيدلي وسلسلة التبريد</span>
              </span>
              <span className="text-[11px] text-amber-300 bg-amber-950/80 border border-amber-800/50 px-2 py-0.5 rounded font-mono font-bold">
                4.0°C داتا لوجر
              </span>
            </div>

            <div className="my-auto py-2">
              <div className="border border-amber-500/40 bg-gradient-to-r from-amber-950/40 to-orange-950/40 rounded-lg p-3 text-center backdrop-blur-xs">
                <p className="text-sm font-extrabold text-amber-100">{title}</p>
                <p className="text-[11px] text-amber-300/90 mt-1">مطابقة لمعايير هيئة الدواء ونقابة الصيادلة المصرية</p>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-amber-300/80 border-t border-amber-950 pt-2">
              <span>درجة الحرارة: منضبطة</span>
              <span className="text-amber-400 font-semibold">مطابق 100%</span>
            </div>
            {renderInteractiveOverlay()}
          </div>
          {renderModal()}
        </>
      );

    default:
      return (
        <>
          <div
            className={`group/photo relative overflow-hidden rounded-xl bg-gradient-to-br from-[#261306] via-[#1b0d04] to-[#110702] text-white flex flex-col justify-center items-center p-4 border border-orange-800/30 text-center ${className}`}
          >
            <Sparkles className="w-8 h-8 text-amber-400 mb-2" />
            <p className="text-sm font-bold text-amber-100">{title}</p>
            <span className="text-[11px] text-orange-300 mt-1">{category || 'مساحة إعلانية مصورة'}</span>
            {renderInteractiveOverlay()}
          </div>
          {renderModal()}
        </>
      );
  }
};

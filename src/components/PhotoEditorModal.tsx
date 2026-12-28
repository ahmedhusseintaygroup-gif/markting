import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  X,
  Pencil,
  Highlighter,
  MoveUpRight,
  Square,
  Circle,
  Minus,
  Type,
  Stamp,
  Undo2,
  Redo2,
  Trash2,
  Download,
  Check,
  ZoomIn,
  ZoomOut,
  RotateCw,
  RotateCcw,
  FlipHorizontal,
  FlipVertical,
  Sun,
  Contrast,
  Droplets,
  RefreshCw,
  Maximize2,
  Sparkles,
  Eye,
  Layers
} from 'lucide-react';
import { uploadCanvasBlobToSupabase } from '../lib/supabase';
import {
  isPendingMediaRef,
  getCachedPendingObjectUrl,
  resolvePendingMediaFromIndexedDb
} from '../lib/offlineMediaQueue';

export type DrawingTool =
  | 'view'
  | 'pen'
  | 'highlighter'
  | 'arrow'
  | 'rect'
  | 'circle'
  | 'line'
  | 'text'
  | 'stamp';

interface Point {
  x: number;
  y: number;
}

interface DrawAction {
  id: string;
  tool: Exclude<DrawingTool, 'view'>;
  color: string;
  lineWidth: number;
  points: Point[];
  startPoint?: Point;
  endPoint?: Point;
  text?: string;
}

interface PhotoEditorModalProps {
  isOpen: boolean;
  photoUrl: string;
  title: string;
  category?: string;
  galleryPhotos?: string[];
  uploadFolder?: 'slots' | 'reports' | 'inspections' | 'artworks' | 'general';
  initialMode?: 'view' | 'edit';
  onClose: () => void;
  onSave?: (savedUrl: string) => void;
  onSelectGalleryPhoto?: (photoUrl: string) => void;
}

const COLORS = [
  { hex: '#f97316', label: 'برتقالي طاي' },
  { hex: '#ef4444', label: 'أحمر تنبيهي' },
  { hex: '#10b981', label: 'أخضر معتمد' },
  { hex: '#eab308', label: 'ذهبي بارز' },
  { hex: '#3b82f6', label: 'أزرق توضيحي' },
  { hex: '#a855f7', label: 'بنفسجي' },
  { hex: '#ffffff', label: 'أبيض' },
  { hex: '#0f172a', label: 'أسود داكن' }
];

const LINE_WIDTHS = [
  { size: 3, label: 'رفيع' },
  { size: 6, label: 'متوسط' },
  { size: 10, label: 'عريض' },
  { size: 16, label: 'سميك' }
];

const QUICK_STAMPS = [
  '✓ مساحة متاحة للحجز',
  '★ مستوى النظر Eye-Level',
  '⚡ واجهة مضاءة 24/7',
  '📏 مقاس المساحة معتمد',
  '⚠ ملاحظة تحتاج مراجعة',
  '📌 موقع الإعلان المقترح'
];

export const PhotoEditorModal: React.FC<PhotoEditorModalProps> = ({
  isOpen,
  photoUrl,
  title,
  category,
  galleryPhotos = [],
  uploadFolder = 'general',
  initialMode = 'view',
  onClose,
  onSave,
  onSelectGalleryPhoto
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const baseImageRef = useRef<HTMLImageElement | HTMLCanvasElement | null>(null);

  const [activePhotoUrl, setActivePhotoUrl] = useState<string>(photoUrl);
  const [tool, setTool] = useState<DrawingTool>(initialMode === 'edit' ? 'pen' : 'view');
  const [color, setColor] = useState<string>('#f97316');
  const [lineWidth, setLineWidth] = useState<number>(6);
  const [customText, setCustomText] = useState<string>('مساحة إعلانية مميزة');
  const [selectedStamp, setSelectedStamp] = useState<string>(QUICK_STAMPS[0]);

  // سجل الرسومات (Undo / Redo)
  const [actions, setActions] = useState<DrawAction[]>([]);
  const [redoStack, setRedoStack] = useState<DrawAction[]>([]);
  const [currentAction, setCurrentAction] = useState<DrawAction | null>(null);
  const [isDrawing, setIsDrawing] = useState<boolean>(false);

  // تحسينات الصورة والفلاتر والتكبير
  const [zoom, setZoom] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0); // 0, 90, 180, 270
  const [flipH, setFlipH] = useState<boolean>(false);
  const [flipV, setFlipV] = useState<boolean>(false);
  const [brightness, setBrightness] = useState<number>(100);
  const [contrast, setContrast] = useState<number>(100);
  const [saturation, setSaturation] = useState<number>(100);
  const [showCompareOriginal, setShowCompareOriginal] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  useEffect(() => {
    setActivePhotoUrl(photoUrl);
  }, [photoUrl]);

  useEffect(() => {
    setTool(initialMode === 'edit' ? 'pen' : 'view');
  }, [initialMode, isOpen]);

  // إنشاء رسم جرافيكي افتراضي على Canvas في حال كانت الصورة رمزاً (facade / shelf / promoter / inspection)
  const createFallbackGraphicCanvas = useCallback(
    (key: string, imgTitle: string, imgCategory?: string): HTMLCanvasElement => {
      const offscreen = document.createElement('canvas');
      offscreen.width = 1200;
      offscreen.height = 750;
      const ctx = offscreen.getContext('2d');
      if (!ctx) return offscreen;

      // خلفية متدرجة دافئة
      const grad = ctx.createLinearGradient(0, 0, 1200, 750);
      if (key === 'shelf') {
        grad.addColorStop(0, '#2a1608');
        grad.addColorStop(0.5, '#1c0e05');
        grad.addColorStop(1, '#120802');
      } else if (key === 'inspection' || key === 'cold_chain') {
        grad.addColorStop(0, '#0f2922');
        grad.addColorStop(0.5, '#091c17');
        grad.addColorStop(1, '#05110e');
      } else {
        grad.addColorStop(0, '#2e1505');
        grad.addColorStop(0.5, '#1e0d03');
        grad.addColorStop(1, '#120701');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1200, 750);

      // شبكة هندسية خفيفة لتوضيح الأبعاد والمساحات
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.12)';
      ctx.lineWidth = 1;
      for (let x = 60; x < 1200; x += 60) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 750);
        ctx.stroke();
      }
      for (let y = 60; y < 750; y += 60) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(1200, y);
        ctx.stroke();
      }

      // رسم مخطط توضيحي لواجهة أو أرفف الصيدلية
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
      ctx.lineWidth = 3;
      ctx.strokeRect(90, 90, 1020, 560);

      if (key === 'shelf') {
        // رسم أرفف جندولا متدرجة
        for (let r = 0; r < 4; r++) {
          const y = 170 + r * 115;
          ctx.fillStyle = r === 1 ? 'rgba(249, 115, 22, 0.25)' : 'rgba(255, 255, 255, 0.05)';
          ctx.fillRect(140, y, 920, 85);
          ctx.strokeStyle = r === 1 ? '#f97316' : 'rgba(251, 191, 36, 0.4)';
          ctx.lineWidth = r === 1 ? 3 : 1.5;
          ctx.strokeRect(140, y, 920, 85);
        }
      } else {
        // رسم واجهة زجاجية وأعمدة
        ctx.fillStyle = 'rgba(249, 115, 22, 0.16)';
        ctx.fillRect(140, 150, 920, 360);
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 3;
        ctx.strokeRect(140, 150, 920, 360);
      }

      // النصوص التعريفية
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 36px Cairo, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(imgTitle || 'مساحة إعلانية بالفرع', 600, 330);

      ctx.fillStyle = '#fed7aa';
      ctx.font = 'bold 24px Cairo, sans-serif';
      ctx.fillText(imgCategory || 'مخطط المساحة الإعلانية — جاهز للرسم والتوضيح', 600, 385);

      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.font = '18px Cairo, sans-serif';
      ctx.fillText('استخدم أدوات الرسم أعلاه لتحديد الأبعاد أو إضافة أسهم وملاحظات على الصورة', 600, 615);

      return offscreen;
    },
    []
  );

  // تحميل الصورة الأساسية (بما في ذلك صور pending:// المخزنة في IndexedDB)
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const loadSource = async () => {
      let srcToLoad = activePhotoUrl;
      if (isPendingMediaRef(srcToLoad)) {
        srcToLoad = getCachedPendingObjectUrl(srcToLoad) || (await resolvePendingMediaFromIndexedDb(srcToLoad)) || '';
      }
      if (cancelled) return;

      const isRealUrl =
        Boolean(srcToLoad) &&
        (srcToLoad.startsWith('blob:') ||
          srcToLoad.startsWith('data:image') ||
          srcToLoad.startsWith('http') ||
          srcToLoad.startsWith('/'));

      if (isRealUrl) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          if (cancelled) return;
          baseImageRef.current = img;
          renderCanvas();
        };
        img.onerror = () => {
          if (cancelled) return;
          baseImageRef.current = createFallbackGraphicCanvas('facade', title, category);
          renderCanvas();
        };
        img.src = srcToLoad;
      } else {
        baseImageRef.current = createFallbackGraphicCanvas(activePhotoUrl || 'facade', title, category);
        renderCanvas();
      }
    };

    loadSource();
    return () => {
      cancelled = true;
    };
  }, [isOpen, activePhotoUrl, title, category, createFallbackGraphicCanvas]);

  // دالة رسم عنصر واحد (قلم، سهم، مستطيل، دائرة، نص، ختم)
  const drawSingleAction = (ctx: CanvasRenderingContext2D, act: DrawAction) => {
    ctx.save();
    ctx.strokeStyle = act.color;
    ctx.fillStyle = act.color;
    ctx.lineWidth = act.lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (act.tool === 'highlighter') {
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = act.lineWidth * 2.6;
    }

    if (act.tool === 'pen' || act.tool === 'highlighter') {
      if (act.points.length < 2) {
        if (act.points[0]) {
          ctx.beginPath();
          ctx.arc(act.points[0].x, act.points[0].y, act.lineWidth / 2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        return;
      }
      ctx.beginPath();
      ctx.moveTo(act.points[0].x, act.points[0].y);
      for (let i = 1; i < act.points.length; i++) {
        ctx.lineTo(act.points[i].x, act.points[i].y);
      }
      ctx.stroke();
    } else if (act.tool === 'line' && act.startPoint && act.endPoint) {
      ctx.beginPath();
      ctx.moveTo(act.startPoint.x, act.startPoint.y);
      ctx.lineTo(act.endPoint.x, act.endPoint.y);
      ctx.stroke();
    } else if (act.tool === 'arrow' && act.startPoint && act.endPoint) {
      const headLength = Math.max(18, act.lineWidth * 3.2);
      const dx = act.endPoint.x - act.startPoint.x;
      const dy = act.endPoint.y - act.startPoint.y;
      const angle = Math.atan2(dy, dx);

      ctx.beginPath();
      ctx.moveTo(act.startPoint.x, act.startPoint.y);
      ctx.lineTo(act.endPoint.x, act.endPoint.y);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(act.endPoint.x, act.endPoint.y);
      ctx.lineTo(
        act.endPoint.x - headLength * Math.cos(angle - Math.PI / 6),
        act.endPoint.y - headLength * Math.sin(angle - Math.PI / 6)
      );
      ctx.lineTo(
        act.endPoint.x - headLength * Math.cos(angle + Math.PI / 6),
        act.endPoint.y - headLength * Math.sin(angle + Math.PI / 6)
      );
      ctx.closePath();
      ctx.fill();
    } else if (act.tool === 'rect' && act.startPoint && act.endPoint) {
      const x = Math.min(act.startPoint.x, act.endPoint.x);
      const y = Math.min(act.startPoint.y, act.endPoint.y);
      const w = Math.abs(act.endPoint.x - act.startPoint.x);
      const h = Math.abs(act.endPoint.y - act.startPoint.y);
      ctx.fillStyle = `${act.color}18`;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
    } else if (act.tool === 'circle' && act.startPoint && act.endPoint) {
      const cx = (act.startPoint.x + act.endPoint.x) / 2;
      const cy = (act.startPoint.y + act.endPoint.y) / 2;
      const rx = Math.abs(act.endPoint.x - act.startPoint.x) / 2;
      const ry = Math.abs(act.endPoint.y - act.startPoint.y) / 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(2, rx), Math.max(2, ry), 0, 0, Math.PI * 2);
      ctx.fillStyle = `${act.color}18`;
      ctx.fill();
      ctx.stroke();
    } else if ((act.tool === 'text' || act.tool === 'stamp') && act.startPoint && act.text) {
      const fontSize = Math.max(20, act.lineWidth * 3.8);
      ctx.font = `bold ${fontSize}px Cairo, sans-serif`;
      const metrics = ctx.measureText(act.text);
      const padX = 16;
      const padY = 10;
      const boxW = metrics.width + padX * 2;
      const boxH = fontSize + padY * 2;
      const bx = act.startPoint.x - boxW / 2;
      const by = act.startPoint.y - boxH / 2;

      // خلفية داكنة أنيقة للنص مع إطار بلون الأداة
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 10);
      ctx.fill();

      ctx.lineWidth = 2.5;
      ctx.strokeStyle = act.color;
      ctx.stroke();

      ctx.fillStyle = act.color === '#0f172a' ? '#ffffff' : act.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(act.text, act.startPoint.x, act.startPoint.y);
    }

    ctx.restore();
  };

  // إعادة رسم اللوحة بالكامل
  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const baseImg = baseImageRef.current;
    if (!canvas || !baseImg) return;

    const rawW = baseImg instanceof HTMLImageElement ? baseImg.naturalWidth || 1200 : baseImg.width;
    const rawH = baseImg instanceof HTMLImageElement ? baseImg.naturalHeight || 750 : baseImg.height;

    // توحيد مقاس الرسم بدقة واضحة وحجم مناسب للتخزين المحلي والسحابي
    const targetW = Math.min(1100, Math.max(850, rawW));
    const targetH = Math.round((rawH / rawW) * targetW);

    const isRotated90 = rotation % 180 !== 0;
    canvas.width = isRotated90 ? targetH : targetW;
    canvas.height = isRotated90 ? targetW : targetH;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (!showCompareOriginal) {
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
    }

    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);

    ctx.drawImage(baseImg, -targetW / 2, -targetH / 2, targetW, targetH);
    ctx.restore();

    if (!showCompareOriginal) {
      actions.forEach(act => drawSingleAction(ctx, act));
      if (currentAction) {
        drawSingleAction(ctx, currentAction);
      }
    }
  }, [actions, currentAction, rotation, flipH, flipV, brightness, contrast, saturation, showCompareOriginal]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  if (!isOpen) return null;

  // حساب إحداثيات المؤشر بدقة داخل الـ Canvas
  const getCanvasCoordinates = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  };

  const handlePointerDown = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (tool === 'view') return;
    const pt = getCanvasCoordinates(e);

    if (tool === 'text' || tool === 'stamp') {
      const labelToPlace = tool === 'text' ? customText.trim() : selectedStamp;
      if (!labelToPlace) return;
      const newTextAction: DrawAction = {
        id: `act-${Date.now()}`,
        tool,
        color,
        lineWidth,
        points: [pt],
        startPoint: pt,
        text: labelToPlace
      };
      setActions(prev => [...prev, newTextAction]);
      setRedoStack([]);
      return;
    }

    setIsDrawing(true);
    setCurrentAction({
      id: `act-${Date.now()}`,
      tool,
      color,
      lineWidth,
      points: [pt],
      startPoint: pt,
      endPoint: pt
    });
  };

  const handlePointerMove = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !currentAction) return;
    const pt = getCanvasCoordinates(e);
    if (currentAction.tool === 'pen' || currentAction.tool === 'highlighter') {
      setCurrentAction(prev => (prev ? { ...prev, points: [...prev.points, pt] } : null));
    } else {
      setCurrentAction(prev => (prev ? { ...prev, endPoint: pt } : null));
    }
  };

  const handlePointerUp = () => {
    if (!isDrawing || !currentAction) return;
    setActions(prev => [...prev, currentAction]);
    setRedoStack([]);
    setCurrentAction(null);
    setIsDrawing(false);
  };

  const handleUndo = () => {
    if (actions.length === 0) return;
    const last = actions[actions.length - 1];
    setActions(prev => prev.slice(0, -1));
    setRedoStack(prev => [last, ...prev]);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[0];
    setRedoStack(prev => prev.slice(1));
    setActions(prev => [...prev, next]);
  };

  const handleClearDrawings = () => {
    setActions([]);
    setRedoStack([]);
    setCurrentAction(null);
  };

  const handleResetFilters = () => {
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setZoom(1);
  };

  const handleDownloadImage = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    const link = document.createElement('a');
    link.download = `${(title || 'tay-photo').replace(/\s+/g, '-')}-annotated.jpg`;
    link.href = dataUrl;
    link.click();
    setStatusBanner('تم تحميل الصورة المعدلة والرسومات بنجاح ✓');
    setTimeout(() => setStatusBanner(null), 3000);
  };

  const handleSaveToSystem = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !onSave) return;
    setIsSaving(true);
    try {
      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.84);
      });
      if (!blob) {
        setStatusBanner('تعذر تجهيز الصورة المعدلة للحفظ');
        setTimeout(() => setStatusBanner(null), 2500);
        return;
      }

      const uploadRes = await uploadCanvasBlobToSupabase(blob, uploadFolder);
      onSave(uploadRes.url);
      setActivePhotoUrl(uploadRes.url);
      setActions([]);
      setRedoStack([]);
      setStatusBanner(
        uploadRes.isCloudStorage
          ? 'تم رفع وحفظ الصورة المعدلة في السحابة بنجاح ✓'
          : 'تم حفظ الصورة المعدلة محلياً وسيتم رفعها تلقائياً عند عودة الإنترنت ✓'
      );
      setTimeout(() => {
        setStatusBanner(null);
        onClose();
      }, 900);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex flex-col justify-between p-2 sm:p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl max-w-6xl w-full mx-auto my-auto overflow-hidden flex flex-col max-h-[95vh]"
      >
        {/* 1. الشريط العلوي: عنوان الصورة وأزرار الحفظ والتحميل والإغلاق */}
        <div className="p-3 sm:px-5 bg-gradient-to-l from-orange-950/90 via-slate-900 to-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 text-white">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-orange-600/20 border border-orange-500/40 text-orange-400 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-extrabold text-sm sm:text-base text-white">{title}</h3>
                {category && (
                  <span className="px-2 py-0.5 rounded-md bg-orange-500/20 border border-orange-400/30 text-amber-300 text-[11px] font-bold">
                    {category}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                استوديو العرض الذكي والتعديل على الصور وإضافة الرسومات والأبعاد التوضيحية
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* زر التبديل بين وضع المعاينة ووضع الرسم */}
            <div className="flex items-center bg-slate-800 p-1 rounded-xl border border-slate-700 text-xs">
              <button
                type="button"
                onClick={() => setTool('view')}
                className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 transition-all cursor-pointer ${
                  tool === 'view' ? 'bg-slate-700 text-white shadow-xs' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>معاينة وتكبير</span>
              </button>
              <button
                type="button"
                onClick={() => setTool(tool === 'view' ? 'pen' : tool)}
                className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 transition-all cursor-pointer ${
                  tool !== 'view'
                    ? 'bg-gradient-to-r from-orange-600 to-amber-600 text-white shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>تعديل وإضافة رسومات</span>
              </button>
            </div>

            <button
              type="button"
              onMouseDown={() => setShowCompareOriginal(true)}
              onMouseUp={() => setShowCompareOriginal(false)}
              onMouseLeave={() => setShowCompareOriginal(false)}
              className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold cursor-pointer"
              title="اضغط مطولاً لمقارنة الصورة الأصلية قبل الرسم"
            >
              مقارنة بالأصل
            </button>

            <button
              type="button"
              onClick={handleDownloadImage}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-amber-400" />
              <span>تحميل الصورة</span>
            </button>

            {onSave && (
              <button
                type="button"
                onClick={handleSaveToSystem}
                disabled={isSaving}
                className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>حفظ التعديلات والرسومات</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl bg-slate-800 hover:bg-rose-600/80 text-slate-300 hover:text-white transition-colors cursor-pointer"
              title="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 2. شريط أدوات الرسم والتعديل والفلاتر */}
        <div className="p-2.5 sm:px-4 bg-slate-900/95 border-b border-slate-800 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* أدوات الرسم والأشكال */}
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[11px] font-bold text-slate-400 ml-1">أدوات الرسم:</span>
              {[
                { id: 'pen', label: 'قلم حر', icon: Pencil },
                { id: 'highlighter', label: 'تظليل شفاف', icon: Highlighter },
                { id: 'arrow', label: 'سهم توضيحي', icon: MoveUpRight },
                { id: 'rect', label: 'إطار مساحة', icon: Square },
                { id: 'circle', label: 'دائرة تحديد', icon: Circle },
                { id: 'line', label: 'خط / مقاس', icon: Minus },
                { id: 'text', label: 'كتابة نص', icon: Type },
                { id: 'stamp', label: 'ختم جاهز', icon: Stamp }
              ].map((item) => {
                const Icon = item.icon;
                const active = tool === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTool(item.id as DrawingTool)}
                    className={`px-2.5 py-1.5 rounded-xl font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      active
                        ? 'bg-orange-600 text-white shadow-sm ring-2 ring-orange-400/50'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* أزرار التراجع والإعادة ومسح الرسومات */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleUndo}
                disabled={actions.length === 0}
                className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-bold flex items-center gap-1 cursor-pointer"
                title="تراجع عن آخر رسم"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>تراجع</span>
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-bold flex items-center gap-1 cursor-pointer"
                title="إعادة الرسم"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleClearDrawings}
                disabled={actions.length === 0}
                className="px-2.5 py-1.5 rounded-xl bg-rose-950/70 hover:bg-rose-900 disabled:opacity-40 text-rose-200 border border-rose-800/60 font-bold flex items-center gap-1 cursor-pointer"
                title="مسح كل الرسومات المضافة"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>مسح الرسومات ({actions.length})</span>
              </button>
            </div>
          </div>

          {/* شريط الألوان وسمك الخط وإدخال النص أو الختم */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
            {/* اختيار اللون */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-bold text-slate-400">اللون:</span>
              {COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => {
                    setColor(c.hex);
                    if (tool === 'view') setTool('pen');
                  }}
                  title={c.label}
                  className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                    color === c.hex ? 'scale-125 border-white ring-2 ring-orange-500' : 'border-slate-600 opacity-85 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>

            {/* اختيار سمك الخط */}
            <div className="flex items-center gap-1">
              <span className="text-[11px] font-bold text-slate-400">السمك:</span>
              {LINE_WIDTHS.map((lw) => (
                <button
                  key={lw.size}
                  type="button"
                  onClick={() => setLineWidth(lw.size)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    lineWidth === lw.size
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {lw.label}
                </button>
              ))}
            </div>

            {/* حقل النص في حال اختيار أداة الكتابة */}
            {tool === 'text' && (
              <div className="flex items-center gap-2 bg-slate-800/90 px-3 py-1 rounded-xl border border-orange-500/50">
                <span className="text-[11px] font-bold text-amber-300">النص المراد وضعه بالضغط على الصورة:</span>
                <input
                  type="text"
                  value={customText}
                  onChange={(e) => setCustomText(e.target.value)}
                  placeholder="اكتب ملاحظة أو مقاس المساحة ثم اضغط على الصورة..."
                  className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-white font-bold w-56 focus:outline-none focus:border-orange-500"
                />
              </div>
            )}

            {/* قائمة الأختام الجاهزة في حال اختيار أداة الختم */}
            {tool === 'stamp' && (
              <div className="flex items-center gap-1.5 flex-wrap bg-slate-800/90 px-3 py-1 rounded-xl border border-orange-500/50">
                <span className="text-[11px] font-bold text-amber-300">اختر الختم ثم اضغط على الصورة:</span>
                {QUICK_STAMPS.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setSelectedStamp(st)}
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                      selectedStamp === st
                        ? 'bg-orange-600 text-white'
                        : 'bg-slate-900 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            )}

            {/* أدوات التدوير والتكبير وتحسين الإضاءة */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setZoom(z => Math.max(0.6, +(z - 0.2).toFixed(1)))}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                title="تصغير العرض"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono text-[11px] font-bold text-amber-400 px-1">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom(z => Math.min(2.4, +(z + 0.2).toFixed(1)))}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                title="تكبير العرض"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setRotation(r => (r + 90) % 360)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                title="تدوير 90 درجة يميناً"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setRotation(r => (r + 270) % 360)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                title="تدوير 90 درجة يساراً"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setFlipH(f => !f)}
                className={`p-1.5 rounded-lg cursor-pointer ${flipH ? 'bg-orange-600 text-white' : 'bg-slate-800 hover:bg-slate-700 text-slate-200'}`}
                title="قلب أفقي"
              >
                <FlipHorizontal className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setFlipV(f => !f)}
                className={`p-1.5 rounded-lg cursor-pointer ${flipV ? 'bg-orange-600 text-white' : 'bg-slate-800 hover:bg-slate-700 text-slate-200'}`}
                title="قلب رأسي"
              >
                <FlipVertical className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* 3. مساحة عرض الصورة والـ Canvas التفاعلي */}
        <div className="relative flex-1 bg-slate-950 overflow-auto flex items-center justify-center p-4 min-h-[380px]">
          <div
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: 'center center'
            }}
            className="transition-transform duration-150 shadow-2xl rounded-xl overflow-hidden border border-slate-800"
          >
            <canvas
              ref={canvasRef}
              onMouseDown={handlePointerDown}
              onMouseMove={handlePointerMove}
              onMouseUp={handlePointerUp}
              onMouseLeave={handlePointerUp}
              onTouchStart={handlePointerDown}
              onTouchMove={handlePointerMove}
              onTouchEnd={handlePointerUp}
              className={`max-w-full max-h-[62vh] w-auto h-auto block select-none ${
                tool === 'view' ? 'cursor-grab' : 'cursor-crosshair'
              }`}
            />
          </div>

          {/* إرشاد سريع للمستخدم */}
          <div className="absolute bottom-3 right-3 bg-slate-900/85 backdrop-blur-xs border border-slate-700/80 text-slate-200 px-3 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-2 pointer-events-none">
            {tool === 'view' ? (
              <span>وضع المعاينة: يمكنك تكبير الصورة أو الضغط على «تعديل وإضافة رسومات» للرسم عليها</span>
            ) : tool === 'text' || tool === 'stamp' ? (
              <span className="text-amber-300">اضغط في أي مكان على الصورة لوضع النص أو الختم المختار</span>
            ) : (
              <span className="text-orange-300">اسحب بالماوس أو اللمس فوق الصورة لرسم الشكل أو السهم التوضيحي</span>
            )}
          </div>

          {statusBanner && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-emerald-600 text-white px-4 py-2 rounded-xl shadow-xl font-bold text-xs flex items-center gap-2">
              <Check className="w-4 h-4" />
              <span>{statusBanner}</span>
            </div>
          )}
        </div>

        {/* 4. الشريط السفلي: فلاتر تحسين الإضاءة والسطوع والتباين + معرض الصور الإضافية */}
        <div className="p-3 sm:px-5 bg-slate-900 border-t border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-300">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <Sun className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-[11px] font-bold">السطوع ({brightness}%)</span>
              <input
                type="range"
                min="50"
                max="160"
                value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
                className="w-24 accent-orange-500 cursor-pointer"
              />
            </div>

            <div className="flex items-center gap-2">
              <Contrast className="w-3.5 h-3.5 text-orange-400" />
              <span className="text-[11px] font-bold">التباين ({contrast}%)</span>
              <input
                type="range"
                min="50"
                max="160"
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
                className="w-24 accent-orange-500 cursor-pointer"
              />
            </div>

            <div className="flex items-center gap-2">
              <Droplets className="w-3.5 h-3.5 text-sky-400" />
              <span className="text-[11px] font-bold">التشبع ({saturation}%)</span>
              <input
                type="range"
                min="20"
                max="180"
                value={saturation}
                onChange={(e) => setSaturation(Number(e.target.value))}
                className="w-24 accent-orange-500 cursor-pointer"
              />
            </div>

            <button
              type="button"
              onClick={handleResetFilters}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-bold cursor-pointer"
            >
              إعادة الضبط
            </button>
          </div>

          {/* شريط الصور المصغرة إن وجد ألبوم صور للمساحة */}
          {galleryPhotos.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto">
              <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1">
                <Layers className="w-3.5 h-3.5 text-orange-400" />
                <span>ألبوم المساحة ({galleryPhotos.length}):</span>
              </span>
              {galleryPhotos.map((gUrl, idx) => {
                const resolvedThumb = isPendingMediaRef(gUrl)
                  ? getCachedPendingObjectUrl(gUrl) || gUrl
                  : gUrl;
                return (
                  <img
                    key={idx}
                    src={resolvedThumb}
                    alt=""
                    onClick={() => {
                      setActivePhotoUrl(gUrl);
                      setActions([]);
                      setRedoStack([]);
                      onSelectGalleryPhoto?.(gUrl);
                    }}
                    className={`w-10 h-10 rounded-lg object-cover cursor-pointer border-2 transition-all ${
                      activePhotoUrl === gUrl ? 'border-orange-500 scale-105' : 'border-slate-700 opacity-70 hover:opacity-100'
                    }`}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

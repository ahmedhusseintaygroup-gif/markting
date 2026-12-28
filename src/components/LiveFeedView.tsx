import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { PhotoRenderer } from './PhotoRenderer';
import { isPendingMediaRef } from '../lib/offlineMediaQueue';
import { 
  Camera, 
  Plus, 
  Search, 
  Filter, 
  MapPin, 
  Clock, 
  User, 
  CheckCircle2, 
  X, 
  Upload,
  Layers,
  Store,
  Users,
  ShieldCheck,
  RefreshCw
} from 'lucide-react';
import { FieldTaskReport } from '../types';

export const LiveFeedView: React.FC = () => {
  const { fieldReports, branches, addFieldReport, uploadPhoto, slicePagination, loadMoreSlice } = useApp();

  const [filterCat, setFilterCat] = useState<string>('all');
  const [search, setSearch] = useState<string>('');
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState<boolean>(false);

  // حقول إضافة تقرير ميداني جديد
  const [formBranchId, setFormBranchId] = useState<string>(branches[0]?.id || '');
  const [formCategory, setFormCategory] = useState<FieldTaskReport['category']>('تركيب واجهة');
  const [formTitle, setFormTitle] = useState<string>('');
  const [formStaff, setFormStaff] = useState<string>('م. حسام علام (مشرف الدعاية)');
  const [formCompany, setFormCompany] = useState<string>('');
  const [formNotes, setFormNotes] = useState<string>('');
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState<string>('facade');

  useEffect(() => {
    if (branches.length > 0 && !branches.some(b => b.id === formBranchId)) {
      setFormBranchId(branches[0].id);
    }
  }, [branches, formBranchId]);

  const categories: { id: string; label: string; icon: React.ReactNode }[] = [
    { id: 'all', label: 'كافة التغطيات الحية', icon: <Camera className="w-3.5 h-3.5" /> },
    { id: 'تركيب واجهة', label: 'تركيب الواجهات', icon: <Store className="w-3.5 h-3.5" /> },
    { id: 'تجهيز أرفف', label: 'تجهيز الأرفف والبلانوجرام', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'تغطية فعالية', label: 'ايفنتات الفروع', icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'توثيق تفتيش صيدلي', label: 'توثيق التفتيش الصيدلي', icon: <ShieldCheck className="w-3.5 h-3.5" /> }
  ];

  const filteredReports = fieldReports.filter((rep) => {
    const matchCat = filterCat === 'all' || rep.category === filterCat;
    const matchSearch = 
      rep.title.toLowerCase().includes(search.toLowerCase()) ||
      rep.branchName.toLowerCase().includes(search.toLowerCase()) ||
      rep.assignedStaff.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsUploadingPhoto(true);
    try {
      const res = await uploadPhoto(file, 'reports');
      setUploadedPhotoUrl(res.url);
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleCreateReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (isUploadingPhoto) return;
    const branch = branches.find(b => b.id === formBranchId) || branches[0];
    if (!branch) return;

    addFieldReport({
      branchId: branch.id,
      branchName: branch.name,
      category: formCategory,
      title: formTitle,
      assignedStaff: formStaff,
      companyName: formCompany || undefined,
      notes: formNotes,
      photoUrl: uploadedPhotoUrl,
      status: 'verified'
    });

    setIsModalOpen(false);
    setFormTitle('');
    setFormNotes('');
    setUploadedPhotoUrl('facade');
  };

  return (
    <div className="space-y-6">
      
      {/* رأس الصفحة وزر رفع تقرير */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <span>تغطية الحملات الإعلانية والأداء الميداني لحظة بلحظة</span>
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            بث حي لتوثيق صور تجهيزات الأرفف، ملصقات الواجهات، وتواجد فرق البروموترز في الـ 75 فرعاً
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors shadow-xs self-start sm:self-auto"
        >
          <Camera className="w-4 h-4" />
          <span>رفع توثيق ميداني جديد بالصور</span>
        </button>
      </div>

      {/* أشرطة الفلترة والبحث */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-3 bg-white p-3 rounded-lg border border-slate-200">
        
        {/* أزرار التصنيفات */}
        <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0 scrollbar-none">
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setFilterCat(cat.id)}
              className={`flex items-center gap-1 px-2.5 py-1 text-xs rounded transition-colors whitespace-nowrap shrink-0 ${
                filterCat === cat.id
                  ? 'bg-slate-900 text-white font-medium'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {cat.icon}
              <span>{cat.label}</span>
            </button>
          ))}
        </div>

        {/* حقل البحث */}
        <div className="relative w-full md:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالفرع أو المشرف..."
            className="w-full pr-8 pl-3 py-1.5 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-emerald-600"
          />
        </div>

      </div>

      {/* شبكة بطاقات التوثيق الميداني بالصور */}
      {filteredReports.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center">
          <Camera className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-slate-800">لا توجد تقارير توثيق ميداني مسجلة حالياً</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            تم تفريغ التوثيقات التجريبية السابقة. يمكنك رفع أول تقرير ميداني مباشر مع الصور الآن.
          </p>
          <button
            onClick={() => setIsModalOpen(true)}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs"
          >
            <Camera className="w-4 h-4" />
            <span>رفع توثيق ميداني جديد بالصور</span>
          </button>
        </div>
      ) : (
        <>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-5">
          {filteredReports.map((rep) => (
            <div
              key={rep.id}
              className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-xs hover:border-slate-300 transition-all flex flex-col justify-between"
            >
              <div>
                {/* الصورة أو المحاكي المرئي المتقن */}
                <PhotoRenderer
                  photoKey={rep.photoUrl}
                  title={rep.title}
                  category={rep.category}
                  uploadFolder="reports"
                  className="w-full h-52"
                />

                {/* بيانات التقرير */}
                <div className="p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 text-sm line-clamp-1">{rep.title}</span>
                    <span className="text-[10px] text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded font-bold shrink-0">
                      {rep.category}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-500 text-[11px]">
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-slate-400" />
                      <strong>{rep.branchName}</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="flex items-center gap-1">
                      <User className="w-3 h-3 text-slate-400" />
                      <span>{rep.assignedStaff}</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="flex items-center gap-1 font-mono">
                      <Clock className="w-3 h-3 text-slate-400" />
                      <span>{rep.timestamp}</span>
                    </span>
                  </div>

                  {rep.notes && (
                    <p className="text-slate-600 bg-slate-50 p-2.5 rounded border border-slate-100 text-xs leading-relaxed mt-2">
                      {rep.notes}
                    </p>
                  )}
                </div>
              </div>

              <div className="p-3 bg-slate-50/50 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>{rep.companyName ? `الجهة: ${rep.companyName}` : 'توثيق دوري داخلي'}</span>
                <span className="text-emerald-700 font-bold flex items-center gap-1 text-[11px]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>معتمد من الإدارة</span>
                </span>
              </div>
            </div>
          ))}
        </div>
        {slicePagination.fieldReports?.hasMore && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              disabled={slicePagination.fieldReports.loading}
              onClick={() => loadMoreSlice('fieldReports')}
              className="px-5 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 text-xs font-bold text-slate-700 shadow-2xs cursor-pointer"
            >
              {slicePagination.fieldReports.loading ? 'جاري التحميل...' : 'تحميل المزيد من التقارير الميدانية'}
            </button>
          </div>
        )}
        </>
      )}

      {/* نافذة رفع تقرير ميداني جديد */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 max-w-lg w-full p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">رفع تقرير وتوثيق ميداني جديد</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateReport} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">الفرع الميداني (من شبكة الـ 75):</label>
                <select
                  value={formBranchId}
                  onChange={(e) => setFormBranchId(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2 bg-white"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.code} - {b.name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">نوع التوثيق الميداني:</label>
                  <select
                    value={formCategory}
                    onChange={(e) => {
                      const val = e.target.value as FieldTaskReport['category'];
                      setFormCategory(val);
                      const hasRealPhoto =
                        uploadedPhotoUrl.startsWith('http') || isPendingMediaRef(uploadedPhotoUrl);
                      if (!hasRealPhoto) {
                        if (val === 'تركيب واجهة') setUploadedPhotoUrl('facade');
                        else if (val === 'تجهيز أرفف') setUploadedPhotoUrl('shelf');
                        else if (val === 'تغطية فعالية') setUploadedPhotoUrl('promoter');
                        else setUploadedPhotoUrl('cold_chain');
                      }
                    }}
                    className="w-full border border-slate-300 rounded p-2 bg-white"
                  >
                    <option value="تركيب واجهة">تركيب بنر واجهة الصيدلية</option>
                    <option value="تجهيز أرفف">تجهيز وترتيب الأرفف (بلانوجرام)</option>
                    <option value="تغطية فعالية">تغطية فعالية بروموتر حية</option>
                    <option value="توثيق تفتيش صيدلي">توثيق تفتيش صيدلي / ثلاجة أدوية</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">الموظف / المشرف الموثق:</label>
                  <input
                    type="text"
                    value={formStaff}
                    onChange={(e) => setFormStaff(e.target.value)}
                    className="w-full border border-slate-300 rounded p-2"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">عنوان التقرير:</label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="مثال: الانتهاء من تجهيز استاند جندولا لوريال بالفرع"
                  className="w-full border border-slate-300 rounded p-2"
                  required
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">الشركة المستفيدة / العلامة التجارية:</label>
                <input
                  type="text"
                  value={formCompany}
                  onChange={(e) => setFormCompany(e.target.value)}
                  placeholder="مثال: بيوديرما أو إيفا فارما"
                  className="w-full border border-slate-300 rounded p-2"
                />
              </div>

              {/* اختيار أو التقاط الصورة */}
              <div>
                <label className="font-semibold text-slate-700 block mb-1">صورة التوثيق الميداني الحية (ترفع مباشرة إلى السحابة):</label>
                <div className="border border-slate-200 rounded p-3 bg-slate-50 text-center space-y-2">
                  <input
                    type="file"
                    accept="image/*"
                    id="live-photo-input"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                  <label htmlFor="live-photo-input" className="cursor-pointer inline-flex items-center justify-center gap-2 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold text-xs transition-colors">
                    {isUploadingPhoto ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>جاري الرفع المباشر إلى Supabase...</span>
                      </>
                    ) : (
                      <>
                        <Camera className="w-4 h-4" />
                        <span>التقاط صورة بالكاميرا أو اختيار ملف</span>
                      </>
                    )}
                  </label>
                  {(uploadedPhotoUrl.startsWith('http') || isPendingMediaRef(uploadedPhotoUrl)) && (
                    <div className="pt-1">
                      <PhotoRenderer
                        photoKey={uploadedPhotoUrl}
                        title="معاينة التوثيق"
                        enableEditor={false}
                        className="h-24 w-36 mx-auto rounded border border-emerald-300"
                      />
                      <span className="text-[11px] font-bold text-emerald-700 block mt-1">
                        {isPendingMediaRef(uploadedPhotoUrl)
                          ? '✓ تم حفظ الصورة محلياً وسيتم رفعها للسحابة فور توفر الإنترنت'
                          : '✓ تم رفع وتوثيق الصورة في السحابة بنجاح'}
                      </span>
                    </div>
                  )}
                  <span className="text-[10px] text-slate-400 block">
                    يتم حفظ الصورة في سحابة Supabase Storage وعرضها فوراً في البث الحي لإدارة التسويق
                  </span>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">تفاصيل وملاحظات الأداء:</label>
                <textarea
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="عدد المنتجات المرصوصة، مطابقة البلانوجرام، أو حالة الإضاءة..."
                  rows={2}
                  className="w-full border border-slate-300 rounded p-2"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isUploadingPhoto}
                  className="px-4 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded shadow-xs cursor-pointer"
                >
                  {isUploadingPhoto ? 'جاري رفع الصورة أولاً...' : 'نشر وحفظ التوثيق فورياً'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

    </div>
  );
};

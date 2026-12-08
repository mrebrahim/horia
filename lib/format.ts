export const EGP = (n: number | null | undefined) =>
  new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP", maximumFractionDigits: 0 })
    .format(Number(n ?? 0));

export const num = (n: number | null | undefined, d = 0) =>
  new Intl.NumberFormat("ar-EG", { maximumFractionDigits: d }).format(Number(n ?? 0));

export const pct = (n: number | null | undefined) =>
  `${new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 1 }).format(Number(n ?? 0))}%`;

export const dt = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleString("ar-EG", { dateStyle: "short", timeStyle: "short" }) : "—";

export const d = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleDateString("ar-EG", { dateStyle: "medium" }) : "—";

export const time = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }) : "—";

export const monthKey = (dd = new Date()) =>
  `${dd.getFullYear()}-${String(dd.getMonth() + 1).padStart(2, "0")}-01`;

export const monthLabel = (s: string) =>
  new Date(s).toLocaleDateString("ar-EG", { month: "long", year: "numeric" });

export const WEEKDAYS = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

export const L: Record<string, string> = {
  clinic: "عيادات", operations: "عمليات", radiology: "أشعة", lab: "تحاليل",
  pharmacy: "صيدلية", emergency: "طوارئ", admin: "إداري", inpatient: "تنويم",
  consultation: "كشف", followup: "إعادة", procedure: "إجراء", operation: "عملية",
  nursing: "تمريض", other: "أخرى",
  percent: "نسبة مئوية", fixed: "مبلغ ثابت", none: "بدون نسبة", inherit: "النسبة الافتراضية",
  visiting: "زائر", fulltime: "دوام كامل", partner: "شريك",
  nurse: "ممرض/ة", technician: "فني", receptionist: "استقبال", accountant: "حسابات",
  worker: "عامل", security: "أمن", pharmacist: "صيدلي", driver: "سائق", manager: "مدير",
  male: "ذكر", female: "أنثى",
  booked: "محجوز", confirmed: "مؤكد", arrived: "حضر", completed: "مكتمل",
  cancelled: "ملغي", no_show: "لم يحضر",
  walk_in: "حضور مباشر", phone: "تليفون", online: "أونلاين", referral: "تحويل",
  new: "جديد", service_only: "خدمة فقط",
  waiting: "في الانتظار", in_progress: "جاري",
  cash: "نقدي", card: "بطاقة", transfer: "تحويل", insurance: "تأمين", wallet: "محفظة",
  ordered: "تم الطلب", sample_collected: "تم السحب", scheduled: "مجدول", postponed: "مؤجل",
  salaries: "مرتبات", doctor_commissions: "نسب أطباء", supplies: "مستهلكات",
  medications: "أدوية", rent: "إيجار", utilities: "مرافق", maintenance: "صيانة",
  equipment: "أجهزة", marketing: "تسويق", taxes: "ضرائب",
  draft: "مبدئي", approved: "معتمد", paid: "مدفوع",
  admin_role: "مدير النظام", doctor: "طبيب", reception: "استقبال", viewer: "مشاهدة",
};

export const t = (k: string | null | undefined) => (k ? L[k] ?? k : "—");

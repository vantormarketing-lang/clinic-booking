import { createInternalNeonAuth } from "@neondatabase/auth";

let authClient;
const init = fetch("/api/config").then(async response => {
  if (!response.ok) throw new Error("إعداد تسجيل الدخول غير متوفر");
  const config = await response.json();
  authClient = createInternalNeonAuth(config.neonAuthBaseUrl);
  return authClient;
});
window.clinicAuth = {
  async signUp(email, password, name) {
    const auth = await init;
    const result = await auth.adapter.signUp.email({ email, password, name });
    if (result?.error) throw new Error(result.error.message || "تعذر إنشاء الحساب");
    const token = await auth.getJWTToken();
    if (!token) throw new Error("تم إنشاء الحساب لكن لم يتم إصدار جلسة دخول");
    return token;
  },
  async login(email, password) {
    const auth = await init;
    const result = await auth.adapter.signIn.email({ email, password });
    if (result?.error) throw new Error(result.error.message || "بيانات الدخول غير صحيحة");
    const token = await auth.getJWTToken();
    if (!token) throw new Error("لم يتم استلام رمز جلسة");
    return token;
  },
  async getToken() {
    const auth = await init;
    const token = await auth.getJWTToken();
    if (!token) throw new Error("لا توجد جلسة دخول نشطة. سجّل الدخول من صفحة الإدارة أولًا.");
    return token;
  },
  async signOut() {
    const auth = await init;
    await auth.adapter.signOut();
  }
};

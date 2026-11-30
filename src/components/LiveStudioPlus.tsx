import { useEffect, useState } from "react";
import { Copy, Download, Gift, Maximize2, MessageCircle, Mic, Minimize2, Pause, Play, Plus, Power, RefreshCw, Save, Search, SkipForward, Sparkles, Users, Volume2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DEFAULT_PLUS, livePhone, type InstantRule, type LiveEvent, type LiveLead } from "@/lib/live-plus";
import type { LivePlusController } from "@/lib/use-live-plus";

type Props = { controller: LivePlusController; events: LiveEvent[]; speaking: string; queueCount: number; connected: string; retryIn: number; paused: boolean; listening: boolean; onTalk: () => void; onPause: () => void; onSkip: () => void; onUnlock: () => void; onReply: (event: LiveEvent) => void; onSay: (text: string) => void; onPrepare: (texts: string[]) => Promise<void> };
const iconButton = "shrink-0";
export function LiveStudioPlus(p: Props) {
  const c = p.controller;
  const [open, setOpen] = useState(false); const [compact, setCompact] = useState(false);
  const [tab, setTab] = useState("comments"); const [search, setSearch] = useState("");
  const [rules, setRules] = useState<InstantRule[]>([]); const [vipText, setVipText] = useState(""); const [gifts, setGifts] = useState("");
  const [preparing, setPreparing] = useState(false); const [leadEdit, setLeadEdit] = useState<LiveLead | null>(null);
  const [leadFilter, setLeadFilter] = useState("all");
  useEffect(() => { setRules(c.config.rules); setVipText(c.config.vipReply); setGifts(c.config.vipGifts.join("، ")); }, [c.config]);
  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); toast.success("تم النسخ"); } catch { toast.error("تعذر النسخ، جرّب مرة ثانية"); } };
  const icon = (label: string, Icon: typeof Copy, action: () => void, disabled = false) => <Button size="icon" variant="outline" className={iconButton} title={label} aria-label={label} onClick={action} disabled={disabled}><Icon /></Button>;
  const filteredLeads = c.leads.filter((l) => (leadFilter === "all" || l.status === leadFilter) && `${l.user} ${l.handle} ${l.phone} ${l.text}`.includes(search));
  const comments = p.events.filter((e) => e.type === "comment").slice(0, compact ? 6 : 25);
  const download = () => { const blob = new Blob([JSON.stringify(c.leads, null, 2)], { type: "application/json" }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = "مهتمين-البث.json"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
  const toggleRow = (title: string, key: "instant" | "vip" | "capture" | "reconnect") => <label className="flex items-center justify-between gap-3 border-b py-3 text-sm"><span>{title}</span><Switch aria-label={title} checked={c.config[key]} disabled={!c.loaded} onCheckedChange={(v) => c.updateConfig({ [key]: v })} /></label>;
  const updateRule = (id: string, patch: Partial<InstantRule>) => setRules((all) => all.map((r) => r.id === id ? { ...r, ...patch } : r));
  return <>
    <Button size="icon" variant={c.enabled ? "default" : "outline"} className="fixed bottom-16 right-3 z-50 size-10 shadow-lg" title={c.enabled ? "تطوير البث — شغّال" : "فتح وتشغيل تطوير البث"} aria-label="تطوير البث" aria-expanded={open} onClick={() => { setOpen(true); if (c.loaded && !c.enabled) c.toggle(true); }}><Sparkles /></Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent dir="rtl" className={`z-[60] flex max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-3xl flex-col gap-3 overflow-hidden rounded-lg p-4 ${compact ? "max-w-lg" : ""}`}>
        <header className="flex items-center justify-between gap-2 pl-8">
          <div className="min-w-0"><DialogTitle className="flex items-center gap-2 text-base tracking-normal"><Sparkles className="size-4 text-primary" />تطوير البث</DialogTitle><DialogDescription className="mt-1 text-xs">{p.connected === "connected" ? "متصل بالبث" : p.connected === "connecting" ? "جاري الاتصال" : "غير متصل"}{p.retryIn > 0 ? ` · إعادة المحاولة خلال ${p.retryIn} ثوانٍ` : ""}</DialogDescription></div>
          <Switch aria-label="تشغيل تطوير البث" checked={c.enabled} disabled={!c.loaded} onCheckedChange={c.toggle} />
        </header>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 text-xs">
          <span className={c.enabled ? "text-success" : "text-muted-foreground"}>{c.enabled ? "● التطوير شغّال" : "○ التطوير مطفي"}</span>
          <div className="flex items-center gap-2"><span>{!c.loaded ? "جاري تحميل الإعدادات…" : c.saveState === "saving" ? "جاري الحفظ…" : c.saveState === "error" ? "لم تُحفظ التغييرات" : "محفوظ بالسحابة"}</span>{c.saveState === "error" && icon("إعادة الحفظ", RefreshCw, c.retrySave)}{icon(compact ? "عرض كامل" : "شاشة مدمجة", compact ? Maximize2 : Minimize2, () => setCompact(!compact))}</div>
        </div>
        <section className="space-y-2 border-b pb-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span>أم ندى الآن</span><span>{p.queueCount} بالطابور</span></div>
          <p className="min-h-12 break-words text-sm font-medium leading-relaxed" aria-live="polite">{p.speaking || "جاهزة"}</p>
          <div className="grid grid-cols-4 gap-2">
            <Button title="انطقي كلامي حرفياً" aria-label="انطقي كلامي حرفياً" onClick={p.onTalk} disabled={p.listening}><Mic />{p.listening ? "أسمعك" : "مايك"}</Button>
            <Button variant="secondary" title={p.paused ? "استئناف النطق" : "إيقاف النطق مؤقتاً"} aria-label={p.paused ? "استئناف النطق" : "إيقاف النطق مؤقتاً"} onClick={p.onPause}>{p.paused ? <Play /> : <Pause />}</Button>
            <Button variant="secondary" title="تخطي الصوت" aria-label="تخطي الصوت" onClick={p.onSkip}><SkipForward /></Button>
            <Button variant="secondary" title="تفعيل الصوت" aria-label="تفعيل الصوت" onClick={p.onUnlock}><Volume2 /></Button>
          </div>
        </section>
        <Tabs value={tab} onValueChange={setTab} className="min-h-0 overflow-y-auto overscroll-contain">
          <TabsList className="grid h-auto w-full grid-cols-4">
            <TabsTrigger value="comments" className="gap-1 px-1 text-xs"><MessageCircle className="size-3" /><span>التعليقات</span></TabsTrigger>
            <TabsTrigger value="leads" className="gap-1 px-1 text-xs"><Users className="size-3" /><span>المهتمين</span></TabsTrigger>
            <TabsTrigger value="replies" className="gap-1 px-1 text-xs"><Sparkles className="size-3" /><span>الردود</span></TabsTrigger>
            <TabsTrigger value="settings" className="gap-1 px-1 text-xs"><Power className="size-3" /><span>التحكم</span></TabsTrigger>
          </TabsList>
          <TabsContent value="comments" className="space-y-2">
            {comments.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">ما فيه تعليقات بعد</p>}
            {comments.map((e) => <article key={e.id} className="space-y-2 rounded-lg border p-3">
              <div className="flex items-center justify-between gap-2 text-xs"><strong className="break-words">{e.user}</strong><span className="shrink-0 text-muted-foreground">{e.sim ? "محاكاة" : new Date(e.at).toLocaleTimeString("ar-SA", { hour: "2-digit", minute: "2-digit" })}</span></div>
              <p className="break-words text-sm">{e.text}</p>
              <div className="flex flex-wrap items-center gap-2"><Button size="sm" variant="secondary" disabled={!c.enabled} onClick={() => p.onReply(e)}><MessageCircle />ردي عليه</Button><Button size="sm" variant="outline" disabled={!c.loaded} onClick={() => c.capture(e)}><Save />{c.leads.some((l) => l.eventId === e.id) ? "محفوظ" : "حفظ مهتم"}</Button>{icon("نسخ التعليق", Copy, () => void copy(e.text ?? ""))}</div>
            </article>)}
            {p.events.some((e) => e.type === "gift") && <section className="border-t pt-3"><h3 className="mb-2 flex items-center gap-2 text-sm font-semibold"><Gift className="size-4" />آخر الهدايا</h3>{p.events.filter((e) => e.type === "gift").slice(0, 5).map((e) => <div key={e.id} className="flex justify-between gap-2 border-b py-2 text-xs"><span>{e.user}</span><span>{e.gift} × {e.count ?? 1}{e.sim ? " · محاكاة" : ""}</span></div>)}</section>}
          </TabsContent>
          <TabsContent value="leads" className="space-y-3">
            <div className="flex items-center gap-2"><div className="relative min-w-0 flex-1"><Search className="absolute right-3 top-3 size-4 text-muted-foreground" /><Input aria-label="بحث المهتمين" className="pr-9" placeholder="اسم، رقم أو مواصفات" value={search} onChange={(e) => setSearch(e.target.value)} /></div>{icon("تصدير المهتمين", Download, download, !c.leads.length)}</div>
            <select aria-label="حالة المهتمين" value={leadFilter} onChange={(e) => setLeadFilter(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm"><option value="all">الكل ({c.leads.length})</option><option value="new">جديد</option><option value="contacted">تم التواصل</option><option value="done">مكتمل</option></select>
            {!filteredLeads.length && <p className="py-6 text-center text-sm text-muted-foreground">لا توجد طلبات محفوظة</p>}
            {filteredLeads.map((l) => <article key={l.id} className="space-y-2 rounded-lg border p-3">
              <div className="flex justify-between gap-2"><strong className="break-words text-sm">{l.user}</strong><span className="text-xs text-muted-foreground">{l.sim ? "محاكاة" : "من البث"}</span></div>
              {l.handle && <p className="break-all text-xs text-muted-foreground" dir="ltr">@{l.handle}</p>}
              <p className="whitespace-pre-wrap break-words text-sm">{l.text}</p>{l.phone && <p dir="ltr" className="text-sm">{l.phone}</p>}
              <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => setLeadEdit({ ...l })}>تعديل الطلب</Button>{icon("نسخ بيانات المهتم", Copy, () => void copy(`${l.user}\n${l.handle ? `@${l.handle}\n` : ""}${l.phone}\n${l.text}`))}{l.phone && <Button size="sm" variant="secondary" asChild><a href={`https://wa.me/${l.phone.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer"><MessageCircle />واتساب</a></Button>}</div>
              <select aria-label={`حالة ${l.user}`} value={l.status} onChange={(e) => c.updateLead(l.id, { status: e.target.value as LiveLead["status"] })} className="w-full rounded-md border bg-background px-2 py-2 text-xs"><option value="new">جديد</option><option value="contacted">تم التواصل</option><option value="done">مكتمل</option></select>
              {leadEdit?.id === l.id && <div className="space-y-2 border-t pt-3"><label className="block text-xs">رقم الواتساب مع مفتاح الدولة<Input dir="ltr" aria-label="رقم المهتم" value={leadEdit.phone} onChange={(e) => setLeadEdit({ ...leadEdit, phone: e.target.value })} placeholder="+966… / +967…" /></label><label className="block text-xs">نوع الطلب<select aria-label="نوع الطلب" value={leadEdit.gender} onChange={(e) => setLeadEdit({ ...leadEdit, gender: e.target.value as LiveLead["gender"] })} className="mt-1 w-full rounded-md border bg-background px-3 py-2"><option value="unknown">غير محدد</option><option value="groom">عريس</option><option value="bride">عروسة</option></select></label><Textarea aria-label="تفاصيل المهتم" value={leadEdit.text} onChange={(e) => setLeadEdit({ ...leadEdit, text: e.target.value })} /><div className="flex gap-2"><Button size="sm" onClick={() => { if (!leadEdit) return; const phone = livePhone(leadEdit.phone); if (leadEdit.phone.trim() && !phone) { toast.error("اكتب رقم صحيح مع مفتاح الدولة"); return; } c.updateLead(l.id, { phone, text: leadEdit.text, gender: leadEdit.gender }); setLeadEdit(null); }}><Save />حفظ الطلب</Button><Button size="sm" variant="ghost" onClick={() => setLeadEdit(null)}>إلغاء</Button></div></div>}
            </article>)}
          </TabsContent>
          <TabsContent value="replies" className="space-y-3">
            {rules.map((r) => <article key={r.id} className="space-y-2 rounded-lg border p-3">
              <div className="flex items-center gap-2"><Input aria-label="اسم الرد" value={r.title} onChange={(e) => updateRule(r.id, { title: e.target.value })} /><Switch aria-label={`تفعيل ${r.title}`} checked={r.enabled} onCheckedChange={(v) => updateRule(r.id, { enabled: v })} /></div>
              <label className="block text-xs text-muted-foreground">الكلمات المفتاحية<Input aria-label={`كلمات ${r.title}`} className="mt-1" value={r.keywords.join("، ")} onChange={(e) => updateRule(r.id, { keywords: e.target.value.split(/[,،]/).map((k) => k.trim()).filter(Boolean) })} /></label>
              <Textarea aria-label={`نص ${r.title}`} value={r.reply} onChange={(e) => updateRule(r.id, { reply: e.target.value })} maxLength={1400} />
              <div className="flex gap-2">{icon(`نطق ${r.title}`, Play, () => p.onSay(r.reply), !c.enabled || !r.reply.trim())}{icon(`نسخ ${r.title}`, Copy, () => void copy(r.reply))}{icon(`حذف الرد ${r.title}`, X, () => { if (confirm("حذف هذا الرد من التطوير؟")) setRules((all) => all.filter((x) => x.id !== r.id)); })}</div>
            </article>)}
            <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => setRules((all) => [...all, { id: crypto.randomUUID(), title: "رد جديد", keywords: [], reply: "", enabled: true }])}><Plus />إضافة رد</Button><Button size="sm" disabled={!c.loaded || rules.some((r) => !r.reply.trim() || !r.keywords.length)} onClick={() => { c.updateConfig({ rules }); toast("جاري حفظ الردود"); }}><Save />حفظ الردود</Button></div>
            <Button variant="secondary" className="w-full" disabled={!c.enabled || preparing} onClick={async () => { setPreparing(true); try { await p.onPrepare(c.config.rules.filter((r) => r.enabled).map((r) => r.reply)); toast.success("الأصوات الجاهزة محفوظة"); } catch (e) { toast.error(e instanceof Error ? e.message : "تعذر تجهيز الأصوات"); } finally { setPreparing(false); } }}><Volume2 />{preparing ? "جاري تجهيز الصوت…" : "تجهيز أصوات الردود"}</Button>
            <p className="text-xs text-muted-foreground">تجهيز صوت جديد يُحسب من رصيد مزوّد الصوت؛ المحفوظ يُعاد استخدامه.</p>
          </TabsContent>
          <TabsContent value="settings" className="space-y-3">
            {toggleRow("ردود الكلمات المفتاحية", "instant")}{toggleRow("شكر الهدايا الكبيرة", "vip")}{toggleRow("حفظ طلبات الزواج تلقائياً", "capture")}{toggleRow("إعادة الاتصال عند انقطاع الشبكة", "reconnect")}
            <label className="block text-xs">مهلة الرد لنفس الشخص (ثوانٍ)<Input aria-label="مهلة الرد لنفس الشخص" type="number" min={5} max={300} value={c.config.cooldown} onChange={(e) => c.updateConfig({ cooldown: Math.max(5, Math.min(300, Number(e.target.value) || 30)) })} className="mt-1" /></label>
            <label className="block text-xs">الهدايا الكبيرة<Input aria-label="الهدايا الكبيرة" value={gifts} onChange={(e) => setGifts(e.target.value)} className="mt-1" /></label>
            <label className="block text-xs">رد الشكر<Textarea aria-label="رد الهدايا الكبيرة" value={vipText} onChange={(e) => setVipText(e.target.value)} maxLength={1400} className="mt-1" /></label>
            <Button size="sm" disabled={!c.loaded || !vipText.trim() || !gifts.trim()} onClick={() => c.updateConfig({ vipGifts: gifts.split(/[,،]/).map((g) => g.trim()).filter(Boolean), vipReply: vipText })}><Save />حفظ شكر الهدايا</Button>
            <div className="border-t pt-3"><Button variant="outline" size="sm" onClick={() => { if (confirm("استعادة ردود وإعدادات التطوير؟ الطلبات المحفوظة ما تتغير.")) c.updateConfig(DEFAULT_PLUS); }}><RefreshCw />استعادة إعدادات التطوير</Button></div>
          </TabsContent>
        </Tabs>
        <footer className="flex items-center justify-between gap-2 border-t pt-2 text-xs text-muted-foreground"><span className="min-w-0 truncate">{c.lastReply ? `آخر رد: ${c.lastReply}` : "أدوات البث السابقة كما هي"}</span><Button size="sm" variant="ghost" onClick={() => setOpen(false)}>{compact ? "إخفاء الشاشة" : "إخفاء اللوحة"}</Button></footer>
      </DialogContent>
    </Dialog>
  </>;
}

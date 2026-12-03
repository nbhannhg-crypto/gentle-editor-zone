import { Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import { type HostConfig, HOST_FEES_REPLY } from "@/lib/live-auto-host";

export function LiveAutoHostSettings({ config, onChange, disabled = false }: { config: HostConfig; onChange: (config: HostConfig) => void; disabled?: boolean }) {
  return <Dialog>
    <DialogTrigger asChild><Button size="icon" variant="ghost" disabled={disabled} aria-label="إعدادات الخطابة التلقائية" title="إعدادات الخطابة التلقائية"><Settings2 /></Button></DialogTrigger>
    <DialogContent className="z-[70] max-h-[80dvh] overflow-y-auto" dir="rtl">
      <DialogHeader><DialogTitle>الخطابة التلقائية</DialogTitle><DialogDescription>الترحيب وسوالف الزواج</DialogDescription></DialogHeader>
      <label className="space-y-1 text-sm">مدة السكوت بالثواني<Input type="number" min={15} max={120} value={config.idleSec} onChange={(e) => onChange({ ...config, idleSec: Math.max(15, Math.min(120, Number(e.target.value) || 20)) })} /></label>
      <label className="flex items-center justify-between gap-2 text-sm">ترحيب بالداخلين<Switch checked={config.welcomes} onCheckedChange={(welcomes) => onChange({ ...config, welcomes })} /></label>
      <label className="flex items-center justify-between gap-2 text-sm">ردود الزواج والتسجيل والرسوم<Switch checked={config.marriageReplies} onCheckedChange={(marriageReplies) => onChange({ ...config, marriageReplies })} /></label>
      <div className="space-y-3">{config.lines.map((line, index) => <label key={index} className="block space-y-1 text-sm">عبارة {index + 1}<Textarea aria-label={`عبارة ${index + 1}`} rows={3} value={line} readOnly={line === HOST_FEES_REPLY} onChange={(e) => onChange({ ...config, lines: config.lines.map((text, i) => i === index ? e.target.value.slice(0, 600) : text) })} /></label>)}</div>
    </DialogContent>
  </Dialog>;
}
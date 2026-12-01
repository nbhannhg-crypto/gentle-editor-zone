import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { DEFAULT_PLUS, insertLead, isLeadComment, makeLiveLead, matchInstant, normalizeLiveText, PlusEventGuard, vipReply, type LiveEvent, type LiveLead, type PlusConfig } from "@/lib/live-plus";

type Snapshot = { config: PlusConfig; leads: LiveLead[] };
const KEY = "live_plus_v1";
export function useLivePlus(storeId: string | undefined, enqueue: (label: string, text: string, front?: boolean) => void) {
  const [enabled, setEnabled] = useState(false);
  const [config, setConfig] = useState<PlusConfig>(DEFAULT_PLUS);
  const [leads, setLeads] = useState<LiveLead[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [lastReply, setLastReply] = useState("");
  const enabledRef = useRef(false); const configRef = useRef(config); const leadsRef = useRef(leads);
  const idRef = useRef(storeId); idRef.current = storeId;
  const guard = useRef(new PlusEventGuard());
  const saveChain = useRef(Promise.resolve());
  const saveVersion = useRef(0);
  const enqueueRef = useRef(enqueue); enqueueRef.current = enqueue;
  useEffect(() => {
    let alive = true;
    setLoaded(false); setEnabled(false); enabledRef.current = false;
    setConfig(DEFAULT_PLUS); configRef.current = DEFAULT_PLUS; setLeads([]); leadsRef.current = [];
    guard.current = new PlusEventGuard();
    if (!storeId) return () => { alive = false; };
    void supabase.from("store_ui_prefs").select("value").eq("store_id", storeId).eq("key", KEY).maybeSingle().then(({ data, error }) => {
      if (!alive) return;
      if (error) { setSaveState("error"); toast.error("تعذر تحميل تطوير البث، حاول تحديث الصفحة"); return; }
      const snapshot = data?.value as unknown as Snapshot | undefined;
      const next = { ...DEFAULT_PLUS, ...snapshot?.config, rules: Array.isArray(snapshot?.config?.rules) ? snapshot.config.rules : DEFAULT_PLUS.rules };
      configRef.current = next; setConfig(next);
      const savedLeads = Array.isArray(snapshot?.leads) ? snapshot.leads : [];
      leadsRef.current = savedLeads; setLeads(savedLeads); setLoaded(true); setSaveState("saved");
    });
    return () => { alive = false; enabledRef.current = false; };
  }, [storeId]);
  const persist = () => {
    const id = storeId; if (!id || !loaded) return;
    const snapshot: Snapshot = { config: configRef.current, leads: leadsRef.current };
    const version = ++saveVersion.current; setSaveState("saving");
    saveChain.current = saveChain.current.catch(() => {}).then(async () => {
      const { error } = await supabase.from("store_ui_prefs").upsert({ store_id: id, key: KEY, value: snapshot as never, updated_at: new Date().toISOString() }, { onConflict: "store_id,key" });
      if (idRef.current !== id || version !== saveVersion.current) return;
      setSaveState(error ? "error" : "saved");
      if (error) toast.error("ما انحفظت التغييرات بالسحابة، اضغط إعادة الحفظ");
    });
  };
  const updateConfig = (patch: Partial<PlusConfig>) => { configRef.current = { ...configRef.current, ...patch }; setConfig(configRef.current); persist(); };
  const updateLead = (id: string, patch: Partial<LiveLead>) => { leadsRef.current = leadsRef.current.map((l) => l.id === id ? { ...l, ...patch } : l); setLeads(leadsRef.current); persist(); };
  const capture = (event: LiveEvent) => {
    if (!loaded || event.type !== "comment") return;
    const next = insertLead(leadsRef.current, makeLiveLead(event));
    if (next === leadsRef.current) { toast("الطلب محفوظ من قبل"); return; }
    leadsRef.current = next; setLeads(next); persist();
  };
  const onEvent = (event: LiveEvent): boolean => {
    if (!enabledRef.current) return false;
    const c = configRef.current;
    if (event.type === "comment" && c.capture && isLeadComment(event.text ?? "")) capture(event);
    if (event.type === "comment" && c.instant) {
      const rule = matchInstant(event.text ?? "", c.rules);
      if (rule) { if (guard.current.accept(event, rule.id, c.cooldown)) { enqueueRef.current(`⚡ ${rule.title}`, rule.reply, true); setLastReply(rule.title); } return true; }
    }
    const reply = c.vip ? vipReply(event, c) : undefined;
    if (reply) { if (guard.current.accept(event, "vip", c.cooldown)) { enqueueRef.current("🎁 شكر خاص", reply, true); setLastReply("شكر خاص للهدية"); } return true; }
    if (event.type === "gift" && c.vip && event.giftFinished === false && c.vipGifts.some((g) => normalizeLiveText(g) === normalizeLiveText(event.gift ?? ""))) return true;
    return false;
  };
  return { enabled, enabledRef, config, configRef, leads, loaded, saveState, lastReply, updateConfig, updateLead, capture, onEvent, retrySave: persist,
    toggle: (value: boolean) => { if (!loaded) return; enabledRef.current = value; setEnabled(value); },
  };
}
export type LivePlusController = ReturnType<typeof useLivePlus>;

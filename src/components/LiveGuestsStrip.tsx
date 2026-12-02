import { Button } from "@/components/ui/button";
import type { LiveEvent } from "@/lib/live-plus";

export function LiveGuestsStrip({ events, onWelcome, onThanks, onAccept, onAsk, onReply }: {
  events: LiveEvent[];
  onWelcome: (event: LiveEvent) => void;
  onThanks: (event: LiveEvent) => void;
  onAccept: (event: LiveEvent) => void;
  onAsk: (event: LiveEvent) => void;
  onReply: (event: LiveEvent) => void;
}) {
  const visible = events.filter((event) => ["join", "comment", "gift"].includes(event.type)).slice(0, 8);
  return <div className="flex gap-1.5 overflow-x-auto pb-1">
    {visible.map((event) => {
      const request = event.type === "comment" && /قست|مايك|ابي اطلع|أبي أطلع|ارفع/.test(event.text ?? "");
      return <div key={event.id} className={`w-44 shrink-0 rounded-lg border p-1.5 text-xs ${request ? "border-primary bg-primary/10" : "bg-background"}`}>
        <div className="truncate font-bold">{request ? "🙋 يطلب قست: " : event.type === "join" ? "🚪" : event.type === "gift" ? "🎁" : "💬"} {event.user}</div>
        {event.text && <div className="break-words text-[10px] text-muted-foreground">{event.text}</div>}
        <div className="mt-1 grid grid-cols-2 gap-1">
          <Button size="sm" variant="outline" className="px-1 text-[10px]" onClick={() => onWelcome(event)}>👋 رحبي</Button>
          <Button size="sm" variant="outline" className="px-1 text-[10px]" onClick={() => onThanks(event)}>🙏 اشكريه</Button>
          <Button size="sm" variant="outline" className="px-1 text-[10px]" onClick={() => onAccept(event)}>🎤 اقبلي</Button>
          <Button size="sm" variant="outline" className="px-1 text-[10px]" onClick={() => onAsk(event)}>💍 اسأليه</Button>
          {event.text && <Button size="sm" variant="outline" className="col-span-2 border-primary px-1 text-[10px]" onClick={() => onReply(event)}>💬 ردي عليه</Button>}
        </div>
      </div>;
    })}
    {visible.length === 0 && <p className="py-2 text-xs text-muted-foreground">لما يدخل أحد أو يطلب قست يطلع هنا</p>}
  </div>;
}
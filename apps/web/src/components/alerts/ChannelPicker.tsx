import type { AlertChannel, TelegramChannel } from "@tagwatch/shared";
import { Check, Mail, Send } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/cn";

const CHANNELS: Array<{ value: AlertChannel; label: string; Icon: typeof Mail }> = [
  { value: "email", label: "Email", Icon: Mail },
  { value: "telegram", label: "Telegram", Icon: Send },
];

/** „email”, „Telegram” sau „email și Telegram”. */
export function channelsText(channels: AlertChannel[]): string {
  return channels.map((c) => (c === "email" ? "email" : "Telegram")).join(" și ");
}

/** Ce se întâmplă cu mesajul pe Telegram când contul nu e legat sau botul nu merge; null când e în regulă. */
export function telegramNote(channels: AlertChannel[], telegram: TelegramChannel | undefined): string | null {
  if (!channels.includes("telegram") || telegram?.linked) return null;
  const why = telegram && !telegram.available ? "Botul de Telegram nu e pornit încă" : "Telegram nu e legat (leagă-l din pagina Alerte)";
  return channels.includes("email") ? `${why}. Până atunci primești doar emailul.` : `${why}. Până atunci, alerta vine pe email.`;
}

/** Email, Telegram sau amândouă: butoane bifabile, cel puțin unul ales. */
export function ChannelPicker({
  value,
  onChange,
  labelledBy,
  size = "md",
}: {
  value: AlertChannel[];
  onChange: (next: AlertChannel[]) => void;
  labelledBy: string;
  size?: "sm" | "md";
}) {
  const toggle = (c: AlertChannel) => {
    const on = value.includes(c);
    if (on && value.length === 1) {
      toast("Alege cel puțin un canal.");
      return;
    }
    onChange(on ? value.filter((x) => x !== c) : [...value, c]);
  };
  return (
    <div role="group" aria-labelledby={labelledBy} className="grid grid-cols-2 gap-1.5">
      {CHANNELS.map(({ value: c, label, Icon }) => {
        const on = value.includes(c);
        return (
          <button
            key={c}
            type="button"
            aria-pressed={on}
            onClick={() => toggle(c)}
            className={cn(
              "flex items-center justify-center gap-2 rounded-lg border transition-colors duration-150",
              size === "sm" ? "h-11 text-sm" : "h-11 px-4 text-body",
              on ? "border-ink bg-surface font-medium text-ink" : "border-line bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink",
            )}
          >
            {on ? <Check size={16} aria-hidden="true" /> : <Icon size={16} aria-hidden="true" />}
            {label}
          </button>
        );
      })}
    </div>
  );
}

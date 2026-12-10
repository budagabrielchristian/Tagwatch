import type { ProductSummary, WatchRule } from "@tagwatch/shared";
import { AnimatePresence, motion, useDragControls } from "motion/react";
import { Dialog, Popover } from "radix-ui";
import { useState, type ComponentProps, type ReactNode } from "react";
import { toast } from "sonner";
import { useTelegram, useUpsertWatch, useWatches } from "@/api/queries";
import { formatMoney } from "@/lib/format";
import { useMediaQuery } from "@/lib/hooks";
import { popFromOrigin } from "@/motion/presets";
import { dur, ease, spring } from "@/motion/tokens";
import { AlertForm } from "./AlertForm";
import { BellButton } from "./BellButton";

type Product = Pick<ProductSummary, "id" | "title" | "priceBani" | "currency" | "inStock" | "watching">;

function confirmation(rule: WatchRule, p: Product): string {
  switch (rule.kind) {
    case "any_drop":
      return "Urmărim prețul. Te anunțăm când scade.";
    case "below":
      return `Te anunțăm când scade sub ${formatMoney(rule.targetBani, p.currency)}.`;
    case "restock":
      return "Te anunțăm când revine în stoc.";
  }
}

/** Clopoțelul din rând: popover pe desktop, bottom sheet pe telefon. */
export function AlertControl({ product }: { product: Product }) {
  // Popover doar unde are loc sub sau deasupra clopoțelului; pe ecrane mici sau joase, bottom sheet.
  const desktop = useMediaQuery("(min-width: 640px) and (min-height: 640px)");
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState<"top" | "bottom">("bottom");
  const [ring, setRing] = useState(0);
  const { data: watches } = useWatches();
  const { data: telegram } = useTelegram();
  const upsert = useUpsertWatch();
  const existing = watches?.find((w) => w.productId === product.id);

  const onSubmit = (rule: WatchRule, minDropPct: number | null) => {
    upsert.mutate(
      { productId: product.id, rule, minDropPct },
      { onError: (e) => toast.error(e.message) },
    );
    setOpen(false);
    // Acțiune secundară + peak-end: clopoțelul sună, iar confirmarea închide momentul frumos.
    setRing((r) => r + 1);
    toast(confirmation(rule, product), {
      description:
        telegram && !telegram.available
          ? "Alerta e salvată. Trimiterea mesajelor pornește în curând."
          : telegram?.linked
            ? "Primești mesajul pe Telegram."
            : "Leagă Telegram din pagina Alerte ca să primești mesajele.",
    });
  };

  const label = product.watching ? "Alertă activă: modifică" : "Setează o alertă de preț";
  const trigger = (
    <BellButton
      active={product.watching}
      ringKey={ring}
      label={label}
      onClick={(e) => {
        e.stopPropagation();
        // Partea se alege o singură dată, la deschidere: popover-ul nu sare dintr-o parte în alta
        // când formularul crește (de exemplu, la „Sub un preț”).
        const r = e.currentTarget.getBoundingClientRect();
        const below = window.innerHeight - r.bottom;
        setSide(below >= 380 || below >= r.top ? "bottom" : "top");
      }}
    />
  );
  const form = (
    <AlertForm product={product} existing={existing} onSubmit={onSubmit} busy={upsert.isPending} compact={desktop} />
  );

  if (desktop) {
    return (
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>{trigger}</Popover.Trigger>
        <AnimatePresence>
          {open && (
            <Popover.Portal forceMount>
              <Popover.Content
                forceMount
                asChild
                side={side}
                align="end"
                sideOffset={6}
                collisionPadding={12}
                avoidCollisions={false}
              >
                {/* Origin awareness: popover-ul crește din clopoțel, nu din centrul ecranului. */}
                <motion.div
                  variants={popFromOrigin}
                  initial="hidden"
                  animate="shown"
                  exit="exit"
                  style={{
                    transformOrigin: "var(--radix-popover-content-transform-origin)",
                    maxHeight: "var(--radix-popover-content-available-height)",
                  }}
                  className="z-50 w-80 overflow-y-auto overscroll-contain rounded-[20px] [scrollbar-width:thin] border border-line bg-surface p-4 shadow-pop"
                >
                  <p className="mb-3 text-sm font-semibold text-ink">Când te anunțăm?</p>
                  {form}
                </motion.div>
              </Popover.Content>
            </Popover.Portal>
          )}
        </AnimatePresence>
      </Popover.Root>
    );
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay forceMount asChild>
              <motion.div
                className="fixed inset-0 z-40 bg-black/40"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: dur.base, ease: ease.out }}
              />
            </Dialog.Overlay>
            <Dialog.Content forceMount asChild aria-describedby={undefined}>
              <Sheet onClose={() => setOpen(false)} title={product.title}>
                {form}
              </Sheet>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

/**
 * Bottom sheet cu rubber banding: tras în sus, se întinde puțin și revine;
 * tras în jos destul de mult sau de repede, se închide.
 */
function Sheet({
  onClose,
  title,
  children,
  ...rest
}: { onClose: () => void; title: string; children: ReactNode } & ComponentProps<typeof motion.div>) {
  const controls = useDragControls();
  return (
    <motion.div
      {...rest}
      initial={{ y: "100%" }}
      animate={{ y: 0 }}
      exit={{ y: "100%" }}
      transition={spring.gentle}
      drag="y"
      dragListener={false}
      dragControls={controls}
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0.08, bottom: 0.8 }}
      onDragEnd={(_e, info) => {
        if (info.offset.y > 100 || info.velocity.y > 500) onClose();
      }}
      className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[85dvh] max-w-md overflow-y-auto rounded-t-2xl border-x border-t border-line bg-surface px-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-pop"
    >
      <div
        onPointerDown={(e) => controls.start(e)}
        className="-mx-4 flex h-8 cursor-grab touch-none items-center justify-center active:cursor-grabbing"
        aria-hidden="true"
      >
        <span className="h-1.5 w-10 rounded-full bg-line-strong" />
      </div>
      <Dialog.Title className="text-base font-semibold text-ink">Când te anunțăm?</Dialog.Title>
      <p className="mb-4 mt-0.5 truncate text-sm text-ink-2">{title}</p>
      {children}
    </motion.div>
  );
}
